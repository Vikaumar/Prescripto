import { useEffect, useState } from 'react';
import './MedicineReview.css';

function MedicineReview({ medicines, reviewedAt, imagePath, onSave }) {
    const [draft, setDraft] = useState(medicines);
    const [isEditing, setIsEditing] = useState(!reviewedAt);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        setDraft(medicines);
        setIsEditing(!reviewedAt);
    }, [medicines, reviewedAt]);

    if (medicines.length === 0) {
        return null;
    }

    const updateMedicine = (index, field, value) => {
        setDraft((current) => current.map((medicine, medicineIndex) =>
            medicineIndex === index
                ? { ...medicine, [field]: value }
                : medicine
        ));
    };

    const handleCancel = () => {
        setDraft(medicines);
        setError('');
        setIsEditing(false);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (draft.some((medicine) => !medicine.name?.trim())) {
            setError('Every medicine needs a name. If a name is unclear, compare it with the original and ask a pharmacist.');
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

    return (
        <section className={`medicine-review ${reviewedAt ? 'is-reviewed' : 'needs-review'}`}>
            <div className="medicine-review-header">
                <div>
                    <p className="medicine-review-eyebrow">
                        {reviewedAt ? 'Review saved' : 'Please verify'}
                    </p>
                    <h3>Check the medicine details</h3>
                    <p className="medicine-review-copy">
                        AI can misread prescriptions. Compare each detail with the original and ask a pharmacist or doctor if anything is unclear.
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

            {typeof imagePath === 'string' && imagePath.startsWith('https://') && (
                <figure className="medicine-review-source">
                    <a href={imagePath} target="_blank" rel="noreferrer">
                        <img src={imagePath} alt="Original uploaded prescription" />
                    </a>
                    <figcaption>Original prescription — compare each detail before confirming.</figcaption>
                </figure>
            )}

            {isEditing && (
                <form onSubmit={handleSubmit}>
                    <div className="medicine-review-list">
                        {draft.map((medicine, index) => (
                            <fieldset className="medicine-review-item" key={`${index}-${medicine.name}`}>
                                <legend>Medicine {index + 1}</legend>
                                <label>
                                    Name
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
                                            value={medicine.dosage || ''}
                                            onChange={(event) => updateMedicine(index, 'dosage', event.target.value)}
                                        />
                                    </label>
                                    <label>
                                        Frequency
                                        <input
                                            maxLength={200}
                                            value={medicine.frequency || ''}
                                            onChange={(event) => updateMedicine(index, 'frequency', event.target.value)}
                                        />
                                    </label>
                                    <label>
                                        Duration
                                        <input
                                            maxLength={100}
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
                                        value={medicine.instructions || ''}
                                        onChange={(event) => updateMedicine(index, 'instructions', event.target.value)}
                                    />
                                </label>
                            </fieldset>
                        ))}
                    </div>
                    {error && <p className="medicine-review-error" role="alert">{error}</p>}
                    <div className="medicine-review-actions">
                        {reviewedAt && (
                            <button type="button" className="medicine-review-cancel" onClick={handleCancel} disabled={isSaving}>
                                Cancel
                            </button>
                        )}
                        <button type="submit" className="medicine-review-save" disabled={isSaving}>
                            {isSaving ? 'Saving…' : 'Save and confirm details'}
                        </button>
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
