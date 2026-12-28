import { useAuth } from '../context/AuthContext';
import { hasPlatformAdminAccess } from '../utils/rbac';

/**
 * Sportech Fitness is open for everyone (piece F17c). With false, only its administrators find
 * Fitness in every menu, page and answer; private.can_see_fitness() decides the same for the data.
 */
export const FITNESS_IS_OPEN: boolean = true;

/** Looks after Fitness: sees the admin links and the preview tools. */
export function useIsFitnessAdmin(): boolean {
  const { user, profile, isAdmin, isSuperAdmin, isEducator } = useAuth();
  return hasPlatformAdminAccess(
    {
      uid: user?.uid, email: user?.email, emailVerified: user?.emailVerified, role: profile?.role, adminTier: profile?.adminTier,
      status: profile?.status, assignedPlatforms: profile?.assignedPlatforms, assignedServices: profile?.assignedServices,
      isAdminFlag: isAdmin, isSuperAdminFlag: isSuperAdmin, isEducatorFlag: isEducator,
    },
    'sportech-fitness'
  );
}

/** Who may see anything of Sportech Fitness. */
export function useCanOpenFitness(): boolean {
  return useIsFitnessAdmin() || FITNESS_IS_OPEN;
}
