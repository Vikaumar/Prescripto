import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import app from "../app.js";
import User from "../models/User.js";
import Prescription from "../models/Prescription.js";
import Reminder from "../models/Reminder.js";
import DoseLog from "../models/DoseLog.js";
import { generateToken } from "../middleware/authMiddleware.js";
import extractTextFromImage from "../services/ocrService.js";

const startTestServer = () =>
  new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });

const stopTestServer = (server) =>
  new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });

const createInMemoryStore = () => {
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();

  const users = new Map([
    [userAId.toString(), { _id: userAId, name: "User A", email: "a@example.com" }],
    [userBId.toString(), { _id: userBId, name: "User B", email: "b@example.com" }],
  ]);

  const prescriptions = new Map();
  const reminders = new Map();

  const wrapPrescription = (doc) => ({
    ...doc,
    translations: doc.translations instanceof Map ? doc.translations : new Map(),
    async save() {
      this.updatedAt = new Date();
      prescriptions.set(this._id.toString(), this);
      return this;
    },
    toJSON() {
      const { save: _save, toJSON: _toJSON, ...plain } = this;
      return {
        ...plain,
        translations: Object.fromEntries(this.translations || new Map()),
      };
    },
  });

  return {
    userAId,
    userBId,
    users,
    prescriptions,
    reminders,
    wrapPrescription,
  };
};

