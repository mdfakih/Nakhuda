import { clamp, mix, smoothstep } from '../gl/math';
import { SHEET_RATIO, type SheetPose } from '../gl/sheets';
import type { Screen } from './room';
import { STAGE_COUNT, type Frame } from './score';

const VISIBLE_AHEAD = 3.4;
/** Shares of the room that the near sheet fills. The ones behind it look over its top edge. */
const FILL = { width: 0.97, height: 0.9 } as const;

/** On a narrow screen the introduction to the stages makes way for the drawings after the first one. */
export const introductionGone = (page: number): number => smoothstep(0.25, 0.5, page);

/**
 * Seven sheets hang one behind the other and the viewer flies through them. The near one curls away as it
 * passes the lens. Returned far to near, the order they have to be painted in.
 */
export function poseSheets(frame: Pick<Frame, 'page' | 'pages' | 'pour'>, { width, height, wide, rooms }: Screen): SheetPose[] {
  if (frame.pages < 0.01 || frame.pour >= 1) return [];
  const { left, right, bottom } = rooms.sheets;
  const top = mix(rooms.sheets.top, rooms.sheetsAlone.top, introductionGone(frame.page));
  const sheet = Math.min((right - left) * FILL.width, (bottom - top) * FILL.height * SHEET_RATIO);
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2 + (bottom - top) * 0.02];
  const lens = height * 1.25;
  const poses: SheetPose[] = [];
  for (let i = STAGE_COUNT - 1; i >= 0; i--) {
    const distance = i - frame.page;
    if (distance < -0.98 || distance > VISIBLE_AHEAD) continue;
    const passing = clamp(-distance);
    const behind = Math.max(0, distance);
    const side = wide || i % 2 ? 1 : -0.35;
    poses.push({
      index: i,
      x: cx + behind * width * 0.05 + passing ** 1.6 * width * 0.42 * side,
      y: cy - behind * height * 0.055 + passing ** 2 * height * 0.12,
      z: passing > 0 ? passing ** 1.35 * lens * 0.86 : -behind * lens * 0.42 - (1 - frame.pages) * lens * 1.5,
      width: sheet,
      turn: [0.02 * behind + passing * 0.16, -0.12 * Math.min(1, behind) - passing * 0.85, 0.012 * behind * side - passing * 0.1],
      curl: mix(0, 0.1, Math.min(1, behind)) + passing * 0.95,
      alpha: frame.pages * (1 - smoothstep(2.4, VISIBLE_AHEAD, distance)) * (1 - smoothstep(0.72, 0.97, passing)),
      pour: i === STAGE_COUNT - 1 ? frame.pour : 0,
    });
  }
  return poses;
}
