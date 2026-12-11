import { useState, useRef } from 'react';
import './UploadBox.css';
import WebcamCapture from './WebcamCapture';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

function UploadBox({ onUpload, isLoading = false }) {
    const [isDragging, setIsDragging] = useState(false);
    const [preview, setPreview] = useState(null);
    const [fileName, setFileName] = useState('');
    const [validationError, setValidationError] = useState('');
    const [showWebcam, setShowWebcam] = useState(false);
    const fileInputRef = useRef(null);
    const cameraInputRef = useRef(null);

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const validateAndHandleFile = (file) => {
        setValidationError('');
        if (!ALLOWED_MIME_TYPES.has(file.type)) {
            setValidationError('Please choose a JPG, JPEG, or PNG image file.');
            return;
        }
        if (file.size > MAX_FILE_BYTES) {
            setValidationError('File is too large. Please upload an image under 5MB.');
            return;
        }

        setFileName(file.name);

        const reader = new FileReader();
        reader.onload = (e) => {
            setPreview(e.target.result);
        };
        reader.readAsDataURL(file);

        if (onUpload) {
            onUpload(file);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);

        const file = e.dataTransfer.files[0];
        if (file) {
            validateAndHandleFile(file);
        }
    };

    const handleFileInput = (e) => {
        const file = e.target.files[0];
        if (file) {
            validateAndHandleFile(file);
        }
    };

    const handleBrowseClick = (e) => {
        e.stopPropagation();
        if (!isLoading) {
            fileInputRef.current?.click();
        }
    };

    const handleCameraClick = (e) => {
        e.stopPropagation();
        if (!isLoading) {
            if (isMobile) {
                cameraInputRef.current?.click();
            } else {
                setShowWebcam(true);
            }
        }
    };

    const handleWebcamCapture = (file) => {
        validateAndHandleFile(file);
        setShowWebcam(false);
    };

    const handleClear = (e) => {
        e.stopPropagation();
        setPreview(null);
        setFileName('');
        setValidationError('');
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        if (cameraInputRef.current) {
            cameraInputRef.current.value = '';
        }
    };

    return (
        <>
            <div
                className={`upload-box ${isDragging ? 'dragging' : ''} ${preview ? 'has-preview' : ''} ${isLoading ? 'loading' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/jpg"
                    aria-label="Choose prescription image file"
                    onChange={handleFileInput}
                    className="upload-input"
                    disabled={isLoading}
                />

                <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    aria-label="Take photo of prescription"
                    onChange={handleFileInput}
                    className="upload-input"
                    disabled={isLoading}
                />

                {preview ? (
                    <div className="upload-preview">
                        <img src={preview} alt="Prescription preview" className="preview-image" />
                        <div className="preview-overlay">
                            <span className="preview-filename">{fileName}</span>
                            {!isLoading && (
                                <button type="button" className="preview-clear" onClick={handleClear}>
                                    ✕ Remove
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="upload-content">
                        <div className="upload-icon" aria-hidden="true">
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="17 8 12 3 7 8" />
                                <line x1="12" y1="3" x2="12" y2="15" />
                            </svg>
                        </div>
                        <h3 className="upload-title">Upload Prescription</h3>
                        <p className="upload-subtitle">
                            Drag &amp; drop your prescription image here, or capture a clear well-lit photo
                        </p>

                        <div className="upload-actions">
                            <button type="button" className="upload-btn browse" onClick={handleBrowseClick} disabled={isLoading}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                                </svg>
                                Browse Files
                            </button>
                            <button type="button" className="upload-btn camera" onClick={handleCameraClick} disabled={isLoading}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                    <circle cx="12" cy="13" r="4" />
                                </svg>
                                Take Photo
                            </button>
                        </div>

                        {validationError && (
                            <p className="upload-validation-error" role="alert">
                                {validationError}
                            </p>
                        )}

                        <p className="upload-hint">
                            Supports JPG, JPEG, PNG (max 5MB)
                        </p>
                    </div>
                )}

                {isLoading && (
                    <div className="upload-loading-overlay" aria-live="polite">
                        <div className="upload-loading-spinner" />
                        <p>Processing your prescription...</p>
                    </div>
                )}
            </div>

            <WebcamCapture
                isOpen={showWebcam}
                onClose={() => setShowWebcam(false)}
                onCapture={handleWebcamCapture}
            />
        </>
    );
}

export default UploadBox;
