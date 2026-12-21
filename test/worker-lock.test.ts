import { describe, expect, it } from 'vitest';
import { lockWorkerGlobals, LOCKED } from '../src/worker-lock';

describe('worker lock', () => {
  it('removes storage/network/script APIs from the object and its prototypes', () => {
    class Scope { get indexedDB() { return 'db'; } importScripts() { return 'x'; } }
    const g = Object.create(Scope.prototype) as Record<string, unknown>;
    g.fetch = () => 'net';
    lockWorkerGlobals(g);
    for (const k of LOCKED) expect(g[k], k).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(Scope.prototype, 'indexedDB')).toBeUndefined();
    expect(() => { g.fetch = 1; }).toThrow();
  });
});
