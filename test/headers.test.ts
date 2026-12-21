import { describe, expect, it } from 'vitest';
import h from '../public/_headers?raw';

const blocks = h.split(/\n(?=\/)/);
const main = blocks.find((b) => b.startsWith('/*'))!;
const csp = main.match(/Content-Security-Policy: (.+)/)![1];

describe('_headers', () => {
  it('main CSP is strict, no unsafe, no eval; workers only from self', () => {
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe');
  });
  it('the only outside host is the Arduino build service, over https', () => {
    const connect = csp.match(/connect-src ([^;]+)/)![1].trim();
    expect(connect).toBe('https://hexi.wokwi.com');
    expect(csp.match(/https?:\/\/[^\s;]+/g)).toEqual(['https://hexi.wokwi.com']);
    expect(csp).toContain("worker-src 'self';");
  });
  it('core security headers, and no referrer goes to the build service', () => {
    for (const k of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Permissions-Policy', 'X-Frame-Options']) expect(main).toContain(k);
    expect(main).toContain('Referrer-Policy: no-referrer');
  });
  it('the emulator worker has no network at all', () => {
    const w = blocks.find((b) => b.startsWith('/exec-worker.js'))!;
    const wc = w.match(/Content-Security-Policy: (.+)/)![1];
    expect(wc).toContain("default-src 'none'");
    expect(wc).not.toMatch(/connect-src|unsafe|https?:/);
  });
});
