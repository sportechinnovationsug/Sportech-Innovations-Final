import { SECONDS_PER_LOGO } from '../utils/flowSpeed';
import React, { useMemo } from 'react';
import { Building2, Plus } from 'lucide-react';
import { PartnerLogo, SportLogo } from '../types';
import { getLogoTransformStyle } from '../utils/branding';

export type MarqueeLogoItem = PartnerLogo | SportLogo;

interface PartnerLogosMarqueeProps {
  logos: MarqueeLogoItem[];
  loading?: boolean;
  isAdmin?: boolean;
  onManageLogos?: () => void;
  title?: string;
  /** Heading level for the title, so it follows the page's heading order (default 3). */
  headingLevel?: 2 | 3;
  ariaLabel?: string;
  emptyMessage?: string;
  addButtonLabel?: string;
  direction?: 'rtl' | 'ltr';
  /** Message for visitors while empty; admins see `emptyMessage`. Defaults to `emptyMessage`. */
  visitorEmptyMessage?: string;
}

export const PartnerLogosMarquee: React.FC<PartnerLogosMarqueeProps> = ({
  logos,
  loading = false,
  isAdmin = false,
  onManageLogos,
  title,
  headingLevel = 3,
  ariaLabel = 'Partner and Benchmark Organizations',
  emptyMessage = 'Partner and benchmark organization logos will slide here once added in the Admin Console.',
  addButtonLabel = 'Add Partner Logos',
  direction = 'rtl',
  visitorEmptyMessage,
}) => {
  const shownEmptyMessage = isAdmin ? emptyMessage : visitorEmptyMessage || emptyMessage;
  const activeLogos = useMemo(
    () =>
      logos
        .filter((l) => l.isActive !== false && Boolean(l.logoUrl?.trim()))
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [logos]
  );

  // Repeat the ordered list enough times per half-track so the marquee stays full
  // across wide screens and wraps back to the first logo seamlessly without gaps.
  const unitSequence = useMemo(() => {
    if (activeLogos.length === 0) return [];
    const minSlots = 8;
    const repeats = Math.max(1, Math.ceil(minSlots / activeLogos.length));
    const expanded: MarqueeLogoItem[] = [];
    for (let r = 0; r < repeats; r++) {
      expanded.push(...activeLogos);
    }
    return expanded;
  }, [activeLogos]);

  const durationSeconds = useMemo(() => {
    return Math.max(18, unitSequence.length * SECONDS_PER_LOGO);
  }, [unitSequence.length]);

  return (
    <section
      aria-label={ariaLabel}
      className="rounded-[16px] bg-white border border-[#E6E6E0] overflow-hidden"
    >
      {title && (
        <div className="px-6 pt-6 pb-1 text-center">
          {React.createElement(
            headingLevel === 2 ? 'h2' : 'h3',
            { className: 'text-[18px] font-bold text-black tracking-tight' },
            title
          )}
        </div>
      )}

      {loading ? (
        <div className="px-6 py-8 flex items-center justify-center gap-4">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="w-40 h-16 rounded-[12px] bg-[#EDEDE7] animate-pulse shrink-0"
            />
          ))}
        </div>
      ) : activeLogos.length === 0 ? (
        <div className="px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#F7F7F2] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-[#5E6168]" aria-hidden="true" />
            </div>
            <p className="text-[14px] text-[#5E6168] leading-relaxed">
              {shownEmptyMessage}
            </p>
          </div>
          {isAdmin && onManageLogos && (
            <button
              type="button"
              onClick={onManageLogos}
              className="min-h-[44px] px-5 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[14px] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{addButtonLabel}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="relative partner-marquee-viewport overflow-hidden">
          {/* Subtle edge fade masks against the white background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-16 bg-linear-to-r from-white to-transparent z-20"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-16 bg-linear-to-l from-white to-transparent z-20"
          />

          {/* Generous top padding ensures hover/focus tooltips never clip inside overflow-hidden */}
          <div className={`${title ? 'pt-10' : 'pt-11'} pb-6`}>
            <div
              className={`${direction === 'ltr' ? 'partner-marquee-track-ltr' : 'partner-marquee-track'} items-center`}
              style={{ ['--marquee-duration' as string]: `${durationSeconds}s` }}
            >
              {[0, 1].map((copyIndex) => (
                <div
                  key={copyIndex}
                  aria-hidden={copyIndex === 1}
                  className="flex items-center gap-6 sm:gap-10 pr-6 sm:pr-10 shrink-0"
                >
                  {unitSequence.map((logo, itemIndex) => (
                    <div
                      key={`${copyIndex}-${logo.id}-${itemIndex}`}
                      tabIndex={copyIndex === 0 ? 0 : -1}
                      title={logo.name}
                      aria-label={logo.name}
                      className="group/logo relative shrink-0 w-40 sm:w-44 h-16 sm:h-20 px-4 py-2.5 rounded-[12px] bg-white border border-[#EDEDE7] hover:border-[#C9CAC4] transition-colors flex items-center justify-center focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 cursor-pointer"
                    >
                      <div className="w-full h-full overflow-hidden flex items-center justify-center rounded-xl">
                        <img
                          src={logo.logoUrl}
                          alt={logo.name}
                          loading="lazy"
                          style={getLogoTransformStyle(logo.logoScale, logo.offsetX, logo.offsetY)}
                          className="block w-full h-full object-contain object-center select-none pointer-events-none"
                        />
                      </div>

                      {/* Tooltip name only (no visible text labels) */}
                      <div
                        role="tooltip"
                        className="pointer-events-none opacity-0 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 whitespace-nowrap px-3 py-1.5 rounded-lg bg-black text-white text-[12px] font-semibold shadow-lg"
                      >
                        {logo.name}
                        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-black" />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
