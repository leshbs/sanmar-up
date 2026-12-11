import { STANDARD_RULESET } from '@sanmar/shared';

/** Local prototype board; the width and cell size must remain in sync. */
export const BOARD_COLUMNS = 10;
export const BOARD_WIDTH_WORLD_PX = BOARD_COLUMNS * STANDARD_RULESET.config.cellSizeWorldPx;
export const VIEWPORT_HEIGHT_WORLD_PX = 600;
