import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Mail,
  Copy,
  Check,
  ExternalLink,
  Shield,
  RefreshCw,
  User,
} from 'lucide-react';
import { EducatorAccount } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError, safeFormatDate, safeFormatDateTime } from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface SendEducatorCredentialsModalProps {
  isOpen: boolean;
  educator: EducatorAccount | null;
  onClose: () => void;
  onSentUpdate?: (updated: EducatorAccount) => void;
}

export const SendEducatorCredentialsModal: React.FC<SendEducatorCredentialsModalProps> = ({
  isOpen,
  educator,
  onClose,
  onSentUpdate,
}) => {
  const { sendEducatorCredentialsEmail, markEducatorCredentialsSent, getAppDisplayName } = useAuth();

  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendingFirebase, setSendingFirebase] = useState(false);
  const [markingManual, setMarkingManual] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Credential Delivery Issue',
        where: 'Educator Credentials Modal',
        message: msg,
        source: 'SendEducatorCredentialsModal',
      });
    }
  };
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && educator) {
      setRecipientEmail(educator.email || '');
      setError(null);
      setSuccess(null);
      setCopied(false);
    }
  }, [isOpen, educator]);

  const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://sportech.education';

  const academyScopeLabel = useMemo(() => {
    if (!educator) return 'All Academies';
    if (!educator.assignedServices || educator.assignedServices.includes('all')) {
      return 'All 4 Sportech Academies';
    }
    return educator.assignedServices.map((s) => getAppDisplayName(s)).join(', ');
  }, [educator, getAppDisplayName]);

  const emailSubject = educator
    ? `Your Sportech Education Educator Onboarding Instructions (${educator.displayName})`
    : 'Your Sportech Education Educator Onboarding Instructions';

  const credentialsMessage = useMemo(() => {
    if (!educator) return '';
    const target = (recipientEmail || educator.email || '').trim();
    return (
      `Hello ${educator.displayName},\n\n` +
      `Your Educator account on Sportech Education has been provisioned.\n\n` +
      `Account Details:\n` +
      `• Portal URL: ${portalUrl}\n` +
      `• Sign-In Role: Educator\n` +
      `• Username: ${educator.username}\n` +
      `• Email: ${target}\n` +
      `• Password Setup: Use the official Firebase Password Setup email link sent to ${target} (no plaintext passwords are ever transmitted over email).\n` +
      `• Assigned Academies: ${academyScopeLabel}\n\n` +
      `How to Sign In & Secure Your Account:\n` +
      `1. Click the Firebase Password Setup link in your inbox and set a strong password (12+ chars with uppercase, lowercase, number, and symbol).\n` +
      `2. Open ${portalUrl} and select "Educator" as your account role.\n` +
      `3. Enter your username (${educator.username}) or email (${target}) and your password.\n` +
      `4. Open Account Settings -> Security & 2FA to enable Authenticator App protection.\n\n` +
      `Best regards,\nSportech Education Administration`
    );
  }, [educator, recipientEmail, portalUrl, academyScopeLabel]);

  if (!isOpen || !educator) return null;

  const cleanEmail = recipientEmail.trim().toLowerCase();
  const isInternalPlaceholder = cleanEmail.endsWith('@sportech.internal');
  const isValidEmail = cleanEmail.includes('@') && cleanEmail.includes('.') && !isInternalPlaceholder;

  const mailtoHref = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(credentialsMessage)}`;

  const gmailComposeHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    cleanEmail
  )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(credentialsMessage)}`;

  const handleSendFirebaseEmail = async () => {
    setError(null);
    setSuccess(null);
    setSendingFirebase(true);
    try {
      const res = await sendEducatorCredentialsEmail(educator, cleanEmail);
      if (res.success) {
        setSuccess(res.message);
        if (res.updatedEducator) {
          onSentUpdate?.(res.updatedEducator);
        }
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Failed to send login email.'));
    } finally {
      setSendingFirebase(false);
    }
  };

  const handleRecordChannel = async (channel: 'email_client' | 'gmail_web' | 'manual_share', messageText: string) => {
    setError(null);
    setMarkingManual(true);
    try {
      const updated = await markEducatorCredentialsSent(educator, cleanEmail || educator.email, channel);
      onSentUpdate?.(updated);
      setSuccess(messageText);
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Could not update credential delivery log.'));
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
        'Educator onboarding summary (without plaintext passwords) copied to clipboard and logged.'
      );
    } catch {
      setError('Could not access clipboard. Please copy the onboarding details manually.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-educator-creds-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in overflow-y-auto"
    >
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 text-slate-900">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-linear-to-r from-blue-50 via-white to-indigo-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-200">
                  Educator Onboarding
                </span>
                {educator.credentialsSentAt && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Last Sent {safeFormatDate(educator.credentialsSentAt)}
                  </span>
                )}
              </div>
              <h3
                id="send-educator-creds-title"
                className="text-lg font-bold text-slate-900 font-['Space_Grotesk'] mt-1"
              >
                Send Login Credentials to {educator.displayName}
              </h3>
              <p className="text-xs text-slate-500">
                Deliver login access directly to the educator&apos;s inbox or compose a full credentials email.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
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
              onDismiss={() => setError(null)}
            />
          )}

          {success && (
            <PopupMessageNotice
              variant="success"
              title="Credentials Ready"
              message={success}
              onDismiss={() => setSuccess(null)}
            />
          )}

          {/* Recipient Email */}
          <div className="space-y-1.5">
            <label className="block font-bold text-slate-700">
              Recipient Email Address *
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="educator.name@gmail.com"
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            {isInternalPlaceholder && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                This account currently uses an internal placeholder (<code>@sportech.internal</code>). Enter the educator&apos;s real email address above so emails reach their inbox.
              </p>
            )}
          </div>

          {/* Credentials Box */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-indigo-600" />
                <span>Account Summary</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-500">{academyScopeLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Username:</span>
              <span className="font-mono font-bold text-blue-700">{educator.username}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Password Setup:</span>
              <span className="text-[11px] font-semibold text-emerald-700">
                Single-use Firebase Email Link
              </span>
            </div>
          </div>

          {/* Primary In-App Firebase Dispatch */}
          <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">
                  1. Send Official Password Setup Email from App
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Dispatches an expiring single-use Firebase password setup link directly to <strong>{cleanEmail || 'the recipient'}</strong>. Plaintext passwords are never stored or emailed.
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
                  <span>Send Login Access Email Now</span>
                </>
              )}
            </button>
          </div>

          {/* Send Onboarding Summary (No Passwords Included) */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div>
              <h4 className="font-bold text-slate-900 text-xs">
                2. Send Onboarding Summary (No Passwords Shared)
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Opens your email client or Gmail pre-filled with their username, portal URL, and setup instructions (without transmitting passwords).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={isValidEmail ? mailtoHref : undefined}
                onClick={(e) => {
                  if (!isValidEmail) {
                    e.preventDefault();
                    setError('Please enter a valid non-internal email address first.');
                    return;
                  }
                  handleRecordChannel('email_client', `Email compose opened for ${cleanEmail} and marked as sent.`);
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
                    setError('Please enter a valid non-internal email address first.');
                    return;
                  }
                  handleRecordChannel('gmail_web', `Gmail compose opened for ${cleanEmail} and marked as sent.`);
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
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500">
            {educator.credentialsSentAt
              ? `Delivered to ${educator.credentialsSentTo || educator.email} (${safeFormatDateTime(educator.credentialsSentAt)})`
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
