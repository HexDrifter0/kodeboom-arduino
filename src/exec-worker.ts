// Arduino emulator worker: runs a compiled .hex in avr8js. It needs no network at all, so the
// worker's network, storage and script-loading APIs are removed before the first run.
import { simulate } from './avr-sim';
import { lockWorkerGlobals } from './worker-lock';

lockWorkerGlobals();
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
const MAX_HEX = 200_000; // an Uno has 32 KB of flash: its .hex is ~90 KB at most

self.addEventListener('message', (ev: MessageEvent) => {
  const m = ev.data as { type: string; hex: string; ms?: number };
  if (!m || m.type !== 'run' || typeof m.hex !== 'string') return;
  const hex = String(m.hex);
  if (hex.length > MAX_HEX || !/^[:0-9A-Fa-f\r\n]*$/.test(hex)) {
    post({ type: 'done', error: { name: 'Exception', message: 'kodeboom: bad hex' } });
    return;
  }
  post({ type: 'start' });
  try {
    const ms = Number.isInteger(m.ms) && m.ms! > 0 ? Math.min(m.ms!, 10_000) : 6000;
    post({ type: 'done', ...simulate(hex, ms) });
  } catch (e) {
    post({ type: 'done', error: { name: 'Exception', message: String((e as Error)?.message ?? e) } });
  }
});
post({ type: 'ready' });
