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
  ariaLabel?: string;
  emptyMessage?: string;
  addButtonLabel?: string;
  direction?: 'rtl' | 'ltr';
}

export const PartnerLogosMarquee: React.FC<PartnerLogosMarqueeProps> = ({
  logos,
  loading = false,
  isAdmin = false,
  onManageLogos,
  title,
  ariaLabel = 'Partner and Benchmark Organizations',
  emptyMessage = 'Partner and benchmark organization logos will slide here once added in the Admin Console.',
  addButtonLabel = 'Add Partner Logos',
  direction = 'rtl',
}) => {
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
    return Math.max(18, unitSequence.length * 3.2);
  }, [unitSequence.length]);

  return (
    <section
      aria-label={ariaLabel}
      className="rounded-3xl bg-white border border-stone-200/90 shadow-xs overflow-hidden"
    >
      {title && (
        <div className="px-6 pt-6 pb-1 text-center">
          <h3 className="text-lg font-bold text-slate-900 font-['Azonix']">
            {title}
          </h3>
        </div>
      )}

      {loading ? (
        <div className="px-6 py-8 flex items-center justify-center gap-4">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="w-40 h-16 rounded-2xl bg-slate-100 animate-pulse shrink-0"
            />
          ))}
        </div>
      ) : activeLogos.length === 0 ? (
        <div className="px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-slate-500">
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5 text-slate-400" />
            </div>
            <p className="text-xs font-medium text-slate-500">
              {emptyMessage}
            </p>
          </div>
          {isAdmin && onManageLogos && (
            <button
              type="button"
              onClick={onManageLogos}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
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
                      className="group/logo relative shrink-0 w-40 sm:w-44 h-16 sm:h-20 px-4 py-2.5 rounded-2xl bg-white border border-stone-100 hover:border-blue-200 hover:bg-slate-50/70 transition-colors flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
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
                        className="pointer-events-none opacity-0 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 whitespace-nowrap px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shadow-lg"
                      >
                        {logo.name}
                        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900" />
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
