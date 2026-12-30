import React from 'react';

interface SportIconProps {
  sportId: string;
  className?: string;
  size?: number;
}

export const SportIcon: React.FC<SportIconProps> = ({
  sportId,
  className = 'w-5 h-5',
  size = 24,
}) => {
  const normalized = sportId.toLowerCase().replace(/[^a-z0-9]/g, '');

  switch (normalized) {
    case 'football':
    case 'soccer':
      // Authentic Football / Soccer Ball with classic pentagon & hexagons
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Football"
        >
          {/* Outer ball circumference */}
          <circle cx="12" cy="12" r="10" stroke="currentColor" fill="currentColor" fillOpacity="0.08" />
          {/* Central Pentagon */}
          <polygon points="12,8 15,10.2 13.8,13.8 10.2,13.8 9,10.2" fill="currentColor" fillOpacity="0.85" stroke="currentColor" />
          {/* Seam lines to outer rim */}
          <line x1="12" y1="8" x2="12" y2="2" />
          <line x1="15" y1="10.2" x2="21" y2="8" />
          <line x1="13.8" y1="13.8" x2="18" y2="19.5" />
          <line x1="10.2" y1="13.8" x2="6" y2="19.5" />
          <line x1="9" y1="10.2" x2="3" y2="8" />
          {/* Perimeter arc seams */}
          <path d="M12 2C15.5 3 18.5 5 21 8" />
          <path d="M21 8C21.5 12 20.5 16 18 19.5" />
          <path d="M18 19.5C14.5 21.5 9.5 21.5 6 19.5" />
          <path d="M6 19.5C3.5 16 2.5 12 3 8" />
          <path d="M3 8C5.5 5 8.5 3 12 2" />
        </svg>
      );

    case 'basketball':
      // Authentic Basketball with characteristic curved 4-rib channels
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Basketball"
        >
          <circle cx="12" cy="12" r="10" stroke="currentColor" fill="currentColor" fillOpacity="0.12" />
          {/* Horizontal cross-seam */}
          <line x1="2" y1="12" x2="22" y2="12" />
          {/* Vertical cross-seam */}
          <line x1="12" y1="2" x2="12" y2="22" />
          {/* Left curved rib seam */}
          <path d="M4.93 4.93C8.5 8.5 8.5 15.5 4.93 19.07" />
          {/* Right curved rib seam */}
          <path d="M19.07 4.93C15.5 8.5 15.5 15.5 19.07 19.07" />
        </svg>
      );

    case 'athletics':
    case 'running':
    case 'track':
      // Authentic Running Athlete / Track & Spikes Icon
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Athletics"
        >
          {/* Runner head */}
          <circle cx="16" cy="4" r="2" fill="currentColor" fillOpacity="0.75" />
          {/* Torso & arms running forward */}
          <path d="M12 9L15 6L18 8" />
          <path d="M9 11L12 9L13.5 14" />
          {/* Front lead leg */}
          <path d="M13.5 14L17 15L19 19" />
          {/* Back kick leg */}
          <path d="M12 9L8 13L4 12" />
          {/* Track speed lines underneath */}
          <line x1="2" y1="21" x2="22" y2="21" strokeWidth="2" strokeDasharray="3 2" />
          <line x1="4" y1="17.5" x2="10" y2="17.5" strokeOpacity="0.6" />
        </svg>
      );

    case 'netball':
      // Authentic Netball: Elevated hoop, mesh net & patterned netball ball
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Netball"
        >
          {/* Netball Post */}
          <line x1="21" y1="7" x2="21" y2="22" strokeWidth="2" />
          {/* Ring bracket */}
          <line x1="18" y1="7" x2="21" y2="7" />
          {/* Ring oval */}
          <ellipse cx="14" cy="7" rx="5" ry="1.5" strokeWidth="1.8" />
          {/* Net hanging down */}
          <path d="M9 7L10.5 14L14 15L17.5 14L19 7" fill="currentColor" fillOpacity="0.08" />
          <line x1="11.5" y1="7" x2="12.5" y2="14.5" />
          <line x1="16.5" y1="7" x2="15.5" y2="14.5" />
          <line x1="10" y1="10" x2="18" y2="10" strokeDasharray="1.5 1.5" />
          {/* Netball Ball soaring in top-left */}
          <circle cx="6" cy="6" r="3.5" fill="currentColor" fillOpacity="0.2" strokeWidth="1.6" />
          <path d="M3 6C4.5 7.5 7.5 7.5 9 6" strokeWidth="1.2" />
          <path d="M6 2.5C7.5 4 7.5 8 6 9.5" strokeWidth="1.2" />
        </svg>
      );

    case 'volleyball':
      // Authentic Volleyball: 3-panel curved seams Mikasa/Molten style
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Volleyball"
        >
          <circle cx="12" cy="12" r="10" stroke="currentColor" fill="currentColor" fillOpacity="0.1" />
          {/* Center Y juncture */}
          <path d="M12 12C9 10 6 7 4.5 4.5" />
          <path d="M12 12C14 9 17 6 19.5 4.5" />
          <path d="M12 12C12 16 12 19 12 22" />
          {/* Section 1 panel arcs */}
          <path d="M7 2.5C8 5.5 8 9 6 11.5" />
          <path d="M2.5 7C5.5 8 9 8 11.5 6" />
          {/* Section 2 panel arcs */}
          <path d="M17 2.5C16 5.5 16 9 18 11.5" />
          <path d="M21.5 7C18.5 8 15 8 12.5 6" />
          {/* Section 3 bottom panel arcs */}
          <path d="M4.5 15C7 14.5 10 16 11 18.5" />
          <path d="M19.5 15C17 14.5 14 16 13 18.5" />
        </svg>
      );

    case 'rugby':
      // Authentic Oval Rugby Ball with laces
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Rugby"
        >
          {/* Rotated oval rugby ball */}
          <path
            d="M3 21C2.5 14 6 5 15 2C19 6 22 14 17 21C11 23 5 22 3 21Z"
            fill="currentColor"
            fillOpacity="0.12"
          />
          {/* Center spine seam */}
          <line x1="5.5" y1="18.5" x2="18.5" y2="5.5" strokeWidth="1.8" />
          {/* Rugby Laces */}
          <line x1="9" y1="12" x2="12" y2="15" strokeWidth="2" />
          <line x1="11" y1="10" x2="14" y2="13" strokeWidth="2" />
          <line x1="13" y1="8" x2="16" y2="11" strokeWidth="2" />
          {/* Seam curve arcs */}
          <path d="M8 5C11 9 14 13 19 16" strokeDasharray="2 1.5" strokeOpacity="0.6" />
          <path d="M5 8C9 11 13 14 16 19" strokeDasharray="2 1.5" strokeOpacity="0.6" />
        </svg>
      );

    case 'cricket':
      // Authentic Cricket Bat, Ball & 3 Wicket Stumps with bails
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Cricket"
        >
          {/* Wicket Stumps */}
          <line x1="14" y1="9" x2="14" y2="21" strokeWidth="1.8" />
          <line x1="17.5" y1="9" x2="17.5" y2="21" strokeWidth="1.8" />
          <line x1="21" y1="9" x2="21" y2="21" strokeWidth="1.8" />
          {/* Bails on top */}
          <line x1="13" y1="9" x2="22" y2="9" strokeWidth="2" />
          {/* Cricket Bat (angled) */}
          <path
            d="M4 19L9.5 7.5C10 6.5 11 6 12 7L13 8C14 9 13.5 10 12.5 10.5L8 21L4 19Z"
            fill="currentColor"
            fillOpacity="0.2"
          />
          {/* Bat handle & grip */}
          <line x1="11.5" y1="7" x2="15" y2="3.5" strokeWidth="2.5" strokeLinecap="square" />
          {/* Seamed Red Cricket Ball */}
          <circle cx="6" cy="7" r="3" fill="currentColor" fillOpacity="0.8" />
          <path d="M4 7C5 8 7 8 8 7" stroke="#ffffff" strokeWidth="1" />
        </svg>
      );

    case 'boxing':
      // Authentic Laced Boxing Glove with thumb guard
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Boxing"
        >
          {/* Main glove padding body */}
          <path
            d="M6 14C4.5 12.5 4 9 5.5 6C7 3 11 2.5 14 3.5C17 4.5 19 7 18.5 11C18 13.5 16 15 14 15.5L14 18L7 18L6 14Z"
            fill="currentColor"
            fillOpacity="0.15"
          />
          {/* Separate thumb curve */}
          <path d="M6 10C5 10 3 10.5 3 12C3 13.5 5 14.5 7 14" strokeWidth="1.8" />
          {/* Knuckle pad ridge */}
          <path d="M10 3C13 4 16 6 17 9" strokeOpacity="0.7" />
          {/* Wrist cuff */}
          <rect x="7" y="18" width="7" height="4" rx="1" fill="currentColor" fillOpacity="0.3" strokeWidth="1.6" />
          {/* Wrist lacing */}
          <line x1="9" y1="19" x2="12" y2="19" strokeWidth="1.5" />
          <line x1="9" y1="21" x2="12" y2="21" strokeWidth="1.5" />
        </svg>
      );

    case 'handball':
      // Authentic Handball: Textured grip ball with dynamic court motion
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Handball"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" fill="currentColor" fillOpacity="0.1" />
          {/* Curved grip panels (handball 32-panel grip texture) */}
          <circle cx="12" cy="12" r="3.5" stroke="currentColor" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 3C10 6 7 8 3.5 9" />
          <path d="M20.5 9C17 8 14 6 12 3" />
          <path d="M21 15C18 14 15.5 15.5 14 19" />
          <path d="M10 19C8.5 15.5 6 14 3 15" />
          {/* Motion velocity rays */}
          <path d="M2 3L6 5" strokeWidth="1.4" strokeOpacity="0.6" />
          <path d="M1 7L4 8" strokeWidth="1.4" strokeOpacity="0.6" />
        </svg>
      );

    case 'swimming':
      // Authentic Swimmer with arm stroke & water wake
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Swimming"
        >
          {/* Swimmer head with cap/goggles */}
          <circle cx="15.5" cy="8" r="2.2" fill="currentColor" fillOpacity="0.75" />
          {/* High elbow forward arm stroke */}
          <path d="M8 12L12 9L15 9" />
          <path d="M12 9L15 4L18 6" strokeWidth="1.8" />
          {/* Body immersed in water */}
          <path d="M4 14L8 12L13 12" />
          {/* Dynamic water surface wake ripples */}
          <path d="M2 15C4 13.5 6 13.5 8 15C10 16.5 12 16.5 14 15C16 13.5 18 13.5 20 15C21 15.7 22 15.7 23 15" strokeWidth="1.8" />
          <path d="M1 19C3 17.5 5 17.5 7 19C9 20.5 11 20.5 13 19C15 17.5 17 17.5 19 19C20.5 20 22 20 23 19" strokeWidth="1.4" strokeOpacity="0.6" />
        </svg>
      );

    case 'dance':
      // Dancer: arms raised, one leg lifted out to the side
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Dance"
        >
          <circle cx="11.5" cy="5" r="2" fill="currentColor" fillOpacity="0.75" />
          {/* Arms: one up, one out */}
          <path d="M5 3L7.5 8.5L11.5 9.5L16 8L19.5 4.5" />
          {/* Body */}
          <path d="M11.5 9.5L11 14.5" strokeWidth="2" />
          {/* Standing leg on its toes, and the lifted leg */}
          <path d="M11 14.5L10 18L10.5 22" />
          <path d="M11 14.5L15.5 15.5L20 13" />
        </svg>
      );

    default:
      // Fallback: Sport Champion Medal
      return (
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-label="Sport"
        >
          <circle cx="12" cy="14" r="6" fill="currentColor" fillOpacity="0.15" />
          <path d="M8.21 13.89L7 21L12 18L17 21L15.79 13.88" />
          <path d="M7 3L10 10L12 8L14 10L17 3" />
        </svg>
      );
  }
};
