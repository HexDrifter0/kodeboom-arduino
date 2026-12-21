// Page side: compile on Wokwi's Arduino build service, then emulate the .hex in a local Worker
// (killed if it ever takes too long). Returns Serial lines, pin changes and errors.
import { BUILD_API, MAX_CODE, parseBuild, parseSerial, request, SIM_MS, type BuildReply, type LogLine, type RunResult } from './ino-core';
import type { SimResult } from './avr-sim';
export type { LogLine, RunResult } from './ino-core';

export interface RunOpts {
  code: string;
  check?: string;
  ms?: number;
  onLog?: (l: LogLine) => void;
}
export type RunnerState = 'loading' | 'ready' | 'busy' | 'failed';

/** Runs a hex and gives back the emulator result (a Worker in the page; direct in the tests). */
export type Emulator = (hex: string, ms: number) => Promise<SimResult | { error: { name: string; message: string } }>;

const nonce = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('');
const GAP_MS = 1500;
const MAX_REPLY = 1_000_000; // a Uno hex is ~90 kB; errors are a few kB // be nice to a free public build service

const WORKER_URL = import.meta.env.DEV ? '/src/exec-worker.ts' : '/exec-worker.js';

export const workerEmulator = (timeoutMs = 15000): Emulator => (hex, ms) =>
  new Promise((resolve) => {
    const w = new Worker(WORKER_URL, { type: 'module', name: 'kodeboom-arduino' });
    const timer = setTimeout(() => {
      w.terminate();
      resolve({ error: { name: 'Timeout', message: 'emulator took too long' } });
    }, timeoutMs);
    w.onmessage = (ev: MessageEvent) => {
      const m = ev.data as { type: string };
      if (m.type === 'ready') w.postMessage({ type: 'run', hex, ms });
      else if (m.type === 'done') {
        clearTimeout(timer);
        w.terminate();
        resolve(m as unknown as SimResult);
      }
    };
    w.onerror = (e) => {
      e.preventDefault();
      clearTimeout(timer);
      w.terminate();
      resolve({ error: { name: 'Exception', message: e.message || 'emulator crashed' } });
    };
  });

export class Runner {
  private last = 0;
  onState: (s: RunnerState) => void = () => {};
  constructor(
    private readonly emulate: Emulator = workerEmulator(),
    private readonly fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}

  async warm(): Promise<void> {
    this.onState('ready');
  }

  async run(opts: RunOpts): Promise<RunResult> {
    if (opts.code.length > MAX_CODE) return { logs: [], error: { name: 'CompileError', message: 'kodeboom: code too long' } };
    const wait = this.last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.last = Date.now();
    this.onState('busy');
    const n = nonce();
    let res: RunResult;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const resp = await this.fetcher(BUILD_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: request(opts.code, opts.check, n),
        signal: ctl.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const body = await resp.text();
      if (body.length > MAX_REPLY) throw new Error('reply too big');
      const reply = JSON.parse(body) as BuildReply;
      const b = parseBuild(reply, !!opts.check);
      if (!reply.hex) res = { logs: b.logs, error: b.error, checkError: b.checkError };
      else {
        const sim = await this.emulate(String(reply.hex), opts.ms ?? SIM_MS);
        res = 'error' in sim ? { logs: [], error: sim.error } : { ...parseSerial(sim.serial, sim.flooded, !!opts.check, n), pins: sim.pins };
      }
    } catch (e) {
      res = { logs: [], error: { name: 'Server', message: (e as Error).message || 'network error' } };
    } finally {
      clearTimeout(timer);
    }
    for (const l of res.logs) opts.onLog?.(l);
    this.onState('ready');
    return res;
  }
}
