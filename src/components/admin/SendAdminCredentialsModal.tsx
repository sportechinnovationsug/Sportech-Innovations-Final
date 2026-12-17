import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Mail,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import { AdminAccount, InnovationsServiceItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError, safeFormatDate, safeFormatDateTime } from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface SendAdminCredentialsModalProps {
  isOpen: boolean;
  admin: AdminAccount | null;
  innovationsServices?: InnovationsServiceItem[];
  onClose: () => void;
  onSentUpdate?: (updated: AdminAccount) => void;
}

export const SendAdminCredentialsModal: React.FC<SendAdminCredentialsModalProps> = ({
  isOpen,
  admin,
  innovationsServices = [],
  onClose,
  onSentUpdate,
}) => {
  const {
    sendAdminCredentialsEmail,
    markAdminCredentialsSent,
    getAppDisplayName,
    getPlatformDisplayName,
  } = useAuth();

  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingFirebase, setSendingFirebase] = useState(false);
  const [markingManual, setMarkingManual] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Admin Credential Delivery Issue',
        where: 'Send Admin Credentials Modal',
        message: msg,
        source: 'SendAdminCredentialsModal',
      });
    }
  };

  useEffect(() => {
    if (isOpen && admin) {
      setRecipientEmail(admin.email || '');
      setErrorState(null);
      setSuccess(null);
      setCopied(false);
    }
  }, [isOpen, admin]);

  const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://sportech.education';

  const platformScopeLabel = useMemo(() => {
    if (!admin) return 'Sportech Education';
    const plats = admin.assignedPlatforms && admin.assignedPlatforms.length > 0
      ? admin.assignedPlatforms
      : ['sportech-education'];
    if (plats.includes('all')) return 'All Sportech Platforms';
    return plats
      .map((pid) => {
        const custom = innovationsServices.find((s) => s.id === pid);
        return custom ? custom.title : getPlatformDisplayName(pid);
      })
      .join(', ');
  }, [admin, innovationsServices, getPlatformDisplayName]);

  const includesEducation = Boolean(
    !admin?.assignedPlatforms ||
      admin.assignedPlatforms.length === 0 ||
      admin.assignedPlatforms.includes('all') ||
      admin.assignedPlatforms.includes('sportech-education')
  );

  const academyScopeLabel = useMemo(() => {
    if (!admin) return 'All Academies';
    if (!includesEducation) return 'N/A (Non-Education Platform)';
    if (!admin.assignedServices || admin.assignedServices.includes('all')) {
      return 'All 4 Sportech Academies';
    }
    return admin.assignedServices.map((s) => getAppDisplayName(s)).join(', ');
  }, [admin, includesEducation, getAppDisplayName]);

  const emailSubject = admin
    ? `Your Sportech Administrator Onboarding Instructions (${platformScopeLabel})`
    : 'Your Sportech Administrator Onboarding Instructions';

  const credentialsMessage = useMemo(() => {
    if (!admin) return '';
    const target = (recipientEmail || admin.email || '').trim();
    const academyLine = includesEducation ? `• Assigned Academies: ${academyScopeLabel}\n` : '';
    return (
      `Hello ${admin.displayName},\n\n` +
      `Your Administrator account on Sportech has been provisioned by the Overall Super Admin.\n\n` +
      `Administrator Account Summary:\n` +
      `• Portal URL: ${portalUrl}\n` +
      `• Sign-In Role: Admin\n` +
      `• Assigned Platform(s): ${platformScopeLabel}\n` +
      academyLine +
      `• Sign-In Email: ${target}\n` +
      `• Password Setup: Use the official Firebase Password Setup email link sent to ${target} (no plaintext passwords are ever transmitted over email).\n` +
      `• Title / Responsibility: ${admin.title}\n\n` +
      `How to Sign In & Secure Your Account:\n` +
      `1. Open your official Firebase Password Setup email and create a strong password (12+ chars with uppercase, lowercase, number, and symbol).\n` +
      `2. Open ${portalUrl}, scroll to the footer, and click "© ${new Date().getFullYear()} Sportech Innovations".\n` +
      `3. Select your Target Admin Platform (${platformScopeLabel}) and sign in with ${target}.\n` +
      `4. Open Account Settings -> Security & 2FA to enroll an Authenticator App (TOTP) for elevated protection.\n\n` +
      `Best regards,\nSportech Overall Super Admin`
    );
  }, [admin, recipientEmail, portalUrl, platformScopeLabel, includesEducation, academyScopeLabel]);

  if (!isOpen || !admin) return null;

  const cleanEmail = recipientEmail.trim().toLowerCase();
  const isValidEmail = cleanEmail.includes('@') && cleanEmail.includes('.');

  const mailtoHref = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(credentialsMessage)}`;

  const gmailComposeHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    cleanEmail
  )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(credentialsMessage)}`;

  const handleSendFirebaseEmail = async () => {
    setErrorState(null);
    setSuccess(null);
    setSendingFirebase(true);
    try {
      const res = await sendAdminCredentialsEmail(admin, cleanEmail);
      if (res.success) {
        setSuccess(res.message);
        if (res.updatedAdmin) {
          onSentUpdate?.(res.updatedAdmin);
        }
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Failed to send official Admin access email.'));
    } finally {
      setSendingFirebase(false);
    }
  };

  const handleRecordChannel = async (
    channel: 'email_client' | 'gmail_web' | 'manual_share',
    messageText: string
  ) => {
    setErrorState(null);
    setMarkingManual(true);
    try {
      const updated = await markAdminCredentialsSent(admin, cleanEmail || admin.email, channel);
      onSentUpdate?.(updated);
      setSuccess(messageText);
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Could not update Admin credential delivery log.'));
    } finally {
      setMarkingManual(false);
    }
  };

  const handleCopyAndRecord = async () => {
    try {
      await navigator.clipboard.writeText(credentialsMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      await handleRecordChannel(
        'manual_share',
        'Admin onboarding guide (without plaintext passwords) copied to clipboard and logged.'
      );
    } catch {
      setError('Could not access clipboard. Please copy the onboarding details manually.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-admin-creds-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in overflow-y-auto"
    >
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 text-slate-900">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-linear-to-r from-slate-900 via-slate-800 to-blue-950 text-white border-b border-slate-800 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-200 border border-blue-400/30">
                  Super Admin Credential Dispatch
                </span>
                {admin.credentialsSentAt && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                    Last Sent {safeFormatDate(admin.credentialsSentAt)}
                  </span>
                )}
              </div>
              <h3
                id="send-admin-creds-title"
                className="text-lg font-bold text-white font-['Space_Grotesk'] mt-1"
              >
                Send Admin Credentials to {admin.displayName}
              </h3>
              <p className="text-xs text-slate-300">
                Deliver issued Administrator sign-in access securely to this appointed Admin.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {error && (
            <PopupMessageNotice
              variant="error"
              title="Delivery Notice"
              message={error}
              onDismiss={() => setErrorState(null)}
            />
          )}

          {success && (
            <PopupMessageNotice
              variant="success"
              title="Credentials Dispatched"
              message={success}
              onDismiss={() => setSuccess(null)}
            />
          )}

          {/* Recipient Email */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Administrator Email Address *
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="admin.name@sportech.education"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          {/* Credentials Box */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 gap-2">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>Admin Account Summary</span>
              </span>
              <span className="text-[10px] font-bold text-slate-700 truncate">{platformScopeLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Assigned Platform(s):</span>
              <span className="font-bold text-slate-900 truncate">{platformScopeLabel}</span>
            </div>
            {includesEducation && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Assigned Academies:</span>
                <span className="font-semibold text-slate-700 truncate">{academyScopeLabel}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Sign-In Email:</span>
              <span className="font-mono font-bold text-blue-700 truncate">{admin.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Password Setup:</span>
              <span className="text-[11px] font-semibold text-emerald-700">
                Single-use Firebase Email Link
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">2FA Status:</span>
              <span className={`text-[11px] font-bold ${admin.mfaEnrolled ? 'text-emerald-700' : 'text-amber-700'}`}>
                {admin.mfaEnrolled ? 'Authenticator Enrolled' : 'Recommended After Sign-In'}
              </span>
            </div>
          </div>

          {/* Option 1: Firebase Login / Setup Email */}
          <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <Send className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">
                  1. Send Official Firebase Password Setup Link
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Dispatches an expiring single-use Firebase password setup email directly to <strong>{cleanEmail || admin.email}</strong>. Plaintext passwords are never stored or emailed.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={sendingFirebase || !isValidEmail}
              onClick={handleSendFirebaseEmail}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {sendingFirebase ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Sending Email...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Send Official Firebase Email Now</span>
                </>
              )}
            </button>
          </div>

          {/* Option 2: Share Onboarding Instructions (No Passwords Included) */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div>
              <h4 className="font-bold text-slate-900 text-xs">
                2. Send Onboarding Instructions (No Passwords Shared)
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Opens your email app or Gmail pre-filled with their portal URL, Admin email, and assigned platform scope (without transmitting any passwords).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={isValidEmail ? mailtoHref : undefined}
                onClick={(e) => {
                  if (!isValidEmail) {
                    e.preventDefault();
                    setError('Please enter a valid email address first.');
                    return;
                  }
                  void handleRecordChannel(
                    'email_client',
                    `Email compose opened for ${cleanEmail} and marked as sent.`
                  );
                }}
                className={`py-2 px-3 rounded-xl border font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors text-center ${
                  isValidEmail
                    ? 'bg-slate-900 hover:bg-slate-800 text-white border-slate-900 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Send via Email App</span>
              </a>

              <a
                href={isValidEmail ? gmailComposeHref : undefined}
                target={isValidEmail ? '_blank' : undefined}
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!isValidEmail) {
                    e.preventDefault();
                    setError('Please enter a valid email address first.');
                    return;
                  }
                  void handleRecordChannel(
                    'gmail_web',
                    `Gmail compose opened for ${cleanEmail} and marked as sent.`
                  );
                }}
                className={`py-2 px-3 rounded-xl border font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors text-center ${
                  isValidEmail
                    ? 'bg-white hover:bg-blue-50 text-blue-700 border-blue-300 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Send via Gmail</span>
              </a>

              <button
                type="button"
                disabled={markingManual}
                onClick={handleCopyAndRecord}
                className={`py-2 px-3 rounded-xl border font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  copied
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied & Logged!' : 'Copy & Mark Sent'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs gap-3">
          <span className="text-[11px] text-slate-500">
            {admin.credentialsSentAt
              ? `Delivered to ${admin.credentialsSentTo || admin.email} (${safeFormatDateTime(admin.credentialsSentAt)})`
              : 'Delivery status will be tracked automatically.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
