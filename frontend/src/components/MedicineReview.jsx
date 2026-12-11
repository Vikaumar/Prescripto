import { useEffect, useState } from 'react';
import './MedicineReview.css';

const EMPTY_MEDICINE = {
    name: '',
    dosage: '',
    frequency: '',
    duration: '',
    instructions: '',
};

const hasUncertainText = (medicine) =>
    Object.values(medicine || {}).some(
        (value) => typeof value === 'string' && value.toLowerCase().includes('[uncertain]')
    );

function MedicineReview({ medicines, reviewedAt, imagePath, extractedText, onSave }) {
    const [draft, setDraft] = useState(medicines);
    const [isEditing, setIsEditing] = useState(!reviewedAt);
    const [isSaving, setIsSaving] = useState(false);
    const [showOcrText, setShowOcrText] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        setDraft(medicines);
        setIsEditing(!reviewedAt);
    }, [medicines, reviewedAt]);

    const updateMedicine = (index, field, value) => {
        setDraft((current) =>
            current.map((medicine, medicineIndex) =>
                medicineIndex === index ? { ...medicine, [field]: value } : medicine
            )
        );
    };

    const handleAddMedicine = () => {
        setDraft((current) => [...current, { ...EMPTY_MEDICINE }]);
        setIsEditing(true);
    };

    const handleRemoveMedicine = (index) => {
        setDraft((current) => current.filter((_, medicineIndex) => medicineIndex !== index));
    };

    const handleCancel = () => {
        setDraft(medicines);
        setError('');
        setIsEditing(false);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (draft.some((medicine) => !medicine.name?.trim())) {
            setError(
                'Every medicine needs a name. If a name is unclear, compare it with the original prescription and ask a pharmacist.'
            );
            return;
        }

        setIsSaving(true);
        setError('');
        try {
            await onSave(draft);
            setIsEditing(false);
        } catch (saveError) {
            setError(saveError.message || 'Could not save your review. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const needsVerification = !reviewedAt;

    return (
        <section
            className={`medicine-review ${reviewedAt ? 'is-reviewed' : 'needs-review'}`}
            aria-labelledby="medicine-review-heading"
        >
            <div className="medicine-review-header">
                <div>
                    <p className="medicine-review-eyebrow">
                        {reviewedAt ? 'Verified by you' : 'OCR / AI Draft — Verification required'}
                    </p>
                    <h3 id="medicine-review-heading">
                        {reviewedAt ? 'Confirmed medicine details' : 'Check and correct the extracted medicines'}
                    </h3>
                    <p className="medicine-review-copy">
                        {needsVerification
                            ? 'Automated OCR and AI can misread handwriting, strengths, or schedules. Compare each medicine against your physical prescription before saving, exporting, or setting reminders.'
                            : 'These details reflect your saved verification and are used in your PDF exports and medicine reminders. Always follow your prescribing doctor or pharmacist.'}
                    </p>
                </div>
                {!isEditing && (
                    <button
                        type="button"
                        className="medicine-review-edit"
                        onClick={() => setIsEditing(true)}
                    >
                        Edit details
                    </button>
                )}
            </div>

            <div className="medicine-review-source-grid">
                {typeof imagePath === 'string' && imagePath.startsWith('https://') && (
                    <figure className="medicine-review-source">
                        <a href={imagePath} target="_blank" rel="noreferrer">
                            <img src={imagePath} alt="Original uploaded prescription" />
                        </a>
                        <figcaption>Original prescription — tap to inspect full size.</figcaption>
                    </figure>
                )}

                {extractedText && (
                    <div className="medicine-review-ocr-box">
                        <button
                            type="button"
                            className="medicine-review-ocr-toggle"
                            aria-expanded={showOcrText}
                            onClick={() => setShowOcrText((prev) => !prev)}
                        >
                            <span>{showOcrText ? 'Hide' : 'Compare'} Raw Extracted Text (OCR)</span>
                            <span aria-hidden="true">{showOcrText ? '▲' : '▼'}</span>
                        </button>
                        {showOcrText && (
                            <div className="medicine-review-ocr-content">
                                <p className="medicine-review-ocr-note">
                                    Raw text read from image before AI interpretation:
                                </p>
                                <pre>{extractedText}</pre>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {isEditing && (
                <form onSubmit={handleSubmit}>
                    {draft.length === 0 ? (
                        <div className="medicine-review-empty">
                            <p>No medicines are currently listed. Add any medicines from your prescription or confirm an empty list.</p>
                        </div>
                    ) : (
                        <div className="medicine-review-list">
                            {draft.map((medicine, index) => {
                                const uncertain = hasUncertainText(medicine);
                                const missingSchedule = !medicine.dosage?.trim() || !medicine.frequency?.trim();
                                return (
                                    <fieldset
                                        className={`medicine-review-item ${uncertain ? 'has-uncertainty' : ''}`}
                                        key={`review-med-${index}`}
                                    >
                                        <div className="medicine-review-item-top">
                                            <legend>Medicine {index + 1}</legend>
                                            <button
                                                type="button"
                                                className="medicine-review-remove"
                                                onClick={() => handleRemoveMedicine(index)}
                                                aria-label={`Remove medicine ${index + 1}`}
                                            >
                                                Remove
                                            </button>
                                        </div>

                                        {(uncertain || missingSchedule) && (
                                            <p className="medicine-review-caution">
                                                {uncertain
                                                    ? '⚠️ Marked uncertain by OCR — verify spelling and strength against the original prescription.'
                                                    : 'ℹ️ Strength or frequency is blank — confirm against the original prescription.'}
                                            </p>
                                        )}

                                        <label>
                                            Name *
                                            <input
                                                required
                                                maxLength={200}
                                                value={medicine.name || ''}
                                                onChange={(event) => updateMedicine(index, 'name', event.target.value)}
                                            />
                                        </label>
                                        <div className="medicine-review-fields">
                                            <label>
                                                Strength / dose
                                                <input
                                                    maxLength={100}
                                                    placeholder="e.g., 500 mg"
                                                    value={medicine.dosage || ''}
                                                    onChange={(event) => updateMedicine(index, 'dosage', event.target.value)}
                                                />
                                            </label>
                                            <label>
                                                Frequency
                                                <input
                                                    maxLength={200}
                                                    placeholder="e.g., Twice daily"
                                                    value={medicine.frequency || ''}
                                                    onChange={(event) => updateMedicine(index, 'frequency', event.target.value)}
                                                />
                                            </label>
                                            <label>
                                                Duration
                                                <input
                                                    maxLength={100}
                                                    placeholder="e.g., 5 days"
                                                    value={medicine.duration || ''}
                                                    onChange={(event) => updateMedicine(index, 'duration', event.target.value)}
                                                />
                                            </label>
                                        </div>
                                        <label>
                                            Instructions
                                            <textarea
                                                maxLength={1000}
                                                rows={2}
                                                placeholder="e.g., Take after food"
                                                value={medicine.instructions || ''}
                                                onChange={(event) => updateMedicine(index, 'instructions', event.target.value)}
                                            />
                                        </label>
                                    </fieldset>
                                );
                            })}
                        </div>
                    )}

                    {error && (
                        <p className="medicine-review-error" role="alert">
                            {error}
                        </p>
                    )}

                    <div className="medicine-review-actions">
                        <button
                            type="button"
                            className="medicine-review-add"
                            onClick={handleAddMedicine}
                            disabled={isSaving || draft.length >= 50}
                        >
                            + Add medicine
                        </button>
                        <div className="medicine-review-actions-right">
                            {reviewedAt && (
                                <button
                                    type="button"
                                    className="medicine-review-cancel"
                                    onClick={handleCancel}
                                    disabled={isSaving}
                                >
                                    Cancel
                                </button>
                            )}
                            <button type="submit" className="medicine-review-save" disabled={isSaving}>
                                {isSaving ? 'Saving…' : 'Save and confirm details'}
                            </button>
                        </div>
                    </div>
                </form>
            )}

            {!isEditing && reviewedAt && (
                <p className="medicine-review-date">
                    Confirmed {new Date(reviewedAt).toLocaleDateString()}
                </p>
            )}
        </section>
    );
}

export default MedicineReview;
