import { HUB_KEY_STAGES, hubKeyStage, keyStageLabel } from '../../core/curriculum/hubKeyStage';
import { getProfile } from '../../utils/profile.js';

// Shared key stage helpers live in `core/curriculum` (#1171).
export { hubKeyStage, keyStageLabel };

/** What this device knows: the year is kept in its own storage. */
export const learnerKeyStage = () => hubKeyStage(getProfile() as Parameters<typeof hubKeyStage>[0]);

export const KEY_STAGES = HUB_KEY_STAGES;
