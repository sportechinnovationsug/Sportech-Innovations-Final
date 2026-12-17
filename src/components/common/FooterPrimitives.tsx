import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { LegalPolicyTab } from '../modals/LegalPolicyModal';

const NEWSLETTER_STORAGE_KEY = 'sportech_newsletter_subscribers_v1';

interface FooterNewsletterSignupProps {
  title?: string;
  description?: string;
  placeholder?: string;
  buttonLabel?: string;
  sourceLabel?: string;
}

export const FooterNewsletterSignup: React.FC<FooterNewsletterSignupProps> = ({
  title = 'Ecosystem Dispatches & Cohort Updates',
  description = 'Receive verified announcements on admissions, live broadcasts, and gear releases.',
  placeholder = 'Enter your email address',
  buttonLabel = 'Subscribe',
  sourceLabel = 'Sportech',
}) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [subscribedEmail, setSubscribedEmail] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
    if (!valid) {
      setError('Please enter a valid email address.');
      return;
    }

    try {
      const raw = window.localStorage.getItem(NEWSLETTER_STORAGE_KEY);
      const parsed: { email: string; source: string; subscribedAt: string }[] = raw
        ? JSON.parse(raw)
        : [];
      const filtered = Array.isArray(parsed)
        ? parsed.filter((entry) => entry?.email !== cleaned)
        : [];
      filtered.unshift({
        email: cleaned,
        source: sourceLabel,
        subscribedAt: new Date().toISOString(),
      });
      window.localStorage.setItem(NEWSLETTER_STORAGE_KEY, JSON.stringify(filtered.slice(0, 50)));
    } catch {
      // Continue safely even if localStorage is unavailable
    }

    setError(null);
    setSubscribedEmail(cleaned);
    setEmail('');
  };

  return (
    <div className="w-full max-w-md space-y-2">
      <div>
        <h5 className="text-xs font-bold uppercase tracking-[0.14em] text-blue-200">{title}</h5>
        <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">{description}</p>
      </div>

      {subscribedEmail ? (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 flex items-center justify-between gap-3 text-xs text-white"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="truncate">
              Subscribed <strong className="font-semibold">{subscribedEmail}</strong>
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSubscribedEmail(null)}
            className="text-[11px] font-semibold text-blue-200 hover:text-white underline underline-offset-2 shrink-0 cursor-pointer"
          >
            Change
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-1.5">
          <div className="flex flex-col min-[420px]:flex-row items-stretch min-[420px]:items-center gap-2">
            <label htmlFor={`footer-newsletter-${sourceLabel}`} className="sr-only">
              Email address for {sourceLabel} updates
            </label>
            <div className="relative flex-1 min-w-0">
              <Mail
                className="w-4 h-4 text-blue-200/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={`footer-newsletter-${sourceLabel}`}
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={placeholder}
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/10 border border-white/20 focus:border-white focus:outline-none focus:ring-2 focus:ring-white/30 text-xs sm:text-sm text-white placeholder:text-blue-200/60"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-white hover:bg-blue-50 text-[#0f172a] font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
            >
              <span>{buttonLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[11px] font-medium text-amber-200">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
};

interface FooterLegalBarProps {
  copyrightPrefix?: string;
  copyrightSuffix?: string;
  onCopyrightBrandClick?: () => void;
  onOpenPolicy: (tab: LegalPolicyTab) => void;
  extraAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  locationLabel?: string;
  containerClassName?: string;
}

export const FooterLegalBar: React.FC<FooterLegalBarProps> = ({
  copyrightPrefix,
  copyrightSuffix = '. All rights reserved.',
  onCopyrightBrandClick,
  onOpenPolicy,
  extraAction,
  secondaryAction,
  locationLabel = 'Kampala, Uganda · East Africa',
  containerClassName = 'max-w-[1440px]',
}) => {
  const defaultPrefix = copyrightPrefix || `© ${new Date().getFullYear()} Sportech Innovations`;

  return (
    <div className="border-t border-white/15 bg-black/15">
      <div
        className={`${containerClassName} mx-auto px-4 sm:px-6 lg:px-10 py-4 flex flex-col lg:flex-row items-center justify-between gap-3 text-xs text-blue-200/85`}
      >
        <p className="text-center lg:text-left">
          {onCopyrightBrandClick ? (
            <button
              type="button"
              onClick={onCopyrightBrandClick}
              className="cursor-default text-inherit bg-transparent border-0 p-0 focus:outline-none font-medium"
            >
              {defaultPrefix}
            </button>
          ) : (
            <span className="font-medium text-white/95">{defaultPrefix}</span>
          )}
          {copyrightSuffix}
        </p>

        <nav
          aria-label="Legal and governance links"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5"
        >
          <button
            type="button"
            onClick={() => onOpenPolicy('privacy')}
            className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <button
            type="button"
            onClick={() => onOpenPolicy('terms')}
            className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            Terms of Service
          </button>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <button
            type="button"
            onClick={() => onOpenPolicy('safeguarding')}
            className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            Safeguarding &amp; Ethics
          </button>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <button
            type="button"
            onClick={() => onOpenPolicy('cookies')}
            className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            Cookies
          </button>
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
          <button
            type="button"
            onClick={() => onOpenPolicy('accessibility')}
            className="hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            Accessibility
          </button>
          {extraAction && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <button
                type="button"
                onClick={extraAction.onClick}
                className="text-white/95 hover:text-white font-semibold underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                {extraAction.label}
              </button>
            </>
          )}
          {secondaryAction && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="text-white/95 hover:text-white font-semibold underline-offset-4 hover:underline transition-colors cursor-pointer"
              >
                {secondaryAction.label}
              </button>
            </>
          )}
          <span aria-hidden="true" className="text-white/25 hidden sm:inline">
            ·
          </span>
          <span className="text-blue-200/75 hidden sm:inline">{locationLabel}</span>
        </nav>
      </div>
    </div>
  );
};
