import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { X, Send, CheckCircle2, Sparkles } from 'lucide-react';
import { educationService } from '../services/educationService';
import { useAuth } from '../context/AuthContext';
import { getReadableErrorMessage } from '../firebase/errors';
import { PopupMessageNotice } from './PopupMessageNotice';
import { notifyPopupError } from '../utils/safeHelpers';
import { sanitizeDisplayNameInput, validateEmailAddress } from '../utils/authSecurity';

interface EnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultServiceId?: string;
}

export const EnquiryModal: React.FC<EnquiryModalProps> = ({
  isOpen,
  onClose,
  defaultServiceId = 'general',
}) => {
  const { user, profile } = useAuth();

  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState('');
  const [serviceId, setServiceId] = useState(defaultServiceId);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Enquiry Submission Issue',
        where: 'Course Enquiry Form',
        message: msg,
        source: 'EnquiryModal',
      });
    }
  };
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setServiceId(defaultServiceId || 'general');
      setErrorState(null);
    }
  }, [isOpen, defaultServiceId]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen, onClose: onClose });
  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nameCheck = sanitizeDisplayNameInput(name);
    if (!nameCheck.valid) {
      setError(nameCheck.error || 'Please enter your full name.');
      return;
    }
    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      setError('Please enter a valid email address so we can reply to you.');
      return;
    }
    const cleanMessage = message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (!cleanMessage) {
      setError('Please enter your enquiry message.');
      return;
    }

    setLoading(true);

    try {
      const res = await educationService.submitEnquiry({
        name: nameCheck.cleaned,
        email: emailCheck.normalized,
        phone: phone.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 30),
        serviceId,
        subject: (subject.replace(/[\u0000-\u001F\u007F]/g, '').trim() || `Enquiry regarding ${serviceId}`).slice(0, 140),
        message: cleanMessage.slice(0, 2500),
      });

      if (res.success) {
        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
          onClose();
        }, 2500);
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      console.info('Enquiry handled:', err?.code || 'submit-failed');
      setError(getReadableErrorMessage(err, 'Failed to submit enquiry. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Enquiry" className="relative w-full max-w-lg max-h-[calc(100dvh-1.25rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 sm:p-8 text-slate-900">
        
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-5 pr-8">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>Sportech Education Uganda</span>
          </div>
          <h3 className="text-xl font-bold text-slate-900">
            Send an Educational Enquiry
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Connect with our academic directors, coaches, or partnership coordinators in Kampala.
          </p>
        </div>

        {error && (
          <PopupMessageNotice
            variant="error"
            title="Unable to Send Enquiry"
            message={error}
            onDismiss={() => setError(null)}
            className="mb-4"
          />
        )}

        {success ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-lg font-bold text-slate-900">Enquiry Received!</h4>
            <p className="text-xs text-slate-600 max-w-sm mx-auto">
              Our team will review your message and reply via email within 24 business hours.
            </p>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp</label>
                <input
                  type="text"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone or WhatsApp number"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Service *</label>
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                >
                  <option value="sportech-innovations">Sportech Innovations (Parent Portal / Partnership)</option>
                  <option value="code-academy">Sportech Code Academy</option>
                  <option value="athlete-education">Sportech Athlete Academy</option>
                  <option value="coach-education">Sportech Coaches Academy</option>
                  <option value="referees-academy">Sportech Referees Academy</option>
                  <option value="general">Institutional / Federation Partnership</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Admission for Upcoming Coding Cohort or Football Coaching"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
              <textarea
                required
                maxLength={2500}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your background, the sport or tech area you wish to pursue, and any questions you have..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 resize-none"
              />
            </div>

            <p className="text-[12px] leading-relaxed text-slate-500">If you are under 18, please ask a parent or guardian to write to us.</p>
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>Submit Educational Enquiry</span>
                  <Send className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        )}

      </div>
    </div>
  );
};
