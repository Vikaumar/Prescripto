import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import './App.css';
import UploadBox from './components/UploadBox';
import MedicineCard from './components/MedicineCard';
import MedicineReview from './components/MedicineReview';
import LanguageSelector from './components/LanguageSelector';
import ChatBot from './components/ChatBot';
import Loader from './components/Loader';
import AddReminderModal from './components/AddReminderModal';
import { useAuth } from './context/AuthContext';
import { API_URL } from './config/api';
import {
  uploadPrescription,
  analyzePrescription,
  translatePrescription,
  getMedicineInfo,
  getPrescription,
  reviewPrescriptionMedicines
} from './services/api';
import { exportPrescriptionPDF, sharePrescription } from './utils/pdfExport';
import { savePrescription as cacheLocally } from './services/offlineStorage';

const SESSION_KEY = 'prescripto_session';

function saveSession(data) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  } catch {
    // Quota exceeded or private mode
  }
}

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage error
  }
}

function App() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const saved = loadSession();
  const matchesCurrentUser = !saved?.userId || !user?.id || saved.userId === user.id;
  const initialSaved = matchesCurrentUser ? saved : null;

  const [step, setStep] = useState(initialSaved?.step || 'upload');
  const [prescription, setPrescription] = useState(initialSaved?.prescription || null);
  const [analysis, setAnalysis] = useState(initialSaved?.analysis || null);
  const [selectedLanguage, setSelectedLanguage] = useState(initialSaved?.selectedLanguage || 'en');
  const [translatedData, setTranslatedData] = useState(initialSaved?.translatedData || null);
  const [error, setError] = useState(null);
  const [canRetryAnalysis, setCanRetryAnalysis] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Analyzing your prescription...');
  const [medicineInfo, setMedicineInfo] = useState(null);
  const [profilePicture, setProfilePicture] = useState(null);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Clear stale session if user changed
  useEffect(() => {
    if (user?.id && prescription?.userId && prescription.userId !== user.id) {
      clearSession();
      setStep('upload');
      setPrescription(null);
      setAnalysis(null);
      setTranslatedData(null);
      setSelectedLanguage('en');
    }
  }, [user, prescription]);

  // Persist state to sessionStorage whenever key data changes
  useEffect(() => {
    if (step === 'upload' && !prescription) {
      clearSession();
    } else {
      saveSession({
        userId: user?.id || prescription?.userId,
        step,
        prescription,
        analysis,
        selectedLanguage,
        translatedData
      });
    }
  }, [user, step, prescription, analysis, selectedLanguage, translatedData]);

  const resumeAnalysis = useCallback(async (prescriptionId) => {
    setIsLoading(true);
    setLoadingMessage('Resuming analysis...');
    setError(null);
    setCanRetryAnalysis(false);
    try {
      const result = await getPrescription(prescriptionId);
      if (result.data.isAnalyzed) {
        setPrescription(result.data);
        setAnalysis({
          simplifiedExplanation: result.data.simplifiedExplanation,
          diagnosis: result.data.diagnosis,
          doctorNotes: result.data.doctorNotes
        });
        setStep('result');
      } else {
        const analysisResult = await analyzePrescription(prescriptionId);
        setAnalysis(analysisResult.data.analysis);
        setPrescription(analysisResult.data.prescription);
        setStep('result');
      }
    } catch (err) {
      setError(err.message || 'Analysis was interrupted. You can retry analysis or inspect the extracted text.');
      setCanRetryAnalysis(true);
      setStep('result');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // If refreshed during 'analyzing', resume from backend
  useEffect(() => {
    if (initialSaved?.step === 'analyzing' && initialSaved?.prescription?._id) {
      resumeAnalysis(initialSaved.prescription._id);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch profile picture when user is available
  useEffect(() => {
    if (user) {
      const token = localStorage.getItem('token');
      fetch(`${API_URL}/user/profile`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include'
      })
        .then(res => res.json())
        .then(data => {
          if (data.success && data.profile?.profilePicture) {
            setProfilePicture(data.profile.profilePicture);
          }
        })
        .catch(() => { });
    }
  }, [user]);

  const loadPrescriptionFromHistory = useCallback(async (prescriptionId) => {
    setIsLoading(true);
    setLoadingMessage('Loading prescription...');
    setError(null);
    setCanRetryAnalysis(false);
    setStep('analyzing');

    try {
      const result = await getPrescription(prescriptionId);
      setPrescription(result.data);

      if (result.data.isAnalyzed) {
        setAnalysis({
          simplifiedExplanation: result.data.simplifiedExplanation,
          diagnosis: result.data.diagnosis,
          doctorNotes: result.data.doctorNotes
        });
        setStep('result');
      } else {
        setLoadingMessage('Analyzing your prescription...');
        try {
          const analysisResult = await analyzePrescription(prescriptionId);
          setAnalysis(analysisResult.data.analysis);
          setPrescription(analysisResult.data.prescription);
        } catch (analysisErr) {
          setError(analysisErr.message || 'AI analysis failed. You can retry analysis or review the extracted text below.');
          setCanRetryAnalysis(true);
        }
        setStep('result');
      }
    } catch (err) {
      setError(err.message || 'Failed to load prescription');
      setStep('upload');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load prescription from URL if coming from dashboard
  useEffect(() => {
    const prescriptionId = searchParams.get('prescription');
    if (prescriptionId) {
      loadPrescriptionFromHistory(prescriptionId);
    }
  }, [searchParams, loadPrescriptionFromHistory]);

  // Close dialogs on Escape key
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (medicineInfo) setMedicineInfo(null);
        if (sidebarOpen) setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [medicineInfo, sidebarOpen]);

  const handleLogout = async () => {
    clearSession();
    await logout();
    navigate('/');
  };

  const handleUpload = async (file) => {
    setIsLoading(true);
    setLoadingMessage('Reading prescription image...');
    setError(null);
    setCanRetryAnalysis(false);
    setStatusNotice('');

    let uploadedPrescription = null;
    try {
      const uploadResult = await uploadPrescription(file);
      uploadedPrescription = uploadResult.data;
      setPrescription(uploadedPrescription);
      setStep('analyzing');
      setLoadingMessage('Organizing extracted details...');

      try {
        const analysisResult = await analyzePrescription(uploadedPrescription._id);
        setAnalysis(analysisResult.data.analysis);
        setPrescription(analysisResult.data.prescription);
      } catch (analysisErr) {
        setError(
          analysisErr.message ||
            'Your image was scanned, but AI analysis failed. You can retry AI analysis or review and add medicines manually.'
        );
        setCanRetryAnalysis(true);
      }
      setStep('result');
    } catch (err) {
      setError(err.message || 'Could not read the prescription image. Check your connection and try a clearer photo.');
      setStep('upload');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetryAnalysis = async () => {
    if (!prescription?._id) return;
    setIsLoading(true);
    setLoadingMessage('Retrying AI analysis...');
    setError(null);
    try {
      const analysisResult = await analyzePrescription(prescription._id);
      setAnalysis(analysisResult.data.analysis);
      setPrescription(analysisResult.data.prescription);
      setCanRetryAnalysis(false);
    } catch (err) {
      setError(err.message || 'AI analysis is still unavailable. You can still review and add medicines manually below.');
      setCanRetryAnalysis(true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLanguageChange = async (language) => {
    setSelectedLanguage(language);

    if (language === 'en' || !prescription) {
      setTranslatedData(null);
      return;
    }

    setIsLoading(true);
    setLoadingMessage('Translating...');
    try {
      const result = await translatePrescription(prescription._id, language);
      setTranslatedData(result.data);
      setError(null);
    } catch (err) {
      setError(err.message || 'Translation failed. Showing original English text.');
      setSelectedLanguage('en');
      setTranslatedData(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMedicineInfo = async (medicineName) => {
    setIsLoading(true);
    try {
      const result = await getMedicineInfo(medicineName);
      setMedicineInfo(result.data);
    } catch (err) {
      setError(err.message || 'Failed to get medicine details.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReviewMedicines = async (medicines) => {
    const result = await reviewPrescriptionMedicines(prescription._id, medicines);
    const reviewedMedicines = result.data.medicines || medicines;
    const previousMedicines = prescription?.medicines || analysis?.medicines || [];

    setPrescription(result.data);
    setAnalysis((previous) => ({
      ...previous,
      medicines: reviewedMedicines.map((medicine, index) => ({
        ...previousMedicines[index],
        ...medicine,
      })),
    }));
    setTranslatedData(null);
    setSelectedLanguage('en');
    setError(null);
    setStatusNotice('Saved your verified medicine details. Exports and reminders now use these corrections.');
  };

  const handleStartOver = () => {
    setStep('upload');
    setPrescription(null);
    setAnalysis(null);
    setTranslatedData(null);
    setSelectedLanguage('en');
    setError(null);
    setCanRetryAnalysis(false);
    setStatusNotice('');
    setMedicineInfo(null);
    clearSession();
  };

  const displayData = translatedData || analysis;
  const verifiedOrDraftMedicines = prescription?.medicines || analysis?.medicines || [];
  const displayMedicines =
    selectedLanguage !== 'en' && translatedData?.medicines
      ? translatedData.medicines
      : verifiedOrDraftMedicines;

  // Handle PDF export using the confirmed/current medicines
  const handleExportPDF = () => {
    if (!prescription) return;
    try {
      const fullPrescription = {
        ...prescription,
        ...analysis,
        medicines: verifiedOrDraftMedicines
      };
      exportPrescriptionPDF(fullPrescription);
    } catch {
      setError('Failed to export PDF. Please try again.');
    }
  };

  // Handle share using the confirmed/current medicines
  const handleShare = async () => {
    if (!prescription) return;
    try {
      const shared = await sharePrescription({
        ...prescription,
        medicines: verifiedOrDraftMedicines
      });
      if (!shared) {
        await navigator.clipboard.writeText(window.location.href);
        setStatusNotice('Link copied to clipboard.');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setStatusNotice('Link copied to clipboard.');
      } catch {
        setError('Unable to share. Please copy the URL manually.');
      }
    }
  };

  // Cache prescription locally for read-only offline viewing when user is signed in
  useEffect(() => {
    if (prescription && step === 'result' && user?.id) {
      cacheLocally({
        ...prescription,
        ...analysis,
        userId: prescription.userId || user.id,
        medicines: prescription.medicines || analysis?.medicines || [],
        _cachedAt: new Date().toISOString()
      }).catch(() => { });
    }
  }, [prescription, step, analysis, user]);

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`mobile-sidebar ${sidebarOpen ? 'open' : ''}`}
        aria-label="Mobile navigation"
        aria-hidden={!sidebarOpen}
      >
        <div className="sidebar-header">
          <div className="logo">
            <div className="pill-logo" aria-hidden="true">
              <div className="pill-top"></div>
              <div className="pill-bottom"></div>
            </div>
            <h1>Prescripto</h1>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        {user && (
          <div className="sidebar-content">
            <div className="sidebar-user">
              <div className="user-avatar large">
                {profilePicture ? (
                  <img src={profilePicture} alt={user.name} />
                ) : (
                  user.name.charAt(0).toUpperCase()
                )}
              </div>
              <div className="sidebar-user-info">
                <span className="user-name">{user.name}</span>
                <span className="user-email">{user.email}</span>
              </div>
            </div>
            <nav className="sidebar-nav">
              <button type="button" onClick={() => { navigate('/dashboard'); setSidebarOpen(false); }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                </svg>
                Dashboard
              </button>
              <button type="button" onClick={() => { navigate('/reminders'); setSidebarOpen(false); }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                Reminders
              </button>
              <button type="button" onClick={() => { handleLogout(); setSidebarOpen(false); }} className="logout">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                Logout
              </button>
            </nav>
          </div>
        )}
      </aside>

      {/* Header */}
      <header className="header">
        <div className="container">
          <div className="header-content">
            <div className="logo">
              <div className="pill-logo" aria-hidden="true">
                <div className="pill-top"></div>
                <div className="pill-bottom"></div>
              </div>
              <h1>Prescripto</h1>
            </div>
            <p className="tagline">Understand your prescription in simple words</p>

            {/* Desktop User Menu */}
            {user && (
              <div className="user-menu desktop-only">
                <div className="user-avatar">
                  {profilePicture ? (
                    <img src={profilePicture} alt={user.name} />
                  ) : (
                    user.name.charAt(0).toUpperCase()
                  )}
                </div>
                <span className="user-name">{user.name}</span>
                <button type="button" className="dashboard-btn" onClick={() => navigate('/dashboard')}>
                  Dashboard
                </button>
                <button type="button" className="logout-btn" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            )}

            {/* Mobile Hamburger Menu */}
            {user && (
              <button
                type="button"
                className="hamburger-btn mobile-only"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={sidebarOpen}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="main">
        <div className="container">
          {/* Error Alert */}
          {error && (
            <div className="alert alert-error" role="alert">
              <span aria-hidden="true">⚠️</span>
              <div className="alert-body">
                <p>{error}</p>
                {canRetryAnalysis && prescription?._id && (
                  <button
                    type="button"
                    className="alert-retry-btn"
                    onClick={handleRetryAnalysis}
                    disabled={isLoading}
                  >
                    Retry AI Analysis
                  </button>
                )}
              </div>
              <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">✕</button>
            </div>
          )}

          {/* Status Notice */}
          {statusNotice && (
            <div className="alert alert-success" role="status" aria-live="polite">
              <span aria-hidden="true">✅</span>
              <p>{statusNotice}</p>
              <button type="button" onClick={() => setStatusNotice('')} aria-label="Dismiss notice">✕</button>
            </div>
          )}

          {/* Upload Step */}
          {step === 'upload' && (
            <section className="section upload-section animate-fadeIn">
              <div className="section-header">
                <h2>Upload Your Prescription</h2>
                <p>Take a photo or upload an image of your prescription, review the extracted medicines, and keep track of your schedule.</p>
              </div>
              <UploadBox onUpload={handleUpload} isLoading={isLoading} />

              <div className="features">
                <div className="feature">
                  <div className="feature-icon ocr" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.35-4.35" />
                    </svg>
                  </div>
                  <h4>OCR + Human Review</h4>
                  <p>Extracts prescription text and lets you verify every medicine</p>
                </div>
                <div className="feature">
                  <div className="feature-icon ai" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2a4 4 0 0 1 4 4c0 1.95-1.4 3.58-3.25 3.93" />
                      <path d="M8 6a4 4 0 0 1 8 0" />
                      <path d="M12 2v4" />
                      <rect x="3" y="14" width="18" height="8" rx="2" />
                      <path d="M7 14v4" />
                      <path d="M12 14v4" />
                      <path d="M17 14v4" />
                    </svg>
                  </div>
                  <h4>Educational Summaries</h4>
                  <p>AI explains medical terms in plain language — always verify with a clinician</p>
                </div>
                <div className="feature">
                  <div className="feature-icon lang" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M2 12h20" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  </div>
                  <h4>13+ Languages</h4>
                  <p>Hindi, Tamil, Telugu, Bengali &amp; more</p>
                </div>
              </div>
            </section>
          )}

          {/* Analyzing Step */}
          {step === 'analyzing' && (
            <section className="section analyzing-section animate-fadeIn" aria-live="polite">
              <Loader size="lg" text={loadingMessage} />
              <p className="analyzing-hint">This may take a few seconds</p>
            </section>
          )}

          {/* Result Step */}
          {step === 'result' && prescription && (
            <section className="section result-section animate-fadeInUp">
              <div className="result-header">
                <div>
                  <h2>Your Prescription</h2>
                  <p className="text-muted text-sm">
                    Uploaded on {new Date(prescription.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </p>
                </div>
                <div className="result-actions">
                  <LanguageSelector
                    selectedLanguage={selectedLanguage}
                    onLanguageChange={handleLanguageChange}
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    className="btn btn-icon"
                    onClick={handleExportPDF}
                    title="Download PDF"
                    aria-label="Download prescription summary as PDF"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon"
                    onClick={handleShare}
                    title="Share"
                    aria-label="Share prescription"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={handleStartOver}>
                    ← New Upload
                  </button>
                </div>
              </div>

              {isLoading && (
                <div className="result-loading" aria-live="polite">
                  <Loader size="sm" text={loadingMessage} />
                </div>
              )}

              {/* Verification Warning for Unconfirmed Prescriptions */}
              {!prescription.medicinesReviewedAt && (
                <div className="review-warning-banner" role="note">
                  <span aria-hidden="true">⚠️</span>
                  <div>
                    <strong>Review required before relying on these details:</strong> OCR and AI can misread medicine names, strengths, or schedules. Confirm the medicines below against your original prescription before exporting or setting reminders.
                  </div>
                </div>
              )}

              {/* Always show MedicineReview so users can verify, edit, or add missed medicines */}
              <div className="medicines-section">
                <div className="medicines-section-header">
                  <h3>💊 Medicines ({displayMedicines.length})</h3>
                  <button
                    type="button"
                    className="btn btn-primary reminder-cta-btn"
                    onClick={() => setShowReminderModal(true)}
                  >
                    + Set Reminder
                  </button>
                </div>

                <MedicineReview
                  medicines={verifiedOrDraftMedicines}
                  reviewedAt={prescription.medicinesReviewedAt}
                  imagePath={prescription.imagePath}
                  extractedText={prescription.extractedText}
                  onSave={handleReviewMedicines}
                />

                {displayMedicines.length > 0 && (
                  <div className="medicines-grid">
                    {displayMedicines.map((medicine, index) => (
                      <MedicineCard
                        key={`${index}-${medicine.name}`}
                        medicine={medicine}
                        isReviewed={Boolean(prescription.medicinesReviewedAt)}
                        onInfoClick={handleMedicineInfo}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* AI Educational Interpretation Banner */}
              {(displayData?.simplifiedExplanation ||
                displayData?.diagnosis ||
                displayData?.overallAdvice ||
                displayData?.lifestyleAdvice?.length > 0 ||
                displayData?.dosAndDonts?.dos?.length > 0 ||
                displayData?.dosAndDonts?.donts?.length > 0) && (
                <div className="ai-interpretation-banner" role="note">
                  <span className="ai-badge">AI Interpretation</span>
                  <p>
                    The summary and guidance below are generated by AI from the extracted OCR text for educational understanding only. They are <strong>not verified medical advice</strong>. Always consult your doctor or pharmacist.
                  </p>
                </div>
              )}

              {/* Prescription Info Card - Patient, Doctor, Hospital, Date */}
              {(displayData?.patientInfo || displayData?.doctorInfo || displayData?.prescriptionDate) && (
                <div className="prescription-info-card">
                  <div className="info-card-header">
                    <span className="info-card-icon" aria-hidden="true">📋</span>
                    <h3>Extracted Header Details (AI)</h3>
                  </div>
                  <div className="info-card-grid">
                    {displayData?.doctorInfo?.name && (
                      <div className="info-item doctor">
                        <span className="info-icon" aria-hidden="true">👨‍⚕️</span>
                        <div className="info-content">
                          <span className="info-label">Doctor</span>
                          <span className="info-value">{displayData.doctorInfo.name}</span>
                          {displayData.doctorInfo.qualification && (
                            <span className="info-sub">{displayData.doctorInfo.qualification}</span>
                          )}
                          {displayData.doctorInfo.specialization && (
                            <span className="info-sub">{displayData.doctorInfo.specialization}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {displayData?.doctorInfo?.hospital && (
                      <div className="info-item hospital">
                        <span className="info-icon" aria-hidden="true">🏥</span>
                        <div className="info-content">
                          <span className="info-label">Hospital/Clinic</span>
                          <span className="info-value">{displayData.doctorInfo.hospital}</span>
                        </div>
                      </div>
                    )}

                    {displayData?.patientInfo?.name && (
                      <div className="info-item patient">
                        <span className="info-icon" aria-hidden="true">👤</span>
                        <div className="info-content">
                          <span className="info-label">Patient</span>
                          <span className="info-value">{displayData.patientInfo.name}</span>
                          {(displayData.patientInfo.age || displayData.patientInfo.gender) && (
                            <span className="info-sub">
                              {displayData.patientInfo.age && `${displayData.patientInfo.age}`}
                              {displayData.patientInfo.age && displayData.patientInfo.gender && ' • '}
                              {displayData.patientInfo.gender}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {displayData?.prescriptionDate && (
                      <div className="info-item date">
                        <span className="info-icon" aria-hidden="true">📅</span>
                        <div className="info-content">
                          <span className="info-label">Date</span>
                          <span className="info-value">{displayData.prescriptionDate}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Simplified Explanation */}
              {displayData?.simplifiedExplanation && (
                <div className="explanation-card">
                  <div className="explanation-header">
                    <div className="explanation-icon" aria-hidden="true">💡</div>
                    <h3>AI Summary in Simple Words</h3>
                  </div>
                  <p className="explanation-text">
                    {displayData.simplifiedExplanation}
                  </p>
                </div>
              )}

              {/* Diagnosis if present */}
              {displayData?.diagnosis && (
                <div className="diagnosis-card">
                  <h4>Extracted Diagnosis / Condition (AI)</h4>
                  <p>{displayData.diagnosis}</p>
                </div>
              )}

              {/* Overall Advice from AI */}
              {displayData?.overallAdvice && (
                <div className="advice-card">
                  <div className="advice-header">
                    <span className="advice-icon" aria-hidden="true">📝</span>
                    <h4>AI Educational Guidance</h4>
                  </div>
                  <p>{displayData.overallAdvice}</p>
                </div>
              )}

              {/* Lifestyle Advice Section */}
              {displayData?.lifestyleAdvice?.length > 0 && (
                <div className="lifestyle-section">
                  <h3>🌿 Lifestyle Notes Extracted by AI</h3>
                  <div className="lifestyle-grid">
                    {displayData.lifestyleAdvice.map((item, index) => (
                      <div key={index} className="lifestyle-card">
                        <div className="lifestyle-number">{index + 1}</div>
                        <div className="lifestyle-content">
                          <p className="lifestyle-advice">{item.advice}</p>
                          <div className="lifestyle-meta">
                            {item.category && (
                              <span className="lifestyle-category">{item.category}</span>
                            )}
                            {item.frequency && (
                              <span className="lifestyle-frequency">📅 {item.frequency}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Do's and Don'ts Section */}
              {(displayData?.dosAndDonts?.dos?.length > 0 || displayData?.dosAndDonts?.donts?.length > 0) && (
                <div className="dos-donts-section">
                  <h3>✅ Do's &amp; ❌ Don'ts (AI Extracted)</h3>
                  <div className="dos-donts-grid">
                    {displayData.dosAndDonts?.dos?.length > 0 && (
                      <div className="dos-card">
                        <h4>✅ DO</h4>
                        <ul>
                          {displayData.dosAndDonts.dos.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {displayData.dosAndDonts?.donts?.length > 0 && (
                      <div className="donts-card">
                        <h4>❌ DON'T</h4>
                        <ul>
                          {displayData.dosAndDonts.donts.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Follow-up Instructions */}
              {displayData?.followUp && (
                <div className="followup-card">
                  <div className="followup-header">
                    <span className="followup-icon" aria-hidden="true">📆</span>
                    <h4>Follow-up Instructions (AI Extracted)</h4>
                  </div>
                  <p>{displayData.followUp}</p>
                </div>
              )}

              {/* No Content Message - only if no medicines AND no lifestyle advice */}
              {(!displayMedicines || displayMedicines.length === 0) &&
                (!displayData?.lifestyleAdvice || displayData.lifestyleAdvice.length === 0) && (
                  <div className="no-medicines-message">
                    <div className="no-medicines-icon" aria-hidden="true">📋</div>
                    <h3>Limited Information Extracted</h3>
                    <p>OCR or AI could not extract structured medicines from this image. You can add medicines manually above, compare with the extracted text below, or upload a clearer photo.</p>
                  </div>
                )}

              {/* Medicine Info Modal */}
              {medicineInfo && (
                <div className="modal-overlay" onClick={() => setMedicineInfo(null)}>
                  <div
                    className="modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="medicine-info-title"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="modal-header">
                      <h3 id="medicine-info-title">{medicineInfo.name}</h3>
                      <button
                        type="button"
                        className="modal-close"
                        onClick={() => setMedicineInfo(null)}
                        aria-label="Close medicine information"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="modal-body">
                      <p className="modal-ai-warning">
                        AI-generated educational reference — not verified medical advice.
                      </p>
                      {medicineInfo.genericName && (
                        <p className="text-muted mb-4" style={{ fontSize: '0.875rem' }}>
                          Generic name: {medicineInfo.genericName}
                        </p>
                      )}
                      {medicineInfo.simpleExplanation && (
                        <div className="modal-section">
                          <h4>💡 What it does</h4>
                          <p>{medicineInfo.simpleExplanation}</p>
                        </div>
                      )}
                      {medicineInfo.uses?.length > 0 && (
                        <div className="modal-section">
                          <h4>✅ Common Uses</h4>
                          <ul>
                            {medicineInfo.uses.map((use, i) => (
                              <li key={i}>{use}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {medicineInfo.sideEffects?.length > 0 && (
                        <div className="modal-section">
                          <h4>⚠️ Possible Side Effects</h4>
                          <ul>
                            {medicineInfo.sideEffects.map((effect, i) => (
                              <li key={i}>{effect}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {medicineInfo.precautions?.length > 0 && (
                        <div className="modal-section">
                          <h4>📌 Precautions</h4>
                          <ul>
                            {medicineInfo.precautions.map((precaution, i) => (
                              <li key={i}>{precaution}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Reminder Creation Modal */}
              {showReminderModal && (
                <AddReminderModal
                  onClose={() => setShowReminderModal(false)}
                  prescriptionId={prescription._id}
                  prescriptionMedicines={verifiedOrDraftMedicines}
                  onCreated={() => {
                    setShowReminderModal(false);
                    setStatusNotice('Medicine reminder created using your prescription details.');
                  }}
                />
              )}

              {/* Extracted Text */}
              <details className="extracted-text-section" open={!prescription.medicinesReviewedAt}>
                <summary>Original Extracted Text (OCR Output)</summary>
                <pre className="extracted-text">{prescription.extractedText}</pre>
              </details>
            </section>
          )}
        </div>
      </main>

      {/* ChatBot */}
      {prescription && <ChatBot prescriptionId={prescription._id} />}

      {/* Footer */}
      <footer className="app-footer">
        <div className="container">
          <div className="app-footer-grid">
            <div className="app-footer-brand">
              <div className="app-footer-logo">
                <div className="app-footer-logo-mark" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                  </svg>
                </div>
                <span>Prescripto</span>
              </div>
              <p className="app-footer-tagline">Making prescriptions easier to understand for everyone.</p>
            </div>

            <div className="app-footer-links">
              <h4>Features</h4>
              <ul>
                <li><Link to="/app">Prescription Review</Link></li>
                <li><Link to="/reminders">Medicine Reminders</Link></li>
                <li><Link to="/dashboard">Dashboard &amp; History</Link></li>
                <li><Link to="/pharmacy">Pharmacy Finder</Link></li>
              </ul>
            </div>

            <div className="app-footer-links">
              <h4>Resources</h4>
              <ul>
                <li><Link to="/#how">How It Works</Link></li>
                <li><Link to="/privacy">Privacy Policy</Link></li>
                <li><Link to="/terms">Terms of Service</Link></li>
                <li><a href="mailto:support@prescripto.app">Contact Us</a></li>
              </ul>
            </div>
          </div>

          <div className="app-footer-bottom">
            <p>© {new Date().getFullYear()} Prescripto. All rights reserved.</p>
            <p className="app-footer-disclaimer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              For educational purposes only. Always consult your doctor for medical advice.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
