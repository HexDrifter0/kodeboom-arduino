import { describe, expect, it, afterAll } from 'vitest';
import { LEVELS, localizeLevels, setCodeMap, textOf, tok } from '../src/levels';
import { ES_ERRORS, RULES } from '../src/errors';
import { PACKS } from '../src/locales';
import { LOCALES } from '../src/i18n';
import { runLevel } from './harness';
import { CASES } from './cases';

// Every UI language: same keys as Spanish, same {placeholders}, and every level still
// solvable once its code words are translated (solutions go through the same map).
const ph = (x: string) => (x.match(/\{\w+\}/g) ?? []).sort().join();
for (const { id } of LOCALES) {
  describe(`locale ${id}`, () => {
    const pk = PACKS[id];
    it('has every UI key with the same placeholders', () => {
      const es = PACKS.es.ui as Record<string, unknown>;
      const ui = pk.ui as Record<string, unknown>;
      for (const [k, v] of Object.entries(es)) {
        expect(ui[k], `${id}.ui.${k}`).toBeTruthy();
        if (typeof v === 'string') expect(ph(ui[k] as string), `${id}.ui.${k}`).toBe(ph(v));
      }
    });
    it('has every error text with the same placeholders', () => {
      for (const kind of [...RULES.map((r) => r.kind), 'unknown']) {
        for (const [k, v] of Object.entries(ES_ERRORS[kind])) {
          expect(pk.errors[kind]?.[k], `${id}.errors.${kind}.${k}`).toBeTruthy();
          expect(ph(pk.errors[kind][k]), `${id}.errors.${kind}.${k}`).toBe(ph(v));
        }
      }
    });
    it('has text for every level, nudges included', () => {
      if (!pk.levels) return;
      for (const l of LEVELS) {
        const es = textOf(l);
        const t = pk.levels[l.id];
        expect(t, `${id} ${l.id}`).toBeTruthy();
        expect(t.learn.length, `${id} ${l.id} learn`).toBe(es.learn.length);
        for (const k of ['breakNudges', 'fixNudges'] as const) {
          expect(t[k]?.length ?? 0, `${id} ${l.id} ${k}`).toBe(es[k]?.length ?? 0);
          es[k]?.forEach((n, i) => expect(ph(t[k]![i]), `${id} ${l.id} ${k}[${i}]`).toBe(ph(n)));
        }
        for (const k of ['title', 'tag', 'breakGoal', 'breakWin', 'fixGoal', 'fixWin'] as const) expect(t[k], `${id} ${l.id} ${k}`).toBeTruthy();
      }
    });
    if (id === 'es') return;
    for (const l0 of LEVELS) {
      it(`${l0.id}: starter runs, solutions pass in ${id}`, async () => {
        const l = localizeLevels(pk.levels, pk.code).find((x) => x.id === l0.id)!;
        const r0 = await runLevel(l, l.starter, 'break');
        expect(r0.error, `${id} ${l.id} starter ${JSON.stringify(r0.error)}`).toBeUndefined();
        if (!l.final) expect(l.breakIt.pass(r0, l.starter)).toBe(false);
        const { broken, fixed, wrong } = CASES[l.id];
        if (broken) {
          const r = await runLevel(l, tok(broken), 'break');
          expect(l.breakIt.pass(r, tok(broken)), `${id} ${l.id} brk ${JSON.stringify(r)}`).toBe(true);
        }
        const rf = await runLevel(l, tok(fixed), 'fix');
        expect(l.fixIt.pass(rf, tok(fixed)), `${id} ${l.id} fix ${JSON.stringify(rf)}`).toBe(true);
        if (wrong) {
          const rw = await runLevel(l, tok(wrong), 'fix');
          expect(l.fixIt.pass(rw, tok(wrong)), `${id} ${l.id} wrong`).toBe(false);
        }
      }, 60_000);
    }
    afterAll(() => setCodeMap({}));
  });
}
