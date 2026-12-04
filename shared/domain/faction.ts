// Faction of a member (T-57p), chosen in the settings: the continent offered first in the upload form.
export const FACTIONS = ['alliance', 'horde'] as const
export type Faction = (typeof FACTIONS)[number]
