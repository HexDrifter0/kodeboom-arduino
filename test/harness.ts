// Compiles on the real Wokwi build service (network) and runs the same emulator as the worker, directly.
import { Runner, type RunResult } from '../src/runner';
import { simulate } from '../src/avr-sim';
import type { Level } from '../src/levels';

const runner = new Runner(async (hex, ms) => simulate(hex, ms));

export async function runIno(code: string, check?: string, ms?: number): Promise<RunResult> {
  for (let i = 0; i < 3; i++) {
    const r = await runner.run({ code, check, ms });
    if (r.error?.name !== 'Server') return r;
    await new Promise((res) => setTimeout(res, 3000));
  }
  return runner.run({ code, check, ms });
}

export async function runLevel(level: Level, code: string, stage: 'break' | 'fix'): Promise<RunResult> {
  const st = stage === 'break' ? level.breakIt : level.fixIt;
  return runIno(code, st.check);
}
