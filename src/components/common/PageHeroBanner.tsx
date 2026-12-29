import React from 'react';

interface PageHeroBannerProps {
  imageUrl: string;
  imageAlt: string;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  serviceLogo?: React.ReactNode;
  variant?: 'full' | 'podcast' | 'section';
  ariaLabel?: string;
  emphasizeFirstLine?: boolean;
  /** Optional row of buttons under the subtitle (Innovations home, task 3.4). */
  children?: React.ReactNode;
}

export const PageHeroBanner: React.FC<PageHeroBannerProps> = ({
  imageUrl,
  imageAlt,
  title,
  eyebrow,
  subtitle,
  serviceLogo,
  variant = 'section',
  ariaLabel,
  emphasizeFirstLine = true,
  children,
}) => {
  const layoutClasses =
    variant === 'full'
      ? 'min-h-[100dvh] pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20'
      : variant === 'podcast'
      ? 'min-h-[320px] sm:min-h-[380px] lg:min-h-[420px] pt-24 pb-10 sm:pt-28 sm:pb-12'
      : 'min-h-[420px] sm:min-h-[480px] lg:min-h-[540px] pt-28 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20';

  return (
    <section
      aria-label={ariaLabel || title}
      className={`relative w-full flex items-center justify-center text-center overflow-hidden bg-[#0c1427] ${layoutClasses}`}
    >
      {imageUrl && imageUrl.trim() && (
        <img
          key={imageUrl}
          src={imageUrl}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-95"
        />
      )}

      {/* Light transparent contrast scrims so the hero image stays crisp and clearly visible */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-b from-[#0c1427]/38 via-[#0c1427]/24 to-[#0c1427]/46"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(12,20,39,0.44)_0%,transparent_72%)]"
      />

      <div
        className={`relative z-10 w-full ${
          emphasizeFirstLine ? 'max-w-6xl' : 'max-w-5xl'
        } mx-auto px-4 sm:px-6 lg:px-10 space-y-3 sm:space-y-4`}
      >
        {serviceLogo && (
          <div className="hero-leave [--leave:-2.25rem] flex items-center justify-center pb-1">
            {serviceLogo}
          </div>
        )}

        {eyebrow && eyebrow.trim() && (
          <p className="hero-leave [--leave:-1.75rem] text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] text-sky-200 drop-shadow-[0_2px_10px_rgba(12,20,39,0.85)]">
            {eyebrow}
          </p>
        )}

        <h1
          className={`hero-leave [--leave:-1.25rem] font-scoreboard tracking-[0.03em] text-white text-[clamp(1.35rem,3.6vw,3.25rem)] leading-[1.2] text-balance drop-shadow-[0_4px_20px_rgba(12,20,39,0.8)] ${
            emphasizeFirstLine ? 'heading-first-line-lg' : 'line-clamp-2'
          }`}
        >
          {title}
        </h1>

        {subtitle && subtitle.trim() && (
          <p className="hero-leave [--leave:-0.5rem] text-sm sm:text-lg text-white/95 leading-relaxed max-w-2xl mx-auto text-balance drop-shadow-[0_2px_12px_rgba(12,20,39,0.8)]">
            {subtitle}
          </p>
        )}

        {children}
      </div>
    </section>
  );
};
