import AppError from "./appError.js";

const MEDICINE_FIELDS = {
  name: 200,
  dosage: 100,
  frequency: 200,
  duration: 100,
  instructions: 1000,
};

export const normalizeReviewedMedicines = (medicines) => {
  if (!Array.isArray(medicines) || medicines.length > 50) {
    throw new AppError("Medicines must be a list of no more than 50 items", 400);
  }

  return medicines.map((medicine, index) => {
    if (!medicine || typeof medicine !== "object" || Array.isArray(medicine)) {
      throw new AppError(`Medicine ${index + 1} is invalid`, 400);
    }

    const normalized = {};
    for (const [field, maxLength] of Object.entries(MEDICINE_FIELDS)) {
      const value = medicine[field] ?? "";
      if (typeof value !== "string" || value.length > maxLength) {
        throw new AppError(`Medicine ${index + 1} has an invalid ${field}`, 400);
      }
      normalized[field] = value.trim();
    }

    if (!normalized.name) {
      throw new AppError(`Medicine ${index + 1} must have a name`, 400);
    }

    return normalized;
  });
};
