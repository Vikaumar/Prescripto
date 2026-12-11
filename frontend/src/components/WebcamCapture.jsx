import { useState, useRef, useEffect, useCallback } from 'react';
import './WebcamCapture.css';

function WebcamCapture({ isOpen, onClose, onCapture }) {
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const [error, setError] = useState(null);
    const [isReady, setIsReady] = useState(false);
    const [retryCount, setRetryCount] = useState(0);

    const stopTracks = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
    }, []);

    useEffect(() => {
        if (!isOpen) {
            stopTracks();
            return;
        }

        let cancelled = false;

        navigator.mediaDevices
            .getUserMedia({
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'environment'
                },
                audio: false
            })
            .then((mediaStream) => {
                if (cancelled) {
                    mediaStream.getTracks().forEach(track => track.stop());
                    return;
                }
                streamRef.current = mediaStream;
                setError(null);

                if (videoRef.current) {
                    videoRef.current.srcObject = mediaStream;
                    videoRef.current.onloadedmetadata = () => {
                        if (!cancelled) {
                            setIsReady(true);
                        }
                    };
                }
            })
            .catch((err) => {
                if (cancelled) return;
                console.error('Camera access error:', err);
                if (err.name === 'NotAllowedError') {
                    setError('Camera access denied. Please allow camera permissions.');
                } else if (err.name === 'NotFoundError') {
                    setError('No camera found on this device.');
                } else {
                    setError('Failed to access camera. Please try again.');
                }
            });

        return () => {
            cancelled = true;
            stopTracks();
        };
    }, [isOpen, retryCount, stopTracks]);

    const handleClose = useCallback(() => {
        stopTracks();
        setIsReady(false);
        setError(null);
        onClose();
    }, [stopTracks, onClose]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                handleClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, handleClose]);

    const handleRetry = () => {
        setError(null);
        setIsReady(false);
        setRetryCount((c) => c + 1);
    };

    const handleCapture = () => {
        if (!videoRef.current || !canvasRef.current) return;

        const video = videoRef.current;
        const canvas = canvasRef.current;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);

        canvas.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `webcam-capture-${Date.now()}.jpg`, {
                    type: 'image/jpeg'
                });
                onCapture(file);
                handleClose();
            }
        }, 'image/jpeg', 0.9);
    };

    if (!isOpen) return null;

    return (
        <div className="webcam-overlay" onClick={handleClose}>
            <div
                className="webcam-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="webcam-dialog-title"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="webcam-header">
                    <h3 id="webcam-dialog-title">Take Photo</h3>
                    <button type="button" className="webcam-close" onClick={handleClose} aria-label="Close camera">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>

                <div className="webcam-content">
                    {error ? (
                        <div className="webcam-error" role="alert">
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                            <p>{error}</p>
                            <button type="button" className="webcam-retry" onClick={handleRetry}>
                                Try Again
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="webcam-video-container">
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className="webcam-video"
                                />
                                {!isReady && (
                                    <div className="webcam-loading" aria-live="polite">
                                        <div className="loading-spinner"></div>
                                        <p>Starting camera...</p>
                                    </div>
                                )}
                                <div className="webcam-frame"></div>
                            </div>
                            <canvas ref={canvasRef} style={{ display: 'none' }} />
                        </>
                    )}
                </div>

                <div className="webcam-actions">
                    <button type="button" className="webcam-cancel" onClick={handleClose}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="webcam-capture"
                        onClick={handleCapture}
                        disabled={!isReady || Boolean(error)}
                    >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <circle cx="12" cy="12" r="10" />
                            <circle cx="12" cy="12" r="4" />
                        </svg>
                        Capture
                    </button>
                </div>
            </div>
        </div>
    );
}

export default WebcamCapture;
