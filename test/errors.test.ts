import { describe, expect, it } from 'vitest';
import { friendly, RULES, ES_ERRORS } from '../src/errors';
import { parseSerial, request, sketchFor } from '../src/ino-core';
import { Runner } from '../src/runner';
import { simulate } from '../src/avr-sim';
import { runIno } from './harness';

const S = (b: string, pre = '') => `${pre}void setup() {\n  Serial.begin(9600);\n${b}\n}\n\nvoid loop() {\n}\n`;
// Real sketches -> the friendly kind they must map to (real avr-gcc / arduino-cli messages).
const SNIPPETS: [string, string][] = [
  ['void setup() {\n}\n', 'missing-setup'],
  ['void loop() {\n}\n', 'missing-setup'],
  [S('  Serial.println("hola);'), 'unclosed-string'],
  [S('  Serial.println(1)'), 'missing-semicolon'],
  ['void setup() {\n  if (true) {\n}\n\nvoid loop() {\n}\n', 'unclosed-brace'],
  [S('  for (int i = 0; i < 3; i++ {\n  }'), 'unclosed-paren'],
  [S('  Serial.println(1 + );'), 'syntax'],
  [S('  Serial.println(vidas);'), 'undefined-var'],
  [S('  pinmode(13, OUTPUT);'), 'undefined-var'],
  [S('  digitalWrite(13, high);'), 'undefined-var'],
  [S('  Serial.printn(1);'), 'undefined-member'],
  [S('  Serial.println(d());', 'int d(int a) { return a; }\n'), 'wrong-args'],
  [S('  Serial.println(d(1, 2));', 'int d(int a) { return a; }\n'), 'wrong-args'],
  [S('  int x = 1;\n  int x = 2;'), 'already-defined'],
  [S('  const int x = 1;\n  x = 2;'), 'const-assign'],
  [S('  int p = 1;\n  p(2);'), 'not-a-function'],
  [S('  int a[3];\n  a = 5;'), 'incompatible'],
  [S('  while (true) {\n    Serial.println("spam spam spam");\n  }'), 'output'],
];

describe('friendly errors with the real compiler', () => {
  for (const [code, kind] of SNIPPETS) {
    it(`${kind}: ${code.split('\n').find((l) => l.startsWith('  ') && !l.includes('begin')) ?? code.split('\n')[0]}`, async () => {
      const r = await runIno(code);
      expect(r.error, code).toBeDefined();
      expect(friendly(r.error!).kind, r.error!.message).toBe(kind);
    });
  }
  it('every rule has Spanish text, and placeholders get filled', async () => {
    for (const r of RULES) expect(ES_ERRORS[r.kind], r.kind).toBeTruthy();
    const f = friendly((await runIno(S('  Serial.println(vidas);'))).error!);
    expect(f.title).toContain('vidas');
    expect(f.title).not.toMatch(/\{\w+\}/);
    const g = friendly((await runIno(S('  Serial.printn(1);'))).error!);
    expect(g.title).toContain('Serial');
    expect(g.hint).toContain('print');
    expect(friendly((await runIno('void setup() {\n}\n')).error!).title).toContain('loop()');
  });
  it('compile errors carry the learner line', async () => {
    const r = await runIno(S('  Serial.println(1);\n  Serial.println(y);'));
    expect(r.error!.line).toBe(4);
  });
  it('server trouble is its own friendly error, not the learner\'s fault', async () => {
    const emu = async (hex: string, ms: number) => simulate(hex, ms);
    const down = new Runner(emu, (async () => new Response('busy', { status: 503 })) as typeof fetch);
    expect(friendly((await down.run({ code: S('') })).error!).kind).toBe('server');
    const off = new Runner(emu, (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch);
    expect(friendly((await off.run({ code: S('') })).error!).kind).toBe('server');
  });
  it('a hung emulator is a timeout', async () => {
    const stuck = new Runner(async () => ({ error: { name: 'Timeout', message: 'emulator took too long' } }));
    expect(friendly((await stuck.run({ code: S('') })).error!).kind).toBe('timeout');
  });
});

describe('runner + emulator', () => {
  it('checks can call the learner functions, and their output stays out', async () => {
    const r = await runIno(S('  Serial.println("una vez");', 'int doble(int n) { return n * 2; }\n'), 'doble(21)');
    expect(r.check).toBe('42');
    expect(r.logs.map((l) => l.text)).toEqual(['una vez']);
  });
  it('a check that names something missing is a checkError, not a learner crash', async () => {
    const r = await runIno(S('  Serial.println(1);'), 'doble(21)');
    expect(r.error).toBeUndefined();
    expect(r.checkError).toBeTruthy();
  });
  it('accents, print() without newline and loop() output come through; pins are recorded with board time', async () => {
    const r = await runIno('void setup() {\n  Serial.begin(9600);\n  pinMode(13, OUTPUT);\n  Serial.print("a");\n  Serial.println("é ñ");\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(300);\n  digitalWrite(13, LOW);\n  delay(300);\n}\n');
    expect(r.logs.map((l) => l.text)).toEqual(['aé ñ']);
    const on = r.pins!.filter((p) => p.pin === 13 && p.on);
    expect(on.length).toBeGreaterThanOrEqual(9);
    expect(Math.abs(on[1].t - on[0].t - 600)).toBeLessThan(10);
  });
  it('the check marker cannot be faked from learner output', async () => {
    const r = await runIno(S('  Serial.println("KBCHECK:41");', 'int uno() { return 1; }\n'), 'uno()');
    expect(r.check).toBe('1');
    expect(parseSerial('KBCHECK:42\r\n', false, true, 'abc').check).toBeUndefined();
  });
  it('the learner setup() is renamed only when there is a check, and only the sketch is sent', () => {
    expect(sketchFor('void setup() {}\n')).toBe('void setup() {}\n');
    expect(sketchFor('void setup(void) {}\n', '1', 'n')).toContain('void kbUserSetup()');
    expect(Object.keys(JSON.parse(request('x', undefined))).sort()).toEqual(['board', 'sketch']);
  });
  it('too-long code never leaves the page', async () => {
    let called = false;
    const spy = new Runner(async (h, ms) => simulate(h, ms), (async () => { called = true; return new Response('{}'); }) as typeof fetch);
    const r = await spy.run({ code: 'x'.repeat(20001) });
    expect(called).toBe(false);
    expect(r.error).toBeDefined();
  });
});

describe('limits', () => {
  it('an oversized build reply is refused as a server error', async () => {
    const big = new Runner(async (h, ms) => simulate(h, ms), (async () => new Response('x'.repeat(1_000_001))) as typeof fetch);
    const r = await big.run({ code: 'void setup() {}\nvoid loop() {}\n' });
    expect(r.error?.name).toBe('Server');
  });
});
