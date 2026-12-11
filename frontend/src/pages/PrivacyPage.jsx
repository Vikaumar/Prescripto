import { Link } from 'react-router-dom';
import './LegalPages.css';

function PrivacyPage() {
  return (
    <main className="legal-page">
      <article className="legal-container">
        <Link to="/" className="legal-back">
          ← Back to Prescripto
        </Link>
        <h1>Privacy Policy</h1>
        <p className="legal-updated">Last updated: December 11, 2026</p>

        <section className="legal-section">
          <h2>1. Information You Provide</h2>
          <p>
            When you create an account and upload a prescription, Prescripto stores your account details (name, email, hashed password), uploaded prescription images, OCR-extracted text, medicine review corrections, medication reminders, and any family or refill records you enter.
          </p>
        </section>

        <section className="legal-section">
          <h2>2. How Prescription Processing Works</h2>
          <ul>
            <li>
              <strong>OCR &amp; AI Providers:</strong> To read prescription images and generate plain-language summaries or translations, images and extracted text may be sent to configured third-party OCR and AI providers.
            </li>
            <li>
              <strong>Owner-Scoped Access:</strong> Prescription reads, edits, AI analysis, chat, translation, reminders, and deletion endpoints require authentication and are scoped to your signed-in account.
            </li>
            <li>
              <strong>Transport &amp; API Caching:</strong> Authenticated API responses send <code>Cache-Control: no-store</code> headers, and the service worker does not cache private prescription API responses.
            </li>
          </ul>
        </section>

        <section className="legal-section">
          <h2>3. Local Device Storage &amp; Offline Mode</h2>
          <p>
            Prescripto keeps temporary active-screen state in <code>sessionStorage</code> and stores recently opened prescription summaries in local browser storage (IndexedDB) for read-only offline viewing. Offline mutation syncing is not supported.
          </p>
          <p>
            All local session and offline cached health data is cleared automatically when you log out, and you can also clear it anytime from the <strong>Offline Data &amp; Privacy</strong> section on your Dashboard.
          </p>
        </section>

        <section className="legal-section">
          <h2>4. Deleting Your Data</h2>
          <p>
            You can delete any prescription from your Dashboard. Deleting a prescription removes the database record, its stored image (when cloud storage is configured), and its locally cached copy on your current device.
          </p>
        </section>

        <section className="legal-section" id="contact">
          <h2>5. Contact Us</h2>
          <p>
            For privacy questions or data deletion requests, contact{' '}
            <a href="mailto:support@prescripto.app">support@prescripto.app</a>.
          </p>
        </section>

        <div className="legal-footer-links">
          <Link to="/terms">Terms of Service</Link>
          <Link to="/dashboard">Dashboard</Link>
        </div>
      </article>
    </main>
  );
}

export default PrivacyPage;
