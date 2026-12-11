import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../config/api';
import {
    getStorageStats,
    purgeAllLocalHealthData,
    deletePrescription as deleteLocalPrescription
} from '../services/offlineStorage';
import './Dashboard.css';

function Dashboard() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const [profile, setProfile] = useState(null);
    const [stats, setStats] = useState(null);
    const [prescriptions, setPrescriptions] = useState([]);
    const [offlineStats, setOfflineStats] = useState({ prescriptionCount: 0, reminderCount: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState('');
    const [clearingCache, setClearingCache] = useState(false);

    // Edit profile state
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState('');
    const [editEmail, setEditEmail] = useState('');
    const [editProfilePic, setEditProfilePic] = useState(null);
    const [saving, setSaving] = useState(false);

    const refreshOfflineStats = useCallback(async () => {
        try {
            const storage = await getStorageStats();
            setOfflineStats({
                prescriptionCount: storage.prescriptionCount || 0,
                reminderCount: storage.reminderCount || 0
            });
        } catch {
            // IndexedDB unavailable
        }
    }, []);

    const fetchDashboardData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const token = localStorage.getItem('token');
            const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

            const [profileRes, prescriptionsRes] = await Promise.all([
                fetch(`${API_URL}/user/profile`, {
                    headers: authHeaders,
                    credentials: 'include'
                }),
                fetch(`${API_URL}/user/prescriptions`, {
                    headers: authHeaders,
                    credentials: 'include'
                })
            ]);

            if (!profileRes.ok || !prescriptionsRes.ok) {
                throw new Error('Failed to load dashboard data. Please check your connection and try again.');
            }

            const profileData = await profileRes.json();
            const prescriptionsData = await prescriptionsRes.json();

            setProfile(profileData.profile);
            setStats(profileData.stats);
            setPrescriptions(prescriptionsData.prescriptions || []);
            setEditName(profileData.profile.name);
            setEditEmail(profileData.profile.email);
            await refreshOfflineStats();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [refreshOfflineStats]);

    useEffect(() => {
        if (!user) {
            navigate('/login');
            return;
        }
        fetchDashboardData();
    }, [user, navigate, fetchDashboardData]);

    const handleProfilePicChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) {
                setError('Image size must be less than 2MB');
                return;
            }
            if (!file.type.startsWith('image/')) {
                setError('Please select an image file');
                return;
            }
            const reader = new FileReader();
            reader.onload = () => setEditProfilePic(reader.result);
            reader.onerror = () => setError('Failed to read image file');
            reader.readAsDataURL(file);
        }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(null);

        try {
            const token = localStorage.getItem('token');
            const updateData = { name: editName, email: editEmail };
            if (editProfilePic) updateData.profilePicture = editProfilePic;

            const res = await fetch(`${API_URL}/user/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token && { Authorization: `Bearer ${token}` })
                },
                credentials: 'include',
                body: JSON.stringify(updateData)
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to update profile');

            setProfile(prev => ({
                ...prev,
                name: data.user.name,
                email: data.user.email,
                profilePicture: data.user.profilePicture || prev.profilePicture
            }));
            setIsEditing(false);
            setEditProfilePic(null);
            setNotice('Profile updated.');
        } catch (err) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePrescription = async (id) => {
        if (!confirm('Are you sure you want to delete this prescription from your account and this device?')) return;
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${API_URL}/user/prescriptions/${id}`, {
                method: 'DELETE',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                credentials: 'include'
            });
            if (!res.ok) throw new Error('Failed to delete prescription');
            await deleteLocalPrescription(id).catch(() => {});
            setPrescriptions(prev => prev.filter(p => p.id !== id));
            setStats(prev => prev ? { ...prev, totalPrescriptions: Math.max(0, (prev.totalPrescriptions || 1) - 1) } : prev);
            await refreshOfflineStats();
            setNotice('Prescription deleted from your account and local cache.');
        } catch (err) {
            setError(err.message);
        }
    };

    const handleClearOfflineCache = async () => {
        setClearingCache(true);
        try {
            await purgeAllLocalHealthData();
            await refreshOfflineStats();
            setNotice('Cleared all locally cached prescriptions and session data from this device.');
        } catch {
            setError('Failed to clear local cache.');
        } finally {
            setClearingCache(false);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/');
    };

    const formatDate = (dateString) => {
        if (!dateString) return '—';
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric'
        });
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 17) return 'Good Afternoon';
        return 'Good Evening';
    };

    if (loading) {
        return (
            <div className="dash">
                <div className="dash-loader" role="status" aria-live="polite">
                    <div className="dash-loader-spinner" />
                    <p>Loading your dashboard...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="dash">
            {/* ── Top Bar ── */}
            <header className="dash-topbar">
                <div className="dash-topbar-left">
                    <button
                        type="button"
                        className="dash-logo"
                        onClick={() => navigate('/app')}
                        aria-label="Go to prescription scanner"
                    >
                        <div className="dash-logo-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                            </svg>
                        </div>
                        <span className="dash-logo-text">Prescripto</span>
                    </button>
                </div>
                <div className="dash-topbar-right">
                    <button
                        type="button"
                        className="dash-topbar-btn"
                        onClick={() => navigate('/app')}
                        title="Scan Prescription"
                        aria-label="Scan Prescription"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        className="dash-topbar-btn logout"
                        onClick={handleLogout}
                        title="Logout"
                        aria-label="Logout"
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                            <polyline points="16 17 21 12 16 7" />
                            <line x1="21" y1="12" x2="9" y2="12" />
                        </svg>
                    </button>
                </div>
            </header>

            <main className="dash-main-content">
                {/* ── Error Alert ── */}
                {error && (
                    <div className="dash-alert" role="alert">
                        <span aria-hidden="true">⚠️</span>
                        <p>{error}</p>
                        <button type="button" className="dash-btn ghost sm" onClick={fetchDashboardData}>
                            Retry
                        </button>
                        <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">✕</button>
                    </div>
                )}

                {notice && (
                    <div className="dash-notice" role="status" aria-live="polite">
                        <span aria-hidden="true">✅</span>
                        <p>{notice}</p>
                        <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice">✕</button>
                    </div>
                )}

                {/* ── Priority 1: Welcome Banner + Primary Scan CTA ── */}
                <section className="dash-welcome-banner dash-priority-banner">
                    <div>
                        <h1>{getGreeting()}, {profile?.name?.split(' ')[0] || 'there'}</h1>
                        <p>Scan a prescription, verify extracted medicines, and manage reminders</p>
                    </div>
                    <button type="button" className="dash-btn primary" onClick={() => navigate('/app')}>
                        + Scan Prescription
                    </button>
                </section>

                {/* ── Priority 2: Quick Actions & Recent Prescriptions ── */}
                <div className="dash-main-grid">
                    <div className="dash-left-col">
                        <div className="dash-card">
                            <h2 className="dash-card-title">Quick Actions</h2>
                            <div className="dash-actions-grid">
                                <button type="button" className="dash-action-item" onClick={() => navigate('/app')}>
                                    <div className="dash-action-icon green-bg" aria-hidden="true">
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                            <polyline points="17 8 12 3 7 8" />
                                            <line x1="12" y1="3" x2="12" y2="15" />
                                        </svg>
                                    </div>
                                    <div className="dash-action-text">
                                        <strong>Upload</strong>
                                        <span>Scan &amp; review prescription</span>
                                    </div>
                                    <svg className="dash-action-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                        <polyline points="9 18 15 12 9 6" />
                                    </svg>
                                </button>
                                <button type="button" className="dash-action-item" onClick={() => navigate('/reminders')}>
                                    <div className="dash-action-icon purple-bg" aria-hidden="true">
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <circle cx="12" cy="12" r="10" />
                                            <polyline points="12 6 12 12 16 14" />
                                        </svg>
                                    </div>
                                    <div className="dash-action-text">
                                        <strong>Reminders</strong>
                                        <span>Medicine schedule</span>
                                    </div>
                                    <svg className="dash-action-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                        <polyline points="9 18 15 12 9 6" />
                                    </svg>
                                </button>
                                <button type="button" className="dash-action-item" onClick={() => navigate('/family')}>
                                    <div className="dash-action-icon amber-bg" aria-hidden="true">
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                            <circle cx="9" cy="7" r="4" />
                                            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                                            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                                        </svg>
                                    </div>
                                    <div className="dash-action-text">
                                        <strong>Family</strong>
                                        <span>Manage members</span>
                                    </div>
                                    <svg className="dash-action-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                        <polyline points="9 18 15 12 9 6" />
                                    </svg>
                                </button>
                                <button type="button" className="dash-action-item" onClick={() => navigate('/pharmacy')}>
                                    <div className="dash-action-icon teal-bg" aria-hidden="true">
                                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                                        </svg>
                                    </div>
                                    <div className="dash-action-text">
                                        <strong>Pharmacy</strong>
                                        <span>Find nearby stores</span>
                                    </div>
                                    <svg className="dash-action-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                        <polyline points="9 18 15 12 9 6" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="dash-right-col">
                        <div className="dash-card">
                            <div className="dash-card-header">
                                <h2 className="dash-card-title">Recent Prescriptions</h2>
                                <button type="button" className="dash-btn ghost sm" onClick={() => navigate('/app')}>
                                    + New
                                </button>
                            </div>

                            {prescriptions.length === 0 ? (
                                <div className="dash-empty">
                                    <span className="dash-empty-icon" aria-hidden="true">📋</span>
                                    <p>No prescriptions yet</p>
                                    <button type="button" className="dash-btn primary sm" onClick={() => navigate('/app')}>Upload First</button>
                                </div>
                            ) : (
                                <div className="dash-prescriptions-list">
                                    {prescriptions.slice(0, 5).map((rx) => (
                                        <div key={rx.id} className="dash-rx-item">
                                            <div className="dash-rx-date">
                                                <span className="dash-rx-day">{new Date(rx.createdAt).getDate()}</span>
                                                <span className="dash-rx-month">{new Date(rx.createdAt).toLocaleString('en', { month: 'short' })}</span>
                                            </div>
                                            <div className="dash-rx-info">
                                                <div className="dash-rx-title">
                                                    {rx.diagnosis || 'Prescription'}
                                                </div>
                                                <div className="dash-rx-meta">
                                                    💊 {rx.medicineCount || 0} medicines
                                                    {rx.isAnalyzed && <span className="dash-rx-tag">Analyzed</span>}
                                                </div>
                                            </div>
                                            <div className="dash-rx-actions">
                                                <button
                                                    type="button"
                                                    className="dash-icon-btn"
                                                    onClick={() => navigate(`/app?prescription=${rx.id}`)}
                                                    title="View prescription"
                                                    aria-label="View prescription"
                                                >
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                                                        <polyline points="15 3 21 3 21 9" />
                                                        <line x1="10" y1="14" x2="21" y2="3" />
                                                    </svg>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="dash-icon-btn danger"
                                                    onClick={() => handleDeletePrescription(rx.id)}
                                                    title="Delete prescription"
                                                    aria-label="Delete prescription"
                                                >
                                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                                        <polyline points="3 6 5 6 21 6" />
                                                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {prescriptions.length > 5 && (
                                        <button type="button" className="dash-see-all" onClick={() => navigate('/app')}>
                                            Scan or open another prescription →
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── Priority 3: Profile, Stats & Offline Privacy Controls ── */}
                <div className="dash-welcome-row dash-secondary-row">
                    <div className="dash-card dash-profile-card">
                        {isEditing ? (
                            <form className="dash-profile-form" onSubmit={handleUpdateProfile}>
                                <h2>Edit Profile</h2>
                                <div className="dash-profile-form-avatar">
                                    <div className="dash-avatar lg">
                                        {editProfilePic ? (
                                            <img src={editProfilePic} alt="New profile preview" />
                                        ) : profile?.profilePicture ? (
                                            <img src={profile.profilePicture} alt="Current profile" />
                                        ) : (
                                            <span>{editName?.charAt(0)?.toUpperCase()}</span>
                                        )}
                                    </div>
                                    <label className="dash-upload-btn">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                            <polyline points="17 8 12 3 7 8" />
                                            <line x1="12" y1="3" x2="12" y2="15" />
                                        </svg>
                                        Upload
                                        <input type="file" accept="image/*" onChange={handleProfilePicChange} hidden />
                                    </label>
                                </div>
                                <div className="dash-form-field">
                                    <label htmlFor="dash-edit-name">Name</label>
                                    <input id="dash-edit-name" type="text" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                                </div>
                                <div className="dash-form-field">
                                    <label htmlFor="dash-edit-email">Email</label>
                                    <input id="dash-edit-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} required />
                                </div>
                                <div className="dash-form-actions">
                                    <button type="submit" className="dash-btn primary" disabled={saving}>
                                        {saving ? 'Saving...' : 'Save'}
                                    </button>
                                    <button type="button" className="dash-btn ghost" onClick={() => {
                                        setIsEditing(false);
                                        setEditName(profile?.name || '');
                                        setEditEmail(profile?.email || '');
                                        setEditProfilePic(null);
                                    }}>Cancel</button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className="dash-edit-float"
                                    onClick={() => setIsEditing(true)}
                                    title="Edit Profile"
                                    aria-label="Edit Profile"
                                >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                    </svg>
                                </button>
                                <div className="dash-avatar xl">
                                    {profile?.profilePicture ? (
                                        <img src={profile.profilePicture} alt={profile?.name || 'Profile'} />
                                    ) : (
                                        <span>{profile?.name?.charAt(0).toUpperCase()}</span>
                                    )}
                                </div>
                                <h2 className="dash-profile-name">{profile?.name}</h2>
                                <p className="dash-profile-email">{profile?.email}</p>
                                <div className="dash-profile-badges">
                                    <div className="dash-badge blue">
                                        {stats?.totalPrescriptions || 0} saved
                                    </div>
                                    <div className="dash-badge green">
                                        Active
                                    </div>
                                    <div className="dash-badge amber">
                                        {formatDate(profile?.createdAt)}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    <div className="dash-secondary-right">
                        <div className="dash-gradient-stats">
                            <button type="button" className="dash-gradient-card mint" onClick={() => navigate('/app')}>
                                <div className="dash-gradient-card-value">
                                    {stats?.totalPrescriptions || 0}
                                </div>
                                <div className="dash-gradient-card-label">
                                    Total Prescriptions
                                </div>
                            </button>
                            <button type="button" className="dash-gradient-card sky" onClick={() => navigate('/app')}>
                                <div className="dash-gradient-card-value">
                                    {formatDate(stats?.lastUpload)}
                                </div>
                                <div className="dash-gradient-card-label">
                                    Last Upload
                                </div>
                            </button>
                        </div>

                        <section className="dash-card dash-privacy-card" aria-labelledby="offline-privacy-heading">
                            <div className="dash-privacy-header">
                                <div>
                                    <h2 id="offline-privacy-heading" className="dash-card-title">Offline Data &amp; Privacy</h2>
                                    <p className="dash-privacy-copy">
                                        Offline mode is read-only for recently opened prescriptions ({offlineStats.prescriptionCount} cached on this device). Uploads, AI analysis, and edits require an internet connection and are cleared automatically on sign-out.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className="dash-btn ghost sm"
                                    onClick={handleClearOfflineCache}
                                    disabled={clearingCache}
                                >
                                    {clearingCache ? 'Clearing...' : 'Clear Local Cache'}
                                </button>
                            </div>
                            <div className="dash-privacy-links">
                                <Link to="/privacy">Privacy Policy</Link>
                                <Link to="/terms">Terms of Service</Link>
                            </div>
                        </section>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default Dashboard;
