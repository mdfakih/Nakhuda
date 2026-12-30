import { clamp } from '../gl/math';

const ON_TIME = 1 / 60;
const LATE = 1 / 46;
/** Phones that save their battery draw 30 frames a second, and no change of ours makes them faster. */
const CAPPED = 1 / 27;
/** Slower than this is no pleasure to watch. */
const HOPELESS = 1 / 19;
/** So many seconds of that, and the still page is the better one. A computer that is only busy with something else gets by with less. */
const BEYOND_DOUBT = 3.5;
/** No frame counts for more than this, because the computer may have been asleep. A second of better frames makes up for four. */
const MOST_FOR_ONE = 1;
const MADE_UP = 4;
/** A single long wait says little about the frames to come, so no frame counts for more than this in the average. */
const LONGEST = 0.25;
/** The same for the patience below: a hold-up of a few frames is not a slow device. */
const HOLD_UP = 0.1;
/** After a longer gap the computer was asleep, not slow. */
const ASLEEP = 2;
/** Seconds of late frames before pixels are taken away. Frames that come in time wear them off. */
const PATIENCE = 0.55;
/** Seconds to wait after a change before judging it. */
const TRIAL = 0.9;
/** Seconds without one late frame after which the pixels come back. A computer that was only busy for a while passes this, a weak one seldom. */
const RECOVERED = 5;
/** Seconds over which frames are averaged. */
const MEMORY = 0.25;
/** Fewer pixels have to make frames at least this much shorter to be worth the loss of sharpness. */
const WORTHWHILE = 0.88;
/** A screen shows a frame every 17 or every 33 milliseconds and nothing in between, so one step may not be enough to tell. */
const STEPS_BEFORE_GIVING_UP = 2;
/** After that, frames have to become this much longer before it is worth another attempt. */
const MUCH_WORSE = 1.5;
const [LARGEST_STEP, SMALLEST_STEP] = [0.5, 0.84];

/** `by`: what the width and height of the canvas are to be multiplied with. */
export type Advice = { readonly kind: 'lower'; readonly by: number } | { readonly kind: 'restore' };

/** Decides when the canvas should have fewer pixels, and when a device is too slow for the moving page. */
export class FrameWatch {
  /** Seconds beyond which a frame counts as late. */
  #limit = LATE;
  #late = 0;
  #mean = 0;
  /** The mean before the first change, and before the latest. */
  #first = 0;
  #before = 0;
  #trial = 0;
  #steps = 0;
  /** Seconds of hopeless frames, less what better ones made up for. */
  #dire = 0;
  /** Seconds on time since pixels were taken away. */
  #calm = 0;
  /** Whether there are pixels to give back. That is tried once: a weak device would stumble over it again and again. */
  #owing: 'nothing' | 'pixels' | 'no more' = 'nothing';

  /** Fed with every frame, also those of an idle page. True once they were too long for too long, whatever was tried meanwhile. */
  isHopeless(seconds: number): boolean {
    this.#dire = seconds > HOPELESS ? this.#dire + Math.min(seconds, MOST_FOR_ONE) : Math.max(0, this.#dire - seconds * MADE_UP);
    return this.#dire > BEYOND_DOUBT;
  }

  /** Fed while the page is busy. `canLower`: false once the canvas has as few pixels as make sense. */
  next(seconds: number, canLower: boolean): Advice | null {
    if (seconds > ASLEEP) return null;
    const frame = Math.min(seconds, LONGEST);
    this.#mean = this.#mean ? this.#mean + (frame - this.#mean) * (1 - Math.exp(-frame / MEMORY)) : frame;
    if (this.#trial > 0) {
      this.#trial -= frame;
      return this.#trial > 0 ? null : this.#judge(canLower);
    }
    if (this.#hasRecovered(frame)) return this.#giveBack();
    this.#late = frame > this.#limit ? this.#late + Math.min(frame, HOLD_UP) : Math.max(0, this.#late - frame / 2);
    if (this.#late < PATIENCE) return null;
    return canLower ? this.#lower() : this.#settle();
  }

  #hasRecovered(frame: number): boolean {
    this.#calm = frame > LATE ? 0 : this.#calm + frame;
    // That episode is over. The next one is measured by itself.
    if (this.#calm > TRIAL) this.#first = 0;
    return this.#owing === 'pixels' && this.#calm > RECOVERED;
  }

  #giveBack(): Advice {
    [this.#owing, this.#late, this.#first, this.#steps] = ['no more', 0, 0, 0];
    return { kind: 'restore' };
  }

  #lower(): Advice {
    this.#first ||= this.#mean;
    this.#before = this.#mean;
    [this.#late, this.#calm] = [0, 0];
    if (this.#owing === 'nothing') this.#owing = 'pixels';
    this.#steps += 1;
    this.#trial = TRIAL;
    // Where the pixels are what takes the time, this lands on the right number at once.
    return { kind: 'lower', by: clamp(Math.sqrt(ON_TIME / this.#mean), LARGEST_STEP, SMALLEST_STEP) };
  }

  #judge(canLower: boolean): Advice | null {
    if (this.#mean <= this.#before * WORTHWHILE) {
      this.#steps = 0;
      return null;
    }
    const goOn = this.#mean < CAPPED ? this.#steps < STEPS_BEFORE_GIVING_UP : canLower;
    return goOn ? this.#lower() : this.#settle();
  }

  /** Nothing is left to try. */
  #settle(): Advice | null {
    const inVain = this.#first > 0 && this.#mean > this.#first * WORTHWHILE;
    this.#limit = Math.max(HOPELESS, this.#mean * MUCH_WORSE);
    [this.#late, this.#first, this.#steps] = [0, 0, 0];
    return inVain ? this.#giveBack() : null;
  }
}
