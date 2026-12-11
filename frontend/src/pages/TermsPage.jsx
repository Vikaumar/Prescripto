import { Link } from 'react-router-dom';
import './LegalPages.css';

function TermsPage() {
  return (
    <main className="legal-page">
      <article className="legal-container">
        <Link to="/" className="legal-back">
          ← Back to Prescripto
        </Link>
        <h1>Terms of Service</h1>
        <p className="legal-updated">Last updated: December 11, 2026</p>

        <section className="legal-section">
          <h2>1. Educational Tool — Not Medical Advice</h2>
          <p>
            Prescripto helps organize prescriptions and explain medical terminology in plain language for educational and personal reference only. Prescripto does not provide medical diagnosis, treatment recommendations, or verified clinical advice.
          </p>
        </section>

        <section className="legal-section">
          <h2>2. Verify All OCR &amp; AI Outputs</h2>
          <p>
            Automated optical character recognition (OCR) and AI models can misread handwriting, abbreviations, dosages, frequencies, or medicine names. You are responsible for comparing every extracted medicine, strength, and schedule against your physical prescription and confirming with a licensed doctor or pharmacist before acting on any information, exporting summaries, or setting reminders.
          </p>
        </section>

        <section className="legal-section">
          <h2>3. Account Security</h2>
          <p>
            You are responsible for keeping your account credentials confidential and signing out on shared devices. Prescripto clears local cached health data on sign-out, but you should avoid storing sensitive records on untrusted public devices.
          </p>
        </section>

        <section className="legal-section">
          <h2>4. Service Availability</h2>
          <p>
            Prescription uploads, OCR scanning, AI explanations, translations, and saving changes require an active internet connection and configured third-party provider availability. Emergency medical situations require immediate contact with local emergency services or a healthcare professional.
          </p>
        </section>

        <div className="legal-footer-links">
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/dashboard">Dashboard</Link>
        </div>
      </article>
    </main>
  );
}

export default TermsPage;
