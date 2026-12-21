// Removes the worker's storage, network and script-loading APIs before any learner
// code runs: shadowing them as parameters isn't enough (self.indexedDB still works).
// Deletes them along the whole prototype chain and pins undefined on self.
export const LOCKED = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker', 'navigator'] as const;
export function lockWorkerGlobals(g: object = globalThis): void {
  for (const name of LOCKED) {
    for (let o: object | null = g; o; o = Object.getPrototypeOf(o)) {
      try { delete (o as Record<string, unknown>)[name]; } catch { /* non-configurable */ }
    }
    try { Object.defineProperty(g, name, { value: undefined, writable: false, configurable: false }); } catch { /* ignore */ }
  }
}
