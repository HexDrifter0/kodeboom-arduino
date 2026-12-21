import { describe, expect, it } from 'vitest';
import { LEVELS, nudgeText } from '../src/levels';
import { friendly } from '../src/errors';
import { runLevel } from './harness';

import { CASES } from './cases';

describe('every level', () => {
  it('has a case and unique ids, 13 levels, last is final', () => {
    expect(LEVELS.length).toBe(13);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(13);
    expect(LEVELS.at(-1)!.final).toBe(true);
    LEVELS.forEach((l, i) => expect(l.n).toBe(i + 1));
    for (const l of LEVELS) expect(CASES[l.id], l.id).toBeDefined();
  });

  for (const l of LEVELS) {
    describe(l.id, () => {
      it('starter runs clean and does not already pass the break stage', async () => {
        const r = await runLevel(l, l.starter, 'break');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r, l.starter)).toBe(false);
      });
      it('starter does not already pass the fix stage', async () => {
        const r = await runLevel(l, l.starter, 'fix');
        expect(l.fixIt.pass(r, l.starter)).toBe(false);
      });
      {
        it('the break edit breaks it the expected way', async () => {
          const c = CASES[l.id].broken;
          const r = await runLevel(l, c, 'break');
          expect(r.error, 'should error').toBeDefined();
          expect(l.breakIt.pass(r, c), friendly(r.error!).kind + ' ' + r.error!.message).toBe(true);
          expect(friendly(r.error!).kind).not.toBe('unknown');
        });
      }
      it('a correct fix passes', async () => {
        const c = CASES[l.id].fixed;
        const r = await runLevel(l, c, 'fix');
        expect(r.error, JSON.stringify(r.error)).toBeUndefined();
        expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(true);
      });
      if (CASES[l.id].wrong) {
        it('a wrong/hardcoded fix does not pass, and gets a nudge', async () => {
          const c = CASES[l.id].wrong!;
          const r = await runLevel(l, c, 'fix');
          expect(l.fixIt.pass(r, c), JSON.stringify(r)).toBe(false);
          if (!r.error && l.fixIt.nudge) expect(nudgeText(l.fixIt, l.fixIt.nudge(r, c))).toBeTruthy();
        });
      }
    });
  }

});
