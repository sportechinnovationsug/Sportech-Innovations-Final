import { SportIcon } from '../SportIcon';
import { formatSportDisciplineLabel } from '../../utils/certificateConfig';
import React from 'react';
import {
  Layers,
  Trophy,
  Footprints,
  Dumbbell,
  Swords,
  Medal,
  Bike,
  Sparkles,
  CircleDot,
  Crosshair,
} from 'lucide-react';
import { SportCategory } from '../../types';

interface ShopSportIconProps {
  sportId: SportCategory | 'all' | string | null;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const ShopSportIcon: React.FC<ShopSportIconProps> = ({
  sportId,
  className = '',
  size = 'sm',
}) => {
  const sizeMap = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  const iconClass = `${sizeMap[size]} shrink-0 ${className}`;

  switch (sportId) {
    case 'all':
      return <Layers className={iconClass} />;
    case 'football':
      return <Trophy className={iconClass} />;
    case 'running':
      return <Footprints className={iconClass} />;
    case 'basketball':
      return <CircleDot className={iconClass} />;
    case 'gym':
      return <Dumbbell className={iconClass} />;
    case 'combat':
      return <Swords className={iconClass} />;
    case 'rugby':
      return <Medal className={iconClass} />;
    case 'tennis':
      return <Crosshair className={iconClass} />;
    case 'cycling':
      return <Bike className={iconClass} />;
    case 'other':
      return <Sparkles className={iconClass} />;
    default:
      return sportId ? <SportIcon sportId={sportId} className={iconClass} /> : <Layers className={iconClass} />;
  }
};

export const getShopSportDisplayName = (sportId: string): string => {
  switch (sportId) {
    case 'football':
      return 'Football & Soccer';
    case 'running':
      return 'Running & Athletics';
    case 'basketball':
      return 'Basketball & Court';
    case 'gym':
      return 'Gym & Powerlifting';
    case 'combat':
      return 'Boxing & Combat';
    case 'rugby':
      return 'Rugby & Field';
    case 'tennis':
      return 'Tennis & Racquet';
    case 'cycling':
      return 'Cycling & Outdoor';
    case 'other':
      return 'Multi-Sport Gear';
    default:
      return formatSportDisciplineLabel(sportId) || sportId;
  }
};
