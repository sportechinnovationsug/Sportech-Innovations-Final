import { ClipboardList, HeartPulse, Timer, UserCheck, Users, Video, type LucideIcon } from 'lucide-react';
import type { FitnessOfferIcon } from '../../services/fitness/fitnessPageService';

export const FITNESS_ICONS: Record<FitnessOfferIcon, { label: string; icon: LucideIcon }> = {
  programme: { label: 'Programme', icon: ClipboardList },
  test: { label: 'Test', icon: Timer },
  live: { label: 'Live class', icon: Video },
  coach: { label: 'Coach', icon: UserCheck },
  team: { label: 'Team', icon: Users },
  health: { label: 'Health', icon: HeartPulse },
};
