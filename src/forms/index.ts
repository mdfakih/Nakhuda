import { drawEnclave, drawOrion } from './blocks';
import { drawSea, drawSurvey } from './ground';
import { drawPassage } from './passage';
import type { FormData } from './strokes';
import { drawBoat, drawHull } from './vessel';

export const FORM_NAMES = ['city', 'word', 'boat', 'hull', 'passage', 'orion', 'enclave', 'survey', 'sea'] as const;
export type FormName = (typeof FORM_NAMES)[number];

/** Forms that need no download. */
export const DRAWN: Readonly<Record<Exclude<FormName, 'city' | 'word'>, () => FormData>> = {
  boat: drawBoat,
  hull: drawHull,
  passage: drawPassage,
  orion: drawOrion,
  enclave: drawEnclave,
  survey: drawSurvey,
  sea: drawSea,
};
