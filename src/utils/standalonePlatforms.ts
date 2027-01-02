/**
 * Services that a person joins on their own, without choosing an academy. Education is not one of them.
 * The same list is used by the sign-in window and by the account code.
 */
const NAMES: Record<string, string> = {
  'sportech-podcast': 'Sportech Podcast',
  'sportech-shop': 'Sportech Shop',
  'sportech-fitness': 'Sportech Fitness',
};
export const isStandalonePlatform = (platform?: string | null): platform is string => Boolean(platform && Object.hasOwn(NAMES, platform));
export const standalonePlatformName = (platform?: string | null): string => (isStandalonePlatform(platform) && NAMES[platform]) || '';
/** The first of these services in a list, by name; '' when there is none. */
export const firstStandaloneName = (platforms: string[] = []): string => Object.keys(NAMES).filter((id) => platforms.includes(id)).map((id) => NAMES[id])[0] || '';
