import { API_URL as API_BASE_URL } from "../config/api";

const getBearerHeaders = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const getAuthHeaders = () => ({
  "Content-Type": "application/json",
  ...getBearerHeaders(),
});

const parseJsonSafely = async (response) => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const requestJson = async (url, options = {}, fallbackError = "Request failed") => {
  let response;
  try {
    response = await fetch(url, {
      credentials: "include",
      ...options,
    });
  } catch {
    const offlineHint =
      typeof navigator !== "undefined" && !navigator.onLine
        ? "You appear to be offline. Please reconnect and try again."
        : "Network error. Please check your connection and try again.";
    throw new Error(offlineHint);
  }

  const data = await parseJsonSafely(response);

  if (!response.ok) {
    throw new Error(data?.message || `${fallbackError} (${response.status})`);
  }

  return data ?? {};
};

/**
 * Upload prescription image
 * @param {File} imageFile - The image file to upload
 * @returns {Promise<Object>} - Prescription data with extracted text
 */
export const uploadPrescription = async (imageFile) => {
  const formData = new FormData();
  formData.append("image", imageFile);

  return requestJson(
    `${API_BASE_URL}/prescription/upload`,
    {
      method: "POST",
      headers: getBearerHeaders(),
      body: formData,
    },
    "Failed to upload prescription"
  );
};

/**
 * Get prescription by ID
 * @param {string} id - Prescription ID
 * @returns {Promise<Object>} - Prescription data
 */
export const getPrescription = async (id) =>
  requestJson(
    `${API_BASE_URL}/prescription/${id}`,
    { headers: getAuthHeaders() },
    "Failed to fetch prescription"
  );

/**
 * Save user-verified medicine details for an owned prescription
 */
export const reviewPrescriptionMedicines = async (id, medicines) =>
  requestJson(
    `${API_BASE_URL}/prescription/${id}/review`,
    {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ medicines }),
    },
    "Failed to save medicine review"
  );

/**
 * Delete prescription by ID
 */
export const deletePrescription = async (id) =>
  requestJson(
    `${API_BASE_URL}/prescription/${id}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    },
    "Failed to delete prescription"
  );

/**
 * Analyze prescription with AI
 * @param {string} prescriptionId - Prescription ID to analyze
 * @returns {Promise<Object>} - Analysis results
 */
export const analyzePrescription = async (prescriptionId) =>
  requestJson(
    `${API_BASE_URL}/medicine/analyze/${prescriptionId}`,
    {
      method: "POST",
      headers: getAuthHeaders(),
    },
    "Failed to analyze prescription"
  );

/**
 * Chat with AI about prescription
 * @param {string} message - User message
 * @param {string} prescriptionId - Optional prescription ID for context
 * @returns {Promise<Object>} - AI response
 */
export const chat = async (message, prescriptionId = null) =>
  requestJson(
    `${API_BASE_URL}/medicine/chat`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ message, prescriptionId }),
    },
    "Failed to get response"
  );

/**
 * Translate prescription to target language
 * @param {string} prescriptionId - Prescription ID
 * @param {string} language - Target language code
 * @returns {Promise<Object>} - Translated prescription
 */
export const translatePrescription = async (prescriptionId, language) =>
  requestJson(
    `${API_BASE_URL}/medicine/translate/${prescriptionId}`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ language }),
    },
    "Failed to translate prescription"
  );

/**
 * Get medicine information
 * @param {string} medicineName - Name of the medicine
 * @returns {Promise<Object>} - Medicine info
 */
export const getMedicineInfo = async (medicineName) =>
  requestJson(
    `${API_BASE_URL}/medicine/info/${encodeURIComponent(medicineName)}`,
    {},
    "Failed to get medicine info"
  );

/**
 * Explain a medical term
 * @param {string} term - Medical term to explain
 * @returns {Promise<Object>} - Explanation
 */
export const explainTerm = async (term) =>
  requestJson(
    `${API_BASE_URL}/medicine/explain/${encodeURIComponent(term)}`,
    {},
    "Failed to explain term"
  );

/**
 * Get supported languages
 * @returns {Promise<Object>} - List of supported languages
 */
export const getLanguages = async () =>
  requestJson(`${API_BASE_URL}/medicine/languages`, {}, "Failed to fetch languages");

// ============ REMINDER API FUNCTIONS ============

export const getReminders = async (activeOnly = false) =>
  requestJson(
    `${API_BASE_URL}/reminders${activeOnly ? "?active=true" : ""}`,
    { headers: getAuthHeaders() },
    "Failed to fetch reminders"
  );

export const createReminder = async (reminderData) =>
  requestJson(
    `${API_BASE_URL}/reminders`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(reminderData),
    },
    "Failed to create reminder"
  );

export const updateReminder = async (id, updates) =>
  requestJson(
    `${API_BASE_URL}/reminders/${id}`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(updates),
    },
    "Failed to update reminder"
  );

export const deleteReminder = async (id) =>
  requestJson(
    `${API_BASE_URL}/reminders/${id}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    },
    "Failed to delete reminder"
  );

