import type { HomeAssistant } from './types.js';
import { sameWords } from './day.js';

/**
 * Performance core (concept §12): a card re-renders only when one of the
 * entities it actually watches changed. HA replaces state objects on every
 * change, so a reference comparison is enough and cheap.
 */
export function watchedEntitiesChanged(
  oldHass: HomeAssistant | undefined,
  newHass: HomeAssistant | undefined,
  entityIds: ReadonlySet<string>,
): boolean {
  if (!oldHass || !newHass) return true;
  if (!sameWords(oldHass, newHass)) return true;
  for (const id of entityIds) {
    if (oldHass.states[id] !== newHass.states[id]) return true;
  }
  return false;
}
