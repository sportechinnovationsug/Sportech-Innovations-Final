import { useAuth } from '../context/AuthContext';
import { hasPlatformAdminAccess } from '../utils/rbac';

/**
 * The opening of Sportech Fitness (piece F17c): change this to true, together with the rules in the
 * database (private.can_see_fitness() and who may read the Fitness page). Until then only its
 * administrators find Fitness, in every menu, page and answer.
 */
export const FITNESS_IS_OPEN: boolean = false;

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
