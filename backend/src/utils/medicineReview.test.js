import test from "node:test";
import assert from "node:assert/strict";
import { normalizeReviewedMedicines } from "./medicineReview.js";

test("normalizes the editable prescription fields and drops unknown data", () => {
  assert.deepEqual(
    normalizeReviewedMedicines([
      {
        name: "  Medicine A ",
        dosage: " 10 mg ",
        frequency: " once daily ",
        duration: " 5 days ",
        instructions: " after food ",
        aiGeneratedWarning: "not part of the reviewed prescription",
      },
    ]),
    [
      {
        name: "Medicine A",
        dosage: "10 mg",
        frequency: "once daily",
        duration: "5 days",
        instructions: "after food",
      },
    ],
  );
});

test("allows confirming an empty medicine list", () => {
  assert.deepEqual(normalizeReviewedMedicines([]), []);
});

test("rejects invalid or incomplete medicines", () => {
  assert.throws(() => normalizeReviewedMedicines(null), { statusCode: 400 });
  assert.throws(() => normalizeReviewedMedicines([{ name: " " }]), {
    message: "Medicine 1 must have a name",
  });
  assert.throws(
    () => normalizeReviewedMedicines([{ name: "Medicine A", dosage: "x".repeat(101) }]),
    { statusCode: 400 },
  );
});
