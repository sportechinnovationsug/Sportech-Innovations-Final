import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useCanOpenFitness } from '../../hooks/useCanOpenFitness';
import { FitnessPrivacyText, FitnessTermsText } from '../fitness/FitnessLegalTexts';
import { X, ShieldCheck, Lock, FileText, Cookie, Accessibility, CheckCircle2, Mail } from 'lucide-react';

export type LegalPolicyTab =
  | 'privacy'
  | 'terms'
  | 'safeguarding'
  | 'cookies'
  | 'accessibility';

interface LegalPolicyModalProps {
  isOpen: boolean;
  initialTab?: LegalPolicyTab;
  onClose: () => void;
  brandContext?: string;
}

const POLICY_TABS: {
  id: LegalPolicyTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'privacy', label: 'Privacy Policy', icon: Lock },
  { id: 'terms', label: 'Terms of Service', icon: FileText },
  { id: 'safeguarding', label: 'Safeguarding & Ethics', icon: ShieldCheck },
  { id: 'cookies', label: 'Cookies & Data', icon: Cookie },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
];

const COOKIE_PREF_KEY = 'sportech_cookie_ack_v1';

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  isOpen,
  initialTab = 'privacy',
  onClose,
  brandContext = 'Sportech Innovations',
}) => {
  const [activeTab, setActiveTab] = useState<LegalPolicyTab>(initialTab);
  const showFitness = useCanOpenFitness();
  const [cookieAckSaved, setCookieAckSaved] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(COOKIE_PREF_KEY) === 'accepted';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen });
  if (!isOpen) return null;

  const handleSaveCookiePref = (mode: 'accepted' | 'essential-only') => {
    try {
      window.localStorage.setItem(COOKIE_PREF_KEY, mode);
    } catch {
      // Ignore storage quota restrictions
    }
    setCookieAckSaved(true);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      ref={dialogRef}
        role="dialog"
      aria-modal="true"
      aria-labelledby="legal-policy-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-white text-slate-900 border border-stone-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200 bg-stone-50/80 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#245BFF]">
              Governance &amp; Compliance · {brandContext}
            </p>
            <h2
              id="legal-policy-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5"
            >
              Legal, Privacy &amp; Institutional Standards
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal and policy notice"
            className="p-2 rounded-xl bg-white hover:bg-stone-100 text-slate-600 hover:text-slate-950 border border-stone-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-stone-200 bg-white flex items-center gap-1.5 flex-wrap shrink-0">
          {POLICY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#245BFF] text-white shadow-2xs'
                    : 'bg-stone-100 hover:bg-stone-200 text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-sm text-slate-700 leading-relaxed">
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-stone-100 pb-2">
                <span>Effective: 2026 · Sportech Innovations Ltd (Kampala, Uganda)</span>
                <span>Data Protection &amp; Privacy Act 2019 Aligned</span>
              </div>
              <h3 className="text-base font-bold text-slate-950">1. Information We Collect</h3>
              <p>
                Across Sportech Innovations, Sportech Education, Sportech Podcast, {showFitness ? 'Sportech Shop, and Sportech Fitness' : 'and Sportech Shop'},
                we collect only the information required to deliver accounts, academy enrollment,
                credential verification, order fulfillment, and learner support: your name, email
                address, phone number, role selection, submitted coursework, and order delivery
                details.
              </p>
              <h3 className="text-base font-bold text-slate-950">2. How Data Is Stored &amp; Protected</h3>
              <p>
                Accounts and platform records are stored with Supabase (servers in western Europe),
                protected by encrypted connections and row-level access rules; the website is served
                by Cloudflare. Anyone who has the number or QR code of a certificate or transcript can check
                it. They see the name on it, the course or module, the date and whether it is still
                valid. They see marks only when the learner allows it, and never those of a child.
              </p>
              <h3 className="text-base font-bold text-slate-950">3. Your Rights &amp; Requests</h3>
              <p>
                Learners, athletes, coaches, and store customers may request access, correction, or
                deletion of personal records at any time by contacting our Data Stewardship Desk at{' '}
                <a
                  href="mailto:sportechinnovationsug@gmail.com"
                  className="text-[#245BFF] font-semibold underline underline-offset-4"
                >
                  sportechinnovationsug@gmail.com
                </a>
                .
              </p>
              <h3 className="text-base font-bold text-slate-950">4. Payments</h3>
              <p>
                When you pay online, your payment is handled by Pesapal. We receive only the result:
                the amount, the payment method type (for example &ldquo;MTN Mobile Money&rdquo; or
                &ldquo;Visa&rdquo;), Pesapal&rsquo;s confirmation code and the time of payment. We never
                receive or store card numbers or mobile money PINs. Pesapal processes your payment
                details under its own privacy policy.
              </p>
              <h3 className="text-base font-bold text-slate-950">5. Age and Children</h3>
              <p>
                We ask everyone for their date of birth. For an adult we do not keep the date: we keep only
                that they confirmed being 18 or over, and when.
              </p>
              <p>
                Someone under 18 can have an account only after a parent or legal guardian has given
                permission from their own account and Sportech has spoken to them by phone. Before that
                we keep only the parent&rsquo;s email address, for 7 days. With permission we keep the
                child&rsquo;s name, date of birth, email, courses and results, and the parent&rsquo;s
                name, phone and email. Children cannot order or pay online, and can write messages only
                if the parent allows it.
              </p>
              <p>
                A parent can see these details and withdraw permission at any time in their Account
                settings, under My children, or by writing to the address above, also to correct
                something. The account then closes at once, and after 30 days we delete everything about
                the child, including results and certificates. We ask the parent again every year; without
                an answer the account closes in the same way. At 18 the person agrees for themselves. If you believe a child has an account without permission, please tell us.
              </p>
              <h3 className="text-base font-bold text-slate-950">6. Surveys</h3>
              <p>
                We sometimes ask adults a few questions, for example after a course or when an account is
                deleted. Answering is your choice. We save the answers without your name or account, with the
                day and, for a course, its title. Apart from that we remember only that you were asked, so that we do not ask again. Please
                do not write names or contact details in an answer.
              </p>
              <h3 className="text-base font-bold text-slate-950">7. Keeping Accounts Safe</h3>
              <p>
                To notice break-in attempts we count wrong passwords for each account, with the country the
                attempt came from. For people who work at Sportech we also keep the countries they sign in
                from, and a record of the changes they make. We do not store IP addresses for this. These
                records are deleted after one year. If we pause an account, we tell the person by email.
              </p>
              <h3 className="text-base font-bold text-slate-950">8. How the Application Is Used</h3>
              <p>
                From 4 January 2027 we count, in numbers only, how many visits we have each day and at what hour, on which kind
                of device, which pages are opened, and at which step people stop, for example in the Shop.
                The numbers do not say who you are: we do not connect them with your account, a visitor number or your IP address.
                Your browser remembers the date of your last visit, so that we count each device once.
                When a search finds nothing, we also keep the words, but never an email address, a long number or the name of
                somebody with an account. Words that only one or two searches used are deleted after about a week. Please do not write
                names in a search. Numbers are deleted after 90 days. If your browser sends &ldquo;Do Not
                Track&rdquo; or &ldquo;Global Privacy Control&rdquo;, we do not count your visit.
              </p>
              {showFitness && <FitnessPrivacyText />}
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-stone-100 pb-2">
                <span>Platform &amp; Commerce Terms</span>
                <span>Jurisdiction: Republic of Uganda</span>
              </div>
              <h3 className="text-base font-bold text-slate-950">1. Platform &amp; Academy Usage</h3>
              <p>
                Enrollment in Sportech Code Academy, Athlete Education, Coaches Academy, or Referees
                Academy grants personal, non-transferable access to cohort resources, live sessions,
                and assessments. Misrepresentation of identity, plagiarism, or credential tampering
                results in immediate revocation of certification.
              </p>
              <p>
                You must be 18 or over to have an account, or have the permission of a parent or legal
                guardian that Sportech has approved. You must give your real date of birth when asked.
                Accounts opened with a false date of birth can be closed.
              </p>
              <h3 className="text-base font-bold text-slate-950">2. Broadcast &amp; Media Content</h3>
              <p>
                Sportech Podcast broadcasts, replays, and editorial interviews remain the intellectual
                property of Sportech Innovations and featured contributors unless explicitly licensed
                otherwise.
              </p>
              <h3 className="text-base font-bold text-slate-950">3. Equipment Orders &amp; Dispatch</h3>
              <p>
                Orders scheduled through Sportech Shop are subject to stock confirmation and
                designated pickup hub or courier dispatch terms published inside the Help Centre.
              </p>
              <h3 className="text-base font-bold text-slate-950">4. Payments and Refunds</h3>
              <p>
                <strong className="text-slate-950">Paying online.</strong> Online payments are processed
                by Pesapal, a licensed payment service provider, using mobile money (MTN, Airtel) or
                card. Prices are shown and charged in Uganda shillings (UGX). Sportech never sees or
                stores your card number or mobile money PIN.
              </p>
              <p>
                <strong className="text-slate-950">Courses.</strong> A paid course opens once Pesapal has
                confirmed your payment and the amount matches the course price. If you pay another way
                (for example, directly to Sportech), the course opens when an administrator confirms
                your payment.
              </p>
              <p>
                <strong className="text-slate-950">Shop orders.</strong> You can pay online when you
                order, or pay in cash or by mobile money when your order is delivered or collected. You
                can cancel your own order while it is still waiting to be prepared.
              </p>
              <p>
                <strong className="text-slate-950">Refunds for courses.</strong> You may ask for a full
                refund within 7 days of paying, as long as no certificate has been issued for the course.
              </p>
              <p>
                <strong className="text-slate-950">Returns and refunds for the Shop.</strong> If you
                cancel an order before it is dispatched, you get your money back in full. After that,
                goods once sold are not returnable because you changed your mind or chose the wrong size.
                A product that is faulty, wrong, not as described or broken on arrival is exchanged, at
                Sportech&rsquo;s cost, if you tell us within 7 days of receiving it. If we cannot exchange
                it, we refund the price and the delivery fee within 7 days after checking it. The full
                rules are in the Help Centre. They do not take away your rights under Ugandan law.
              </p>
              <p>
                To ask for a refund, use Enquire on the site and give your order number or the name of the course{showFitness ? ' or programme' : ''}.
                Online payments are refunded in full to the payment method you used, through Pesapal, once
                Sportech has approved the refund. Pesapal&rsquo;s processing time can vary. When a course is refunded,
                access to it closes; you can enrol again at any time.
              </p>
              <p>
                <strong className="text-slate-950">Payment problems.</strong> If you were charged but your
                course or order does not show as paid, contact us through Enquire with your Pesapal
                confirmation code.
              </p>
              {showFitness && <FitnessTermsText />}
            </div>
          )}

          {activeTab === 'safeguarding' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-stone-100 pb-2">
                <span>Athlete, Youth &amp; Coach Integrity Charter</span>
                <span>Zero-Tolerance Safeguarding Policy</span>
              </div>
              <h3 className="text-base font-bold text-slate-950">1. Youth &amp; Athlete Protection</h3>
              <p>
                Sportech Innovations maintains strict safeguarding standards across all physical camps,
                digital classrooms, and coaching cohorts. Every educator and coach operating on the
                platform adheres to respectful conduct, transparent assessment, and safe-sport ethics.
              </p>
              <h3 className="text-base font-bold text-slate-950">2. Fair Play &amp; Verification Integrity</h3>
              <p>
                Our match officiating, sports science, and dual-career curricula promote clean sport,
                honest record keeping, and verifiable digital credentials backed by tamper-resistant
                QR verification codes.
              </p>
              <h3 className="text-base font-bold text-slate-950">3. Reporting Concerns</h3>
              <p>
                Any safeguarding or academic integrity concern can be escalated confidentially to{' '}
                <a
                  href="mailto:sportechinnovationsug@gmail.com?subject=Safeguarding%20Desk%20Report"
                  className="text-[#245BFF] font-semibold underline underline-offset-4"
                >
                  sportechinnovationsug@gmail.com
                </a>
                .
              </p>
            </div>
          )}

          {activeTab === 'cookies' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-stone-100 pb-2">
                <span>Essential Session &amp; Storage Transparency</span>
                <span>No Invasive Ad Trackers</span>
              </div>
              <h3 className="text-base font-bold text-slate-950">Essential Cookies &amp; Local Storage</h3>
              <p>
                Sportech uses strictly necessary browser storage and authentication session tokens to
                keep you signed in, preserve your Sportech Shop cart items, remember selected academy
                views, and synchronize preferences across sessions. Until you close the tab, it also remembers
                that your visit was counted once, and it keeps the date of your last visit. We do not sell browsing telemetry
                or run third-party advertising trackers.
              </p>
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-700">
                  {cookieAckSaved ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Preferences saved for this browser.</span>
                    </span>
                  ) : (
                    <span>Confirm how you would like session preferences stored on this device.</span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSaveCookiePref('essential-only')}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Essential Only
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveCookiePref('accepted')}
                    className="px-3 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-xs font-semibold text-white cursor-pointer"
                  >
                    Accept &amp; Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'accessibility' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 border-b border-stone-100 pb-2">
                <span>WCAG 2.1 AA Commitment</span>
                <span>Inclusive Sports Education &amp; Commerce</span>
              </div>
              <h3 className="text-base font-bold text-slate-950">Digital Accessibility Standards</h3>
              <p>
                Sportech Innovations designs every portal—Education, Innovations, Podcast, {showFitness ? 'Shop, and Fitness' : 'and Shop'}—for
                keyboard navigation, clear focus states, readable color contrast, and responsive layouts
                across mobile and desktop devices.
              </p>
              <p>
                If you encounter any accessibility barrier or need learning materials in an alternative
                format, email{' '}
                <a
                  href="mailto:sportechinnovationsug@gmail.com?subject=Accessibility%20Assistance"
                  className="text-[#245BFF] font-semibold underline underline-offset-4"
                >
                  sportechinnovationsug@gmail.com
                </a>{' '}
                and our team will respond within one business day.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <a
            href="mailto:sportechinnovationsug@gmail.com"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#245BFF] transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>sportechinnovationsug@gmail.com</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