export const toggleReminder = async (id, field) =>
  requestJson(
    `${API_BASE_URL}/reminders/${id}/toggle`,
    {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ field }),
    },
    "Failed to toggle reminder"
  );

export const logDose = async (reminderId, data) =>
  requestJson(
    `${API_BASE_URL}/reminders/${reminderId}/log`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    },
    "Failed to log dose"
  );

export const getTodaysDoses = async () =>
  requestJson(
    `${API_BASE_URL}/reminders/today`,
    { headers: getAuthHeaders() },
    "Failed to fetch today's doses"
  );

export const getAdherenceStats = async (period = "week") =>
  requestJson(
    `${API_BASE_URL}/reminders/stats?period=${period}`,
    { headers: getAuthHeaders() },
    "Failed to fetch adherence stats"
  );

export const savePushSubscription = async (subscription) =>
  requestJson(
    `${API_BASE_URL}/reminders/subscribe`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ subscription }),
    },
    "Failed to save push subscription"
  );

// ============ FAMILY API FUNCTIONS ============

export const getFamilyMembers = async (status = "") =>
  requestJson(
    `${API_BASE_URL}/family${status ? `?status=${status}` : ""}`,
    { headers: getAuthHeaders() },
    "Failed to fetch family members"
  );

export const addFamilyMember = async (memberData) =>
  requestJson(
    `${API_BASE_URL}/family`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(memberData),
    },
    "Failed to add family member"
  );

export const updateFamilyMember = async (id, updates) =>
  requestJson(
    `${API_BASE_URL}/family/${id}`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(updates),
    },
    "Failed to update family member"
  );

export const removeFamilyMember = async (id) =>
  requestJson(
    `${API_BASE_URL}/family/${id}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    },
    "Failed to remove family member"
  );

export const inviteCaretaker = async (inviteData) =>
  requestJson(
    `${API_BASE_URL}/family/invite`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(inviteData),
    },
    "Failed to invite caretaker"
  );

export const getEmergencyInfo = async () =>
  requestJson(
    `${API_BASE_URL}/family/emergency`,
    { headers: getAuthHeaders() },
    "Failed to fetch emergency info"
  );

// ============ PHARMACY API FUNCTIONS ============

export const searchPharmacies = async (lat, lng, radius = 5000) =>
  requestJson(
    `${API_BASE_URL}/pharmacy/search?lat=${lat}&lng=${lng}&radius=${radius}`,
    {},
    "Failed to search pharmacies"
  );

export const getPharmacyDetails = async (placeId) =>
  requestJson(
    `${API_BASE_URL}/pharmacy/details/${placeId}`,
    {},
    "Failed to fetch pharmacy details"
  );

export const compareMedicinePrices = async (medicineName) =>
  requestJson(
    `${API_BASE_URL}/pharmacy/prices/${encodeURIComponent(medicineName)}`,
    {},
    "Failed to compare prices"
  );

export const submitRefillRequest = async (requestData) =>
  requestJson(
    `${API_BASE_URL}/pharmacy/refill`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(requestData),
    },
    "Failed to submit refill request"
  );

export const getRefillHistory = async () =>
  requestJson(
    `${API_BASE_URL}/pharmacy/refills`,
    { headers: getAuthHeaders() },
    "Failed to fetch refill history"
  );

export default {
  uploadPrescription,
  getPrescription,
  reviewPrescriptionMedicines,
  deletePrescription,
  analyzePrescription,
  chat,
  translatePrescription,
  getMedicineInfo,
  explainTerm,
  getLanguages,
  // Reminder APIs
  getReminders,
  createReminder,
  updateReminder,
  deleteReminder,
  toggleReminder,
  logDose,
  getTodaysDoses,
  getAdherenceStats,
  savePushSubscription,
  // Family APIs
  getFamilyMembers,
  addFamilyMember,
  updateFamilyMember,
  removeFamilyMember,
  inviteCaretaker,
  getEmergencyInfo,
  // Pharmacy APIs
  searchPharmacies,
  getPharmacyDetails,
  compareMedicinePrices,
  submitRefillRequest,
  getRefillHistory,
};
