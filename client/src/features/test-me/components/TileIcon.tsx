/**
 * Moved into the kit (#981). This was the third copy of the same component — the Worksheet
 * Builder, this screen and the Roulette each had one, and each shipped its own `[data-tone]`
 * block that leaked out of its CSS module and quietly coloured the other two. Kept here as a
 * re-export so this feature's imports do not all have to change in the same breath.
 */
export { TileIcon } from '../../../ui/TileIcon/TileIcon';
export type { Tone } from '../../../ui/subjectTone';