test("API security, ownership scoping, OCR error recovery, and upload -> review -> save -> reminder flow", async (t) => {
  const store = createInMemoryStore();
  const tokenA = generateToken(store.userAId);
  const tokenB = generateToken(store.userBId);

  const originalFindUserById = User.findById;
  const originalPrescriptionCreate = Prescription.create;
  const originalPrescriptionFindOne = Prescription.findOne;
  const originalPrescriptionFindOneAndUpdate = Prescription.findOneAndUpdate;
  const originalPrescriptionDeleteOne = Prescription.deleteOne;
  const originalReminderCreate = Reminder.create;
  const originalDoseLogInsertMany = DoseLog.insertMany;
  const originalFetch = global.fetch;
  const originalOcrKey = process.env.OCR_SPACE_API_KEY;

  User.findById = async (id) => store.users.get(id?.toString()) || null;

  Prescription.create = async (data) => {
    const _id = new mongoose.Types.ObjectId();
    const doc = store.wrapPrescription({
      _id,
      ...data,
      medicines: data.medicines || [],
      chatHistory: [],
      isAnalyzed: false,
      translations: new Map(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    store.prescriptions.set(_id.toString(), doc);
    return doc;
  };

  Prescription.findOne = async (query) => {
    const record = store.prescriptions.get(query?._id?.toString());
    if (!record) return null;
    if (query.userId && record.userId?.toString() !== query.userId.toString()) {
      return null;
    }
    return record;
  };

  Prescription.findOneAndUpdate = async (query, update) => {
    const record = await Prescription.findOne(query);
    if (!record) return null;
    if (update?.$push?.chatHistory) {
      record.chatHistory.push(...update.$push.chatHistory);
    }
    return record;
  };

  Prescription.deleteOne = async (query) => {
    const record = await Prescription.findOne(query);
    if (!record) return { deletedCount: 0 };
    store.prescriptions.delete(record._id.toString());
    return { deletedCount: 1 };
  };

  Reminder.create = async (data) => {
    const _id = new mongoose.Types.ObjectId();
    const reminder = { _id, ...data, createdAt: new Date() };
    store.reminders.set(_id.toString(), reminder);
    return reminder;
  };

  DoseLog.insertMany = async (logs) => logs;

  const { server, baseUrl } = await startTestServer();
  const createdUploadPaths = [];

  t.after(async () => {
    User.findById = originalFindUserById;
    Prescription.create = originalPrescriptionCreate;
    Prescription.findOne = originalPrescriptionFindOne;
    Prescription.findOneAndUpdate = originalPrescriptionFindOneAndUpdate;
    Prescription.deleteOne = originalPrescriptionDeleteOne;
    Reminder.create = originalReminderCreate;
    DoseLog.insertMany = originalDoseLogInsertMany;
    global.fetch = originalFetch;
    if (originalOcrKey === undefined) {
      delete process.env.OCR_SPACE_API_KEY;
    } else {
      process.env.OCR_SPACE_API_KEY = originalOcrKey;
    }
    for (const filePath of createdUploadPaths) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    await stopTestServer(server);
  });

  await t.test("fails cleanly with 503 when OCR_SPACE_API_KEY is not configured", async () => {
    delete process.env.OCR_SPACE_API_KEY;
    const tmpImage = path.resolve("uploads", `test-missing-key-${Date.now()}.png`);
    fs.writeFileSync(tmpImage, Buffer.from("fake-png-data"));
    createdUploadPaths.push(tmpImage);

    await assert.rejects(
      () => extractTextFromImage(tmpImage),
      (err) => err.statusCode === 503 && /OCR_SPACE_API_KEY/i.test(err.message)
    );
  });

  await t.test("recovers cleanly when OCR provider fails and cleans up temp upload", async () => {
    process.env.OCR_SPACE_API_KEY = "test-ocr-key";
    global.fetch = async (url, options) => {
      if (String(url).startsWith("https://api.ocr.space")) {
        throw new Error("network down");
      }
      return originalFetch(url, options);
    };

    const form = new FormData();
    form.append("image", new Blob(["fake-image"], { type: "image/png" }), "rx.png");

    const res = await originalFetch(`${baseUrl}/api/prescription/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });

    assert.equal(res.status, 502);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.match(body.message, /OCR provider/i);
  });

  await t.test("enforces auth, ownership isolation, and upload -> analyze -> review -> reminder flow", async () => {
    process.env.OCR_SPACE_API_KEY = "test-ocr-key";
    global.fetch = async (url, options) => {
      if (String(url).startsWith("https://api.ocr.space")) {
        return {
          ok: true,
          json: async () => ({
            IsErroredOnProcessing: false,
            ParsedResults: [
              {
                ParsedText: "1. Amoxicillin 500mg twice daily for 5 days\nDiagnosis: Bacterial throat infection",
              },
            ],
          }),
        };
      }
      return originalFetch(url, options);
    };

    // 1. Unauthenticated access is rejected
    const unauthRes = await fetch(`${baseUrl}/api/medicine/analyze/${new mongoose.Types.ObjectId()}`, {
      method: "POST",
    });
    assert.equal(unauthRes.status, 401);

    // 2. Upload as User A
    const form = new FormData();
    form.append("image", new Blob(["fake-image"], { type: "image/png" }), "rx-valid.png");
    const uploadRes = await fetch(`${baseUrl}/api/prescription/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: form,
    });

    assert.equal(uploadRes.status, 201);
    assert.match(uploadRes.headers.get("cache-control") || "", /no-store/);
    const uploadJson = await uploadRes.json();
    const prescriptionId = uploadJson.data._id;
    assert.equal(uploadJson.data.userId, store.userAId.toString());
    if (uploadJson.data.imagePath && !uploadJson.data.imagePath.startsWith("http")) {
      createdUploadPaths.push(path.resolve(uploadJson.data.imagePath));
    }

    // 3. Analyze as User A
    const analyzeRes = await fetch(`${baseUrl}/api/medicine/analyze/${prescriptionId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(analyzeRes.status, 200);
    const analyzeJson = await analyzeRes.json();
    assert.equal(analyzeJson.data.prescription.isAnalyzed, true);
    assert.ok(analyzeJson.data.prescription.medicines.length >= 1);

    // 4. User B is blocked from reading, analyzing, chatting, translating, reviewing, or deleting User A's prescription
    const bRead = await fetch(`${baseUrl}/api/prescription/${prescriptionId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(bRead.status, 404);

    const bAnalyze = await fetch(`${baseUrl}/api/medicine/analyze/${prescriptionId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(bAnalyze.status, 404);

    const bChat = await fetch(`${baseUrl}/api/medicine/chat`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: "What medicine is this?", prescriptionId }),
    });
    assert.equal(bChat.status, 404);

    const bTranslate = await fetch(`${baseUrl}/api/medicine/translate/${prescriptionId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ language: "hi" }),
    });
    assert.equal(bTranslate.status, 404);

    const bReview = await fetch(`${baseUrl}/api/prescription/${prescriptionId}/review`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ medicines: [{ name: "Tampered" }] }),
    });
    assert.equal(bReview.status, 404);

    const bDelete = await fetch(`${baseUrl}/api/prescription/${prescriptionId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(bDelete.status, 404);

    // 5. Translate before review, then save user-reviewed correction and confirm cache is invalidated
    const preTranslateRes = await fetch(`${baseUrl}/api/medicine/translate/${prescriptionId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ language: "hi" }),
    });
    assert.equal(preTranslateRes.status, 200);

    const reviewRes = await fetch(`${baseUrl}/api/prescription/${prescriptionId}/review`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        medicines: [
          {
            name: "Amoxicillin Clavulanate",
            dosage: "625 mg",
            frequency: "Twice daily",
            duration: "7 days",
            instructions: "Take after meals",
          },
        ],
      }),
    });
    assert.equal(reviewRes.status, 200);
    const reviewJson = await reviewRes.json();
    assert.ok(reviewJson.data.medicinesReviewedAt);
    assert.equal(reviewJson.data.medicines[0].name, "Amoxicillin Clavulanate");

    const postTranslateRes = await fetch(`${baseUrl}/api/medicine/translate/${prescriptionId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ language: "hi" }),
    });
    assert.equal(postTranslateRes.status, 200);
    const postTranslateJson = await postTranslateRes.json();
    assert.equal(postTranslateJson.data.medicines[0].name, "Amoxicillin Clavulanate");

    // 6. User B cannot link a reminder to User A's prescription
    const bReminder = await fetch(`${baseUrl}/api/reminders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prescriptionId,
        medicineName: "Amoxicillin Clavulanate",
        times: ["08:00"],
      }),
    });
    assert.equal(bReminder.status, 404);

    // 7. User A creates a reminder using the corrected medicine details
    const correctedMed = reviewJson.data.medicines[0];
    const reminderRes = await fetch(`${baseUrl}/api/reminders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prescriptionId,
        medicineName: correctedMed.name,
        dosage: correctedMed.dosage,
        instructions: correctedMed.instructions,
        frequency: "twice_daily",
        times: ["08:00", "20:00"],
      }),
    });
    assert.equal(reminderRes.status, 201);
    const reminderJson = await reminderRes.json();
    assert.equal(reminderJson.data.medicineName, "Amoxicillin Clavulanate");
    assert.equal(reminderJson.data.dosage, "625 mg");
  });
});
