import { MyChildrenPanel } from './common/MyChildrenPanel';
import React, { useState, useEffect, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  X,
  User,
  Mail,
  Sparkles,
  Save,
  GraduationCap,
  Trophy,
  Code2,
  Phone,
  Scale,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Lock,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  AlertTriangle,
  Smartphone,
  Clock,
} from 'lucide-react';
import { LeaveQuestions } from './surveys/LeaveQuestions';
import type { SurveyAnswers } from '../utils/surveys';
import { useAuth, MfaFactorSummary } from '../context/AuthContext';
import { ServiceId } from '../types';
import { getReadableErrorMessage } from '../firebase/errors';
import { PopupMessageNotice } from './PopupMessageNotice';
import { notifyPopupError, safeFormatDateTime } from '../utils/safeHelpers';
import { PASSWORD_MIN_LENGTH, validateStrongPassword } from '../utils/authSecurity';

interface AccountSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    user,
    profile,
    updateUserProfile,
    registerForApp,
    emailVerified,
    resendVerificationEmail,
    checkEmailVerification,
    isAdmin,
    isSuperAdmin,
    isEducator,
    getEnrolledMfaFactors,
    startTotpEnrollment,
    completeTotpEnrollment,
    unenrollMfaFactor,
    reauthenticateUser,
    changePassword,
    deleteOwnAccount,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [targetService, setTargetService] = useState<ServiceId | ''>((profile?.targetService as ServiceId) || '');

  const [saving, setSaving] = useState(false);
  const [verifyingAction, setVerifyingAction] = useState(false);

  // MFA State
  const [enrolledFactors, setEnrolledFactors] = useState<MfaFactorSummary[]>([]);
  const [totpSetup, setTotpSetup] = useState<{ secretKey: string; qrCodeUrl: string } | null>(null);
  const [mfaDeviceLabel, setMfaDeviceLabel] = useState('Authenticator App');
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [mfaReauthPassword, setMfaReauthPassword] = useState('');
  const [pendingUnenrollUid, setPendingUnenrollUid] = useState<string | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Account Deletion State
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [leaveAnswers, setLeaveAnswers] = useState<SurveyAnswers>({});
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Account Settings Issue',
        where: 'Account Settings Dialog',
        message: msg,
        source: 'AccountSettingsModal',
      });
    }
  };
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || user?.displayName || '');
      setUsername(profile.username || '');
      setPhoneNumber(profile.phoneNumber || '');
      setBio(profile.bio || '');
      if (profile.targetService && profile.targetService !== 'all') {
        setTargetService(profile.targetService as ServiceId);
      }
    }
    if (isOpen) {
      setActiveTab('profile');
      setEnrolledFactors(getEnrolledMfaFactors());
      setTotpSetup(null);
      setTotpCode('');
      setPendingUnenrollUid(null);
      setMfaReauthPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowDeleteConfirm(false);
      setDeletePassword('');
      setDeleteConfirmText('');
      setLeaveAnswers({});
    }
    setErrorState(null);
    setSuccess(null);
  }, [profile, user, isOpen, getEnrolledMfaFactors]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen && Boolean(user), onClose: onClose });
  if (!isOpen || !user) return null;

  const hasPasswordProvider = Boolean(user.providerData?.some((p) => p.providerId === 'password'));
  const isPrivilegedAccount = isSuperAdmin || isAdmin || isEducator;
  const newPasswordEval = validateStrongPassword(newPassword, [user.email || '', displayName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Please provide your full name or display name.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        username: username.trim().toLowerCase(),
        phoneNumber: phoneNumber.trim() || undefined,
        bio: bio.trim() || undefined,
        ...(targetService ? { targetService } : {}),
      });

      if (targetService && !isAdmin && !isEducator) {
        await registerForApp(targetService);
      }

      setSuccess('Account profile & preferences updated successfully!');
      setTimeout(() => {
        setSuccess(null);
      }, 3500);
    } catch (err) {
      console.info('Account settings update handled:', err instanceof Error ? err.message : 'update-error');
      setError(getReadableErrorMessage(err, 'Failed to update account settings. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setError(null);
    setSuccess(null);
    setMfaBusy(true);
    try {
      const setup = await startTotpEnrollment();
      setTotpSetup(setup);
      setTotpCode('');
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        setError('Please enter your current password or sign in again before configuring 2FA.');
      } else {
        setError(getReadableErrorMessage(err, 'Unable to initialize 2FA setup right now.'));
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const cleaned = totpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter the 6-digit verification code shown in your authenticator app.');
      return;
    }
    setMfaBusy(true);
    try {
      await completeTotpEnrollment(cleaned, mfaDeviceLabel.trim() || 'Authenticator App');
      setEnrolledFactors(getEnrolledMfaFactors());
      setTotpSetup(null);
      setTotpCode('');
      setSuccess('Two-factor authentication (TOTP) is now active on your account.');
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Invalid authenticator code. Please try again.'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleUnenrollMfa = async (factorUid: string, withReauth = false) => {
    setError(null);
    setSuccess(null);
    setMfaBusy(true);
    try {
      if (withReauth) {
        await reauthenticateUser(hasPasswordProvider ? mfaReauthPassword : undefined);
      }
      await unenrollMfaFactor(factorUid);
      setEnrolledFactors(getEnrolledMfaFactors());
      setPendingUnenrollUid(null);
      setMfaReauthPassword('');
      setSuccess('Two-factor authentication factor removed.');
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        setPendingUnenrollUid(factorUid);
        setError('Confirm your identity below to disable two-factor authentication.');
      } else {
        setError(getReadableErrorMessage(err, 'Unable to remove 2FA factor right now.'));
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }
    if (!newPasswordEval.valid) {
      setError(
        newPasswordEval.errors[0] ||
          `New password must be at least ${PASSWORD_MIN_LENGTH} characters with uppercase, lowercase, number, and symbol.`
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccess('Password updated securely. Other active sessions will be required to re-authenticate.');
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Failed to change password. Please verify your current password.'));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    setError(null);
    setSuccess(null);
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE in the confirmation box to permanently delete your account.');
      return;
    }
    if (hasPasswordProvider && !deletePassword) {
      setError('Please enter your current password to confirm account deletion.');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteOwnAccount(hasPasswordProvider ? deletePassword : undefined, Object.keys(leaveAnswers).length ? leaveAnswers : undefined);
      onClose();
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Unable to delete account right now. Please sign in again and retry.'));
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Account settings" className="relative w-full max-w-lg max-h-[calc(100dvh-1.25rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-8 text-slate-900 space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
              {activeTab === 'security' ? <ShieldCheck className="w-5 h-5" /> : <User className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900 leading-tight">
                Account Settings
              </h3>
              <p className="text-xs text-slate-500">
                {activeTab === 'security'
                  ? 'Manage password strength, 2FA authenticator & session protection'
                  : 'Manage your profile details and academy preferences'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setActiveTab('profile');
              setErrorState(null);
            }}
            className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-white text-slate-900 shadow-2xs font-bold border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('security');
              setEnrolledFactors(getEnrolledMfaFactors());
              setErrorState(null);
            }}
            className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'security'
                ? 'bg-slate-900 text-white shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Security &amp; 2FA</span>
            {enrolledFactors.length > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                ON
              </span>
            )}
          </button>
        </div>

        {/* Feedback Alerts */}
        {error && (
          <PopupMessageNotice
            variant="error"
            title="Security Notice"
            message={error}
            onDismiss={() => setErrorState(null)}
          />
        )}

        {success && (
          <PopupMessageNotice
            variant="success"
            title="Settings Saved"
            message={success}
            onDismiss={() => setSuccess(null)}
          />
        )}

        {activeTab === 'profile' && <MyChildrenPanel hideWhenEmpty />}
        {activeTab === 'profile' ? (
          <form noValidate onSubmit={handleSave} className="space-y-4 text-xs">
            {/* Google / Account Profile Card with Avatar & Name */}
            <div className="p-4 rounded-2xl bg-linear-to-r from-blue-50/80 via-indigo-50/60 to-slate-50 border border-blue-100 flex items-center gap-3.5">
              {profile?.photoURL || user.photoURL ? (
                <img
                  src={profile?.photoURL || user.photoURL!}
                  alt={displayName || 'Account Photo'}
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-md shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-linear-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center text-lg font-bold border-2 border-white shadow-md shrink-0">
                  {displayName?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || 'U'}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm text-slate-900 min-w-0 wrap-break-word">
                    {displayName || user.displayName || 'Sportech Member'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                      isAdmin ? 'bg-slate-900 text-white' : isEducator ? 'bg-indigo-100 text-indigo-900' : 'bg-blue-100 text-blue-900'
                    }`}
                  >
                    {isAdmin ? 'Admin' : isEducator ? 'Educator' : 'Learner'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 min-w-0 wrap-anywhere mt-0.5">{user.email}</p>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-blue-600 font-semibold">
                  <Sparkles className="w-3 h-3 text-blue-500 shrink-0" />
                  <span>Account Profile Synced</span>
                </div>
              </div>
            </div>

            {/* Email & Role (Read-only System Credentials) */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Authentication Account
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    isAdmin
                      ? 'bg-slate-900 text-white'
                      : isEducator
                      ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                      : 'bg-blue-100 text-blue-900 border border-blue-200'
                  }`}
                >
                  {isAdmin ? 'Administrator' : isEducator ? 'Course Educator' : 'Student Learner'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-700 font-mono text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="min-w-0 wrap-anywhere">{user.email}</span>
                </div>
                {emailVerified ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-sans font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                    Verified
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-sans font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                    Unverified
                  </span>
                )}
              </div>
              {!emailVerified && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={verifyingAction}
                    onClick={async () => {
                      setVerifyingAction(true);
                      setErrorState(null);
                      try {
                        const already = await resendVerificationEmail();
                        setSuccess(already ? 'Your email is now verified!' : `Verification email sent to ${user.email}.`);
                      } catch (err: any) {
                        setError(getReadableErrorMessage(err, 'Could not send verification email right now.'));
                      } finally {
                        setVerifyingAction(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3 h-3" />
                    <span>Send Verification Email</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifyingAction}
                    onClick={async () => {
                      setVerifyingAction(true);
                      setErrorState(null);
                      try {
                        const ok = await checkEmailVerification();
                        if (ok) {
                          setSuccess('Email verified successfully!');
                        } else {
                          setError('Email is still unverified. Click the link in your inbox first.');
                        }
                      } catch (err: any) {
                        setError(getReadableErrorMessage(err, 'Unable to check verification status right now.'));
                      } finally {
                        setVerifyingAction(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${verifyingAction ? 'animate-spin' : ''}`} />
                    <span>Refresh Status</span>
                  </button>
                </div>
              )}
            </div>

            {/* Full Name */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Full Name / Display Name *</label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>
            </div>

            {/* Username */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Username Handle</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone Number (Optional)</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="Phone number"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* Preferred Primary Track */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary Learning Application Track</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setTargetService('code-academy')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    targetService === 'code-academy'
                      ? 'bg-blue-50 border-blue-600 text-blue-900 shadow-xs ring-1 ring-blue-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Code2 className="w-4 h-4 text-blue-600 mb-1" />
                  <div className="font-bold text-xs">Code Academy</div>
                  <div className="text-[10px] text-slate-500">Software &amp; Tech</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetService('athlete-education')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    targetService === 'athlete-education'
                      ? 'bg-indigo-50 border-indigo-600 text-indigo-900 shadow-xs ring-1 ring-indigo-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 text-indigo-600 mb-1" />
                  <div className="font-bold text-xs">Athlete Edu</div>
                  <div className="text-[10px] text-slate-500">Finance &amp; Career</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetService('coach-education')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    targetService === 'coach-education'
                      ? 'bg-teal-50 border-teal-600 text-teal-900 shadow-xs ring-1 ring-teal-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Trophy className="w-4 h-4 text-teal-600 mb-1" />
                  <div className="font-bold text-xs">Coach Edu</div>
                  <div className="text-[10px] text-slate-500">Coaching &amp; Tactics</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetService('referees-academy')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    targetService === 'referees-academy'
                      ? 'bg-amber-50 border-amber-600 text-amber-900 shadow-xs ring-1 ring-amber-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Scale className="w-4 h-4 text-amber-600 mb-1" />
                  <div className="font-bold text-xs">Referees Edu</div>
                  <div className="text-[10px] text-slate-500">Laws &amp; VAR Rules</div>
                </button>
              </div>
            </div>

            {/* Bio / Educational Goals */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Bio &amp; Educational Goals</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us about your learning objectives, sport discipline, or current tech focus..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving Profile...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 text-xs">
            {/* 1. Two-Factor Authentication (TOTP MFA) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      Two-Factor Authentication (2FA)
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      Protect your account with time-based one-time verification codes from an authenticator app.
                      {isPrivilegedAccount && ' Strongly recommended for Administrators & Educators.'}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                    enrolledFactors.length > 0
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : isPrivilegedAccount
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {enrolledFactors.length > 0 ? 'Enabled' : isPrivilegedAccount ? 'Recommended' : 'Off'}
                </span>
              </div>

              {enrolledFactors.length > 0 && (
                <div className="space-y-2">
                  {enrolledFactors.map((factor) => (
                    <div
                      key={factor.uid}
                      className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 min-w-0 wrap-break-word">
                          {factor.displayName || 'Authenticator App'}
                        </div>
                        {factor.enrollmentTime && (
                          <div className="text-[10px] text-slate-500">
                            Enrolled {safeFormatDateTime(factor.enrollmentTime)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={mfaBusy}
                        onClick={() => void handleUnenrollMfa(factor.uid, false)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {pendingUnenrollUid && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <p className="text-[11px] font-semibold text-amber-950">
                    Re-authenticate to disable 2FA
                  </p>
                  {hasPasswordProvider && (
                    <input
                      type="password"
                      value={mfaReauthPassword}
                      onChange={(e) => setMfaReauthPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={mfaBusy || (hasPasswordProvider && !mfaReauthPassword)}
                      onClick={() => void handleUnenrollMfa(pendingUnenrollUid, true)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      Confirm &amp; Remove 2FA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingUnenrollUid(null);
                        setMfaReauthPassword('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {totpSetup ? (
                <form noValidate onSubmit={handleVerifyMfaSetup} className="p-3.5 rounded-xl bg-white border border-blue-200 space-y-3">
                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <img
                      src={totpSetup.qrCodeUrl}
                      alt="Authenticator QR Code"
                      className="w-32 h-32 rounded-xl border border-slate-200 bg-white p-1 shrink-0"
                    />
                    <div className="space-y-2 min-w-0 flex-1">
                      <p className="font-bold text-slate-900">1. Scan QR Code</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Scan with Google Authenticator, Authy, or 1Password. Or copy the manual secret key:
                      </p>
                      <div className="flex items-center gap-1.5">
                        <code className="px-2 py-1 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] break-all flex-1">
                          {totpSetup.secretKey}
                        </code>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(totpSetup.secretKey);
                              setCopiedSecret(true);
                              setTimeout(() => setCopiedSecret(false), 2000);
                            } catch {}
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                          title="Copy manual secret key"
                        >
                          {copiedSecret ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Device Label
                      </label>
                      <input
                        type="text"
                        value={mfaDeviceLabel}
                        onChange={(e) => setMfaDeviceLabel(e.target.value)}
                        placeholder="Authenticator App"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        6-Digit Code *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono tracking-widest"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTotpSetup(null);
                        setTotpCode('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={mfaBusy || totpCode.length !== 6}
                      className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {mfaBusy ? 'Verifying...' : 'Verify & Activate 2FA'}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleStartMfaSetup()}
                  className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{enrolledFactors.length > 0 ? 'Add Another Authenticator Device' : 'Enable 2FA Authenticator'}</span>
                </button>
              )}
            </div>

            {/* 2. Password Update Card */}
            {hasPasswordProvider && (
              <form noValidate onSubmit={handleChangePasswordSubmit} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    <span>Change Account Password</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPasswords ? 'Hide' : 'Show'}</span>
                  </button>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Current Password *</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      New Password * <span className="text-slate-400 font-normal">(min {PASSWORD_MIN_LENGTH})</span>
                    </label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="12+ strong chars"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Confirm New Password *</label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                {newPassword.length > 0 && (
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-slate-600">Password Strength</span>
                      <span
                        className={`font-bold uppercase ${
                          newPasswordEval.strength === 'strong'
                            ? 'text-emerald-700'
                            : newPasswordEval.strength === 'good'
                            ? 'text-blue-700'
                            : newPasswordEval.strength === 'fair'
                            ? 'text-amber-700'
                            : 'text-red-600'
                        }`}
                      >
                        {newPasswordEval.strength}
                      </span>
                    </div>
                    {!newPasswordEval.valid && newPasswordEval.errors[0] && (
                      <p className="text-[10px] text-slate-600">{newPasswordEval.errors[0]}</p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={changingPassword}
                  className="w-full py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {changingPassword ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <span>Update Password Securely</span>
                  )}
                </button>
              </form>
            )}

            {/* 3. Active Session & Inactivity Policy */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-600 leading-relaxed">
                <strong className="text-slate-900">Session Protection Active:</strong>{' '}
                {isPrivilegedAccount
                  ? 'Privileged staff sessions automatically lock after 30 minutes of inactivity, validate token freshness every 15 minutes, and synchronize sign-out across browser tabs.'
                  : 'Learner sessions automatically sign out after 60 minutes of inactivity and validate account status periodically.'}
              </div>
            </div>

            {/* 4. Permanent Account Deletion (Non-Root Users) */}
            {!isSuperAdmin && (
              <div className="p-4 rounded-2xl bg-red-50/40 border border-red-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span className="font-bold text-red-950">Delete Account</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(!showDeleteConfirm)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-[11px] cursor-pointer"
                  >
                    {showDeleteConfirm ? 'Cancel' : 'Request Deletion'}
                  </button>
                </div>

                {showDeleteConfirm && (
                  <div className="space-y-2.5 pt-2 border-t border-red-200">
                    <p className="text-[11px] text-red-900 leading-relaxed">
                      This permanently deletes your login account and profile document. This action cannot be undone.
                    </p>
                    <LeaveQuestions answers={leaveAnswers} onChange={setLeaveAnswers} onHelp={onClose} />
                    {hasPasswordProvider && (
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter current password to confirm"
                        className="w-full px-3 py-2 bg-white border border-red-200 rounded-xl text-xs"
                      />
                    )}
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder='Type DELETE to confirm'
                      className="w-full px-3 py-2 bg-white border border-red-200 rounded-xl text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => void handleDeleteAccount()}
                      className="w-full py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deletingAccount ? 'Deleting Account...' : 'Permanently Delete My Account'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

