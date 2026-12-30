/** Builds every drawing off the main thread, so the page never stutters while they are made. */
import { readCity, type CityData } from './city';
import { DRAWN, type FormName } from './index';
import type { FormData } from './strokes';
import { drawWord } from './word';

export interface WorkerRequest {
  readonly city: ArrayBuffer;
  readonly word: ArrayBuffer;
  readonly unitsPerMetre: number;
}
export type WorkerReply =
  | { readonly kind: 'city'; readonly city: CityData }
  | { readonly kind: 'form'; readonly name: FormName; readonly form: FormData }
  | { readonly kind: 'error'; readonly message: string };

const reply = (message: WorkerReply, transfer: Transferable[]): void => self.postMessage(message, { transfer });

self.addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    const city = readCity(data.city, data.unitsPerMetre);
    reply({ kind: 'city', city }, [city.form.a.buffer, city.form.b.buffer, city.reach.buffer, city.water.buffer, city.waterIndex.buffer, city.shore.buffer, city.shoreDepth.buffer]);
    const send = (name: FormName, form: FormData): void => reply({ kind: 'form', name, form }, [form.a.buffer, form.b.buffer]);
    send('word', drawWord(data.word));
    for (const [name, draw] of Object.entries(DRAWN)) send(name as FormName, draw());
  } catch (error) {
    reply({ kind: 'error', message: error instanceof Error ? error.message : String(error) }, []);
  }
});
