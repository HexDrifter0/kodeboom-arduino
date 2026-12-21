# Kodeboom Arduino

**Aprende Arduino rompiéndolo.** 13 niveles + un SOS en Morse como proyecto final. Sketches de verdad (compilador real de Arduino) en una placa Uno simulada en el navegador: sin comprar placa y sin instalar nada, con los errores explicados de colega a colega. Gratis, sin cuentas.

Live: https://kodeboom-arduino.pages.dev · Roadmap: https://kodeboom.pages.dev

Every level has two steps:

1. **Rómpelo 💥:** you get a working sketch and a challenge to break it in a specific way. The real avr-gcc error is caught and explained "de colega a colega", with the raw message next to it.
2. **Arréglalo 🔧:** you fix it and hit a goal that is checked automatically: Serial output, the timing of the LEDs on the pins (read from the emulator in board time), or a hidden C++ expression that calls your functions.

Levels: `Serial.println`, Blink (`pinMode`/`digitalWrite`/`delay`), `const`, int vs float, the semicolon, `if`/`else`, `for`, arrays of pins, functions, `Serial.print(x, BIN/HEX)`, a traffic light, `loop()` and globals, and the final project **SOS in Morse** with `punto()` and `raya()`.

## How it works

Two halves:

- **Compile:** the sketch goes to Wokwi's Arduino build service (`hexi.wokwi.com/build`, arduino-cli for the Uno, the one the Wokwi simulator uses). It returns the `.hex` or the compiler errors. Only the sketch is sent: no cookies, no referrer, nothing about you. Runs are throttled to one every 1.5 s. The UI says where the code goes under the Run button.
- **Run:** the `.hex` runs **here**, in [avr8js](https://github.com/wokwi/avr8js) (MIT, an ATmega328P emulator) inside a Worker with no network, for 6 s of board time (about 1.3 s real). Serial goes to the console; pins 2 to 13 light up the LED row, replayed in real time.

Details in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

```bash
bun install
bun run dev
bun run check            # typecheck + tests (real Arduino compiler, needs internet) + build
```

## UI polish checklist (also the prompt for any AI touching the UI)

Keep every change inside these rules:

- No layout shift: reserve space for async content (console, status, fonts).
- Touch targets at least 44×44 px.
- Tabular numbers for counters, XP and line numbers.
- Line length around 65ch for reading text.
- No widows: `text-wrap: balance` on headings, `pretty` on paragraphs.
- Motion: ease-out, small stagger, interruptible (CSS transitions, no JS-locked animations), and off with `prefers-reduced-motion`.
- Clear affordance: buttons look pressable, visible focus ring.
- Skeleton/loading states instead of blank areas while the engine loads.
- Good empty and completed states (empty console, level done, course done).
- Progressive disclosure: hints and raw errors after the friendly line, not before.
- Safe area insets on notched phones.
- Tinted neutrals (no pure grey), themes written in OKLCH.
- Colour 60-30-10: 60% neutral paper, 30% ink/surfaces, 10% accent.
- One accent per language site (Arduino: teal, `--accent`), used in at most 3 places: the main CTA (Run), progress, and the active level. Neutrals are tinted toward it.
- Blur test: blur the screenshot; the CTA and the active level must still be the first things you see.

AI helpers: answer tersely, send minimal diffs, and don't change behaviour you weren't asked to change.

## Languages

Español, English, Português (BR), Français, Deutsch, Italiano. Add `?lang=en` (or pt, fr, de, it) to force one.

## License

MIT. Arduino is a trademark of Arduino SA and Wokwi belongs to its owners; this project is not affiliated with either. avr8js is MIT (Uri Shaked). Part of Kodeboom by HexDrifter.
