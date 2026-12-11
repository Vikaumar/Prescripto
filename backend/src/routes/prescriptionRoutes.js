import express from "express";
import upload from "../middleware/uploadMiddleware.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  uploadPrescription,
  getPrescription,
  getAllPrescriptions,
  reviewPrescriptionMedicines,
  deletePrescription,
} from "../controllers/ocrController.js";

const router = express.Router();

router.use(protect);

// Prescription images and extracted health information belong to a signed-in user.
router.post("/upload", upload.single("image"), uploadPrescription);

// Get single prescription by ID
router.get("/:id", getPrescription);

// Get all prescriptions
router.get("/", getAllPrescriptions);

// Save user-verified medicine details for an owned prescription
router.patch("/:id/review", reviewPrescriptionMedicines);

// Delete owned prescription
router.delete("/:id", deletePrescription);

export default router;
