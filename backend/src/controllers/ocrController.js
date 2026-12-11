import fs from 'fs';
import mongoose from 'mongoose';
import extractTextFromImage from "../services/ocrService.js";
import { uploadToCloudinary, deleteFromCloudinary } from "../services/cloudinaryService.js";
import Prescription from "../models/Prescription.js";
import { normalizeReviewedMedicines } from "../utils/medicineReview.js";

const removeLocalFile = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlink(filePath, (err) => {
      if (err) console.error('Failed to delete local file:', err);
    });
  }
};

const findOwnedPrescription = async (id, userId) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  return Prescription.findOne({ _id: id, userId });
};

export const uploadPrescription = async (req, res, next) => {
  const localPath = req.file?.path;
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image uploaded",
      });
    }

    // Step 1: Extract text from the local image (OCR needs file path)
    const extractedText = await extractTextFromImage(localPath);

    // Step 2: Upload image to Cloudinary
    let cloudinaryResult;
    try {
      cloudinaryResult = await uploadToCloudinary(localPath, 'prescriptions');
    } catch (cloudError) {
      console.error('Cloudinary upload failed:', cloudError);
      // Continue with local path if Cloudinary fails
      cloudinaryResult = null;
    }

    // Step 3: Build prescription data
    const prescriptionData = {
      imagePath: cloudinaryResult ? cloudinaryResult.url : localPath,
      imagePublicId: cloudinaryResult ? cloudinaryResult.publicId : null,
      extractedText,
      userId: req.user._id,
    };

    // Step 4: Save to database
    const prescription = await Prescription.create(prescriptionData);

    // Step 5: Clean up local file after successful Cloudinary upload
    if (cloudinaryResult) {
      removeLocalFile(localPath);
    }

    res.status(201).json({
      success: true,
      message: "Prescription processed successfully",
      data: prescription,
    });
  } catch (error) {
    removeLocalFile(localPath);
    next(error);
  }
};

/**
 * Get single prescription by ID
 * GET /api/prescription/:id
 */
export const getPrescription = async (req, res, next) => {
  try {
    const { id } = req.params;

    const prescription = await findOwnedPrescription(id, req.user._id);

    if (!prescription) {
      return res.status(404).json({
        success: false,
        message: "Prescription not found",
      });
    }

    res.status(200).json({
      success: true,
      data: prescription,
    });
  } catch (error) {
    next(error);
  }
};

export const reviewPrescriptionMedicines = async (req, res, next) => {
  try {
    const medicines = normalizeReviewedMedicines(req.body.medicines);
    const prescription = await findOwnedPrescription(req.params.id, req.user._id);

    if (!prescription) {
      return res.status(404).json({
        success: false,
        message: "Prescription not found",
      });
    }

    prescription.medicines = medicines;
    prescription.medicinesReviewedAt = new Date();
    // Clear cached translations so future translations reflect the reviewed details
    prescription.translations = new Map();
    await prescription.save();

    res.status(200).json({
      success: true,
      data: prescription,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all prescriptions
 * GET /api/prescription
 */
export const getAllPrescriptions = async (req, res, next) => {
  try {
    const prescriptions = await Prescription.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select("-chatHistory -translations"); // Exclude large fields for list view

    res.status(200).json({
      success: true,
      count: prescriptions.length,
      data: prescriptions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete prescription by ID
 * DELETE /api/prescription/:id
 */
export const deletePrescription = async (req, res, next) => {
  try {
    const { id } = req.params;

    const prescription = await findOwnedPrescription(id, req.user._id);

    if (!prescription) {
      return res.status(404).json({
        success: false,
        message: "Prescription not found",
      });
    }

    // Delete image from Cloudinary if it exists
    if (prescription.imagePublicId) {
      try {
        await deleteFromCloudinary(prescription.imagePublicId);
      } catch (cloudError) {
        console.error('Failed to delete from Cloudinary:', cloudError);
      }
    } else if (prescription.imagePath && !prescription.imagePath.startsWith('http')) {
      removeLocalFile(prescription.imagePath);
    }

    // Delete owned prescription from database
    await Prescription.deleteOne({ _id: prescription._id, userId: req.user._id });

    res.status(200).json({
      success: true,
      message: "Prescription deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
