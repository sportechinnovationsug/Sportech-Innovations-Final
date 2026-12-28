import { useAuth } from '../context/AuthContext';
import { hasPlatformAdminAccess } from '../utils/rbac';

/**
 * Who may see anything of Sportech Fitness. Until the opening (piece F17c): its administrators only.
 * The database has its own rule for this, private.can_see_fitness(); change both together.
 */
export function useCanOpenFitness(): boolean {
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
