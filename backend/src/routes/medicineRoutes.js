import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  analyzeController,
  chatController,
  translateController,
  medicineInfoController,
  explainTermController,
  getLanguagesController,
} from "../controllers/medicineController.js";

const router = express.Router();

// Analyze prescription with AI
router.post("/analyze/:prescriptionId", protect, analyzeController);

// Chat with AI about prescription
router.post("/chat", protect, chatController);

// Translate prescription
router.post("/translate/:prescriptionId", protect, translateController);

// Get medicine information
router.get("/info/:medicineName", medicineInfoController);

// Explain medical term
router.get("/explain/:term", explainTermController);

// Get supported languages
router.get("/languages", getLanguagesController);

export default router;
