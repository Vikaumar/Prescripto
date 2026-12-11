import Groq from "groq-sdk";
import fs from "fs";
import path from "path";
import AppError from "../utils/appError.js";

const OCR_SPACE_ENDPOINT = "https://api.ocr.space/parse/image";
const OCR_TIMEOUT_MS = 15000;

// Initialize Groq for text enhancement
let groqClient = null;
try {
  const apiKey = process.env.GROQ_API_KEY;
  if (apiKey && apiKey !== "your_key_here") {
    groqClient = new Groq({ apiKey });
    console.log("✅ Groq AI initialized for OCR enhancement");
  }
} catch {
  // Optional enhancement; raw OCR text is returned if Groq fails to initialize
}

const getOcrApiKey = () => {
  const apiKey = process.env.OCR_SPACE_API_KEY?.trim();
  if (!apiKey || apiKey === "your_key_here") {
    throw new AppError(
      "OCR provider is not configured. Please set OCR_SPACE_API_KEY on the server.",
      503
    );
  }
  return apiKey;
};

const getMimeType = (imagePath) => {
  const ext = path.extname(imagePath).toLowerCase();
  return (
    {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    }[ext] || "image/jpeg"
  );
};

/**
 * Call OCR.space parse API with a specific engine.
 * Engine 3 is handwriting-optimized; Engine 2 works better on printed labels.
 */
const extractWithOcrSpaceEngine = async (
  base64Image,
  mimeType,
  apiKey,
  engineNumber,
  { isTable = false } = {}
) => {
  const formBody = new URLSearchParams();
  formBody.append("apikey", apiKey);
  formBody.append("base64Image", `data:${mimeType};base64,${base64Image}`);
  formBody.append("language", "eng");
  formBody.append("detectOrientation", "true");
  formBody.append("scale", "true");
  formBody.append("isTable", String(isTable));
  formBody.append("OCREngine", String(engineNumber));

  let response;
  try {
    response = await fetch(OCR_SPACE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody.toString(),
      signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AppError(
        "OCR provider timed out. Please check your connection and try again.",
        504
      );
    }
    throw new AppError(
      "Could not reach OCR provider. Please check your network connection and try again.",
      502
    );
  }

  if (!response.ok) {
    const status = response.status === 429 ? 503 : 502;
    throw new AppError(
      `OCR provider returned an error (${response.status}). Please retry shortly.`,
      status
    );
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new AppError("OCR provider returned an invalid response.", 502);
  }

  if (result.IsErroredOnProcessing) {
    const detail = Array.isArray(result.ErrorMessage)
      ? result.ErrorMessage.join(", ")
      : result.ErrorMessage || `Engine ${engineNumber} failed`;
    throw new AppError(detail, 422);
  }

  if (result.ParsedResults?.length) {
    const text = result.ParsedResults.map((r) => r.ParsedText || "").join("\n").trim();
    if (text) {
      return text;
    }
  }

  throw new AppError(`Engine ${engineNumber} returned no readable text`, 422);
};

/**
 * Use Groq to smartly normalize raw OCR text when configured.
 */
const enhanceAndExtractWithGroq = async (rawText) => {
  if (!groqClient) {
    return rawText;
  }

  try {
    const response = await groqClient.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "user",
          content: `You are analyzing a medical prescription. The OCR extracted this text which may have errors:

"""
${rawText}
"""

This is a HANDWRITTEN prescription, so there may be OCR errors. Please:
1. Identify ALL medicine names (if uncertain, mark with [uncertain])
2. Find dosages (mg, ml, tablets, etc.)
3. Find frequencies (once a day, twice daily, after meals, SOS, etc.)
4. Find duration if mentioned
5. Extract doctor name, patient name, date if visible
6. Include any diagnosis or condition mentioned

Return a CLEAN version of the prescription with each medicine on a new line.
Format each medicine as: Medicine Name - Dosage - Frequency - Duration (if any)
Also include Doctor name, Patient name, Date, and Diagnosis if found.`,
        },
      ],
      temperature: 0.2,
      max_tokens: 2000,
    });

    const enhanced = response.choices[0]?.message?.content?.trim();
    if (enhanced && enhanced.length > 20) {
      return enhanced;
    }
    return rawText;
  } catch (error) {
    console.warn("⚠️ AI OCR normalization skipped:", error.message);
    return rawText;
  }
};

/**
 * Main extraction function - tries multiple OCR engines with failure recovery
 */
const extractTextFromImage = async (imagePath) => {
  const absolutePath = path.resolve(imagePath);
  if (!fs.existsSync(absolutePath)) {
    throw new AppError("Uploaded image file was not found.", 400);
  }

  const apiKey = getOcrApiKey();
  const imageBuffer = fs.readFileSync(absolutePath);
  const base64Image = imageBuffer.toString("base64");
  const mimeType = getMimeType(imagePath);

  let engine3Text = "";
  let engine2Text = "";
  let lastProviderError = null;

  try {
    engine3Text = await extractWithOcrSpaceEngine(base64Image, mimeType, apiKey, 3, {
      isTable: false,
    });
  } catch (error) {
    lastProviderError = error;
    console.warn("⚠️ OCR Engine 3 failed:", error.message);
  }

  try {
    engine2Text = await extractWithOcrSpaceEngine(base64Image, mimeType, apiKey, 2, {
      isTable: true,
    });
  } catch (error) {
    lastProviderError = error;
    console.warn("⚠️ OCR Engine 2 failed:", error.message);
  }

  let extractedText = "";
  if (engine3Text.length > engine2Text.length) {
    extractedText = engine3Text;
  } else if (engine2Text.length > 0) {
    extractedText = engine2Text;
  }

  if (
    engine3Text.length > 50 &&
    engine2Text.length > 50 &&
    engine3Text !== engine2Text
  ) {
    extractedText = `--- OCR Engine 3 (Handwriting) ---\n${engine3Text}\n\n--- OCR Engine 2 (Printed) ---\n${engine2Text}`;
  }

  if (!extractedText || extractedText.trim().length < 10) {
    if (lastProviderError && lastProviderError.statusCode >= 500) {
      throw lastProviderError;
    }
    throw new AppError(
      "Could not extract readable text from this image. Please upload a clearer, well-lit photo.",
      422
    );
  }

  return enhanceAndExtractWithGroq(extractedText);
};

export default extractTextFromImage;
