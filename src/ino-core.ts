// Arduino: the sketch is compiled by Wokwi's public Arduino build service (arduino-cli, board Uno)
// and the .hex runs here, in an AVR emulator (avr8js) inside a locked Worker. This file builds the
// request (learner sketch with setup() renamed + a hidden setup() that runs the check) and parses replies.
import type { RawError } from './errors';

export interface LogLine {
  level: 'log' | 'error';
  text: string;
}
/** A digital pin change at a virtual time (ms since reset). */
export interface PinEvent {
  pin: number;
  t: number;
  on: boolean;
}
export interface RunResult {
  logs: LogLine[];
  error?: RawError;
  check?: unknown;
  checkError?: string;
  pins?: PinEvent[];
}
export interface BuildReply {
  stdout?: string;
  stderr?: string;
  hex?: string;
}

export const BUILD_API = 'https://hexi.wokwi.com/build';
export const MAX_CODE = 20000;
export const MAX_LINES = 400;
export const SIM_MS = 6000; // virtual time each run gets
export const SERIAL_CAP = 3000; // chars of Serial output before we call it a flood

/** The learner's setup() becomes kbUserSetup(); a hidden setup() calls it, then prints the check behind a nonce. */
export function sketchFor(code: string, check?: string, nonce = ''): string {
  const src = code.slice(0, MAX_CODE);
  if (!check) return src;
  const renamed = src.replace(/\bvoid\s+setup\s*\(\s*(?:void\s*)?\)/, 'void kbUserSetup()');
  return `${renamed}\n#line 9000 "kodeboom-check"\nvoid setup() {\n  kbUserSetup();\n  Serial.begin(9600);\n  Serial.print("\\nKBCHECK${nonce}:");\n  Serial.println(${check});\n  Serial.flush();\n}\n`;
}

export const request = (code: string, check?: string, nonce = '') => JSON.stringify({ sketch: sketchFor(code, check, nonce), board: 'uno' });

/** First gcc / linker error of the learner sketch (or of the hidden check) -> structured error. */
export function parseBuild(r: BuildReply, hasCheck: boolean): { error?: RawError; checkError?: string; logs: LogLine[] } {
  if (r.hex) return { logs: [] };
  const err = (r.stderr ?? '').split('\n');
  const mine = err.map((l) => l.match(/^\/sketch\/sketch\.ino:(\d+):\d+: (?:fatal )?error: (.*)$/)).find(Boolean);
  const chk = err.map((l) => l.match(/^kodeboom-check:\d+:\d+: (?:fatal )?error: (.*)$/)).find(Boolean);
  if (mine) {
    const e = { name: 'CompileError', message: mine[2], line: Number(mine[1]) };
    return { error: e, logs: [{ level: 'error', text: `sketch.ino:${e.line}: error: ${e.message}` }] };
  }
  if (chk && hasCheck) return { checkError: chk[1], logs: [] };
  const ld = err.find((l) => /undefined reference to `(setup|loop|kbUserSetup)'/.test(l));
  if (ld) {
    const fn = ld.match(/`(\w+)'/)![1].replace('kbUserSetup', 'setup');
    return { error: { name: 'CompileError', message: `undefined reference to \`${fn}'` }, logs: [{ level: 'error', text: ld.trim() }] };
  }
  const any = err.find((l) => /error/.test(l))?.trim() || 'build failed';
  return { error: { name: 'CompileError', message: any }, logs: [{ level: 'error', text: any }] };
}

/** Serial text from the emulator -> log lines and the check value. */
export function parseSerial(serial: string, flooded: boolean, hasCheck: boolean, nonce = ''): Pick<RunResult, 'logs' | 'check' | 'error'> {
  const CHK = `KBCHECK${nonce}:`;
  const res: Pick<RunResult, 'logs' | 'check' | 'error'> = { logs: [] };
  const lines = serial.replace(/\r/g, '').split('\n');
  if (lines.at(-1) === '') lines.pop();
  for (const raw of lines) {
    const c = raw.indexOf(CHK);
    if (c >= 0) {
      if (hasCheck) res.check = raw.slice(c + CHK.length);
      if (c > 0) res.logs.push({ level: 'log', text: raw.slice(0, c) });
      continue;
    }
    if (res.logs.length < MAX_LINES) res.logs.push({ level: 'log', text: raw });
  }
  // the hidden setup() prints one "\n" before the check line
  if (hasCheck && 'check' in res && res.logs.at(-1)?.text === '') res.logs.pop();
  if (res.logs.length >= MAX_LINES) res.logs.push({ level: 'error', text: '… (too many lines, stopping here)' });
  if (flooded) res.error = { name: 'Output', message: 'too much serial output' };
  return res;
}
