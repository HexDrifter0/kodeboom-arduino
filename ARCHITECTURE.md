# Architecture

## Files

- `src/ino-core.ts`: `sketchFor()` / `request()` build the request for Wokwi's build service: the learner sketch (capped at 20 000 chars). When a stage has a check, the learner's `setup()` is renamed `kbUserSetup()` and a hidden `setup()` is appended (after `#line 9000 "kodeboom-check"`, so its errors are told apart) that calls it and prints the check behind a random nonce (`KBCHECK<nonce>:`). `parseBuild()` turns gcc / linker output into `CompileError` with the learner's line, or `checkError` when the check names something missing. `parseSerial()` turns Serial text into log lines (max 400) and the check value.
- `src/avr-sim.ts`: `simulate(hex, ms)` loads the Intel HEX into an ATmega328P (avr8js: CPU, timers 0/1/2, USART0, ports B and D) and runs it for `ms` of board time at 16 MHz. Serial is capped at 3 000 chars (more is reported as an `Output` error: the endless `println` loop). Pin changes on D2..D13 are recorded with their board time (max 2 000).
- `src/exec-worker.ts`: the Worker. Removes network, storage and script-loading APIs (`worker-lock.ts`) before anything, checks the hex (hex characters only, max 200 kB) and runs `simulate`.
- `src/runner.ts`: page side. `fetch` to `https://hexi.wokwi.com/build` with `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, 45 s abort, at most one build every 1.5 s. Network / HTTP errors become `Server` ("not your code's fault"). Then a fresh Worker per run, killed after 15 s (`Timeout`).
- `src/levels.ts`: the 13 levels; checks read Serial (`outs`), pins (`pulses`, `isOn`) or the check value. `src/errors.ts`: real avr-gcc messages -> friendly text.
- `src/main.ts`: the shared Kodeboom UI plus the LED row (`showPins`), which replays the pin events in real time, or just shows the final state with `prefers-reduced-motion`.

## Why a build service

avr-gcc + the Arduino core is ~150 MB of native tools; there is no maintained browser build. Wokwi's public build endpoint is what the Wokwi simulator itself uses; it has open CORS (`access-control-allow-origin: *`). It is not a documented public API, so if it goes away or rate-limits us, the course shows the `Server` error and the fix is to swap `BUILD_API` (same request shape as arduino-cli), nothing else changes. Running the code needs nothing outside: avr8js is ~60 kB and runs locally.

## Security model

| Layer | What it does |
| --- | --- |
| Compile | Runs on Wokwi's side. Only the sketch is sent: no cookies, no referrer (request and site header), no IDs, no analytics. The UI says so. |
| Run | The `.hex` is machine code for an emulated 8-bit AVR, not JavaScript: it can only touch the emulated registers. It still runs in a Worker with network/storage/importScripts removed and its own CSP (`default-src 'none'; script-src 'self'`), killed after 15 s. The hex is validated (charset, size) before loading. |
| Page | Output is rendered with `textContent` only. Page CSP: `default-src 'none'`, `script-src 'self'`, `connect-src https://hexi.wokwi.com` and nothing else, `worker-src 'self'`, no `unsafe-*`, `frame-ancestors 'none'`. |
| Checks | The check line is behind a per-run random nonce, so printing `KBCHECK:...` from the sketch can't fake a pass. Pin checks read the emulator, not anything the sketch prints. |
| Limits | 20k chars of code (refused before any request), 3 000 chars of Serial, 400 lines shown, 2 000 pin events, 6 s board time, 1 build / 1.5 s. |

`test/headers.test.ts` fails CI if the CSP loosens, gets a second outside host, or the worker gets network; `test/errors.test.ts` checks the mapping on real compiler output, server-down and emulator-hang handling, the nonce, pin timing and the code cap; `test/worker-lock.test.ts` checks the lock.

## Tests

The tests call the real build service (the friendly errors must match real messages) and run the same emulator directly. CI needs network; the harness retries a `Server` error up to 3 times.

## Simplify pass

2026-12-21, ChatGPT (free tier, different AI from the coder): "No changes recommended."

## Pre-release security review

2026-12-21, ChatGPT (free tier), 12 points:

| # | Point | Result | Note |
| --- | --- | --- | --- |
| 1 | Secrets | PASS | None; gitleaks in CI. |
| 2 | Headers/CSP | PASS* | Flagged the worker's `script-src 'self'` and the dev CSP. The worker must load its own script; it has no `connect-src` (falls back to `'none'`). Dev CSP is never deployed. Pinned by `headers.test.ts`. |
| 3 | CORS | PASS* | Flagged Wokwi's wildcard CORS. That is their server; we send no credentials, so nothing of the learner's is exposed by it. |
| 4 | Rate limits | PASS* | Client-side 1.5 s gap only. No backend of ours; a proxy would cost money (zero-budget rule). Wokwi's limits apply. |
| 5 | Upload limits | **FIXED** | Build reply had no size cap before parsing. Now read as text and refused over 1 MB (`Server` error), with a test. Code is capped at 20k chars before sending. |
| 6 | Deps | PASS | avr8js pinned (0.21.1, MIT); `bun audit`. |
| 7 | Debug off | PASS | No sourcemaps, no debug code. |
| 8 | Private files | PASS | Static build only. |
| 9 | Sandbox / input | **FIXED** | Worker now ignores malformed messages and only accepts a positive integer `ms` (max 10 000); hex is still charset- and size-checked, the Worker is locked and killed after 15 s. |
| 10 | XSS | PASS | `textContent` only. |
| 11 | Storage/privacy | PASS | Only the sketch is sent, no cookies or referrer; disclosed in the UI. |
| 12 | CI security | PASS* | Same as every Kodeboom repo: `contents: read`, SHA-pinned actions, no secrets, `pull_request` only. |

\* flagged, accepted with the reason given.
