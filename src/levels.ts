// The Arduino course. Each level: working code -> break it on purpose -> fix it / build something.
import type { RunResult } from './ino-core';
import { friendly } from './errors';

export interface Stage {
  goal: string;
  check?: string; // C++ expression printed after the learner's setup(); its text lands in result.check
  pass: (r: RunResult, code: string) => boolean;
  win: string;
  nudge?: (r: RunResult, code: string) => Nudge;
  nudges?: string[]; // hint texts (Spanish source; translated in locales/)
}
export type Nudge = { i: number; v?: Record<string, string | number> } | null;
const N = (i: number, v?: Record<string, string | number>): Nudge => ({ i, v });

// ---- code words per language (see the JS course for the idea) ----
// tok() translates Spanish words in code, inputs and expected outputs with the
// current language's map. Checks use the same map, so levels stay solvable.
let CODE: Record<string, string> = {};
let CODE_RE: RegExp | null = null;
export function setCodeMap(map: Record<string, string>): void {
  CODE = map;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  CODE_RE = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${keys.join('|')})(?![\\p{L}\\p{N}_])`, 'gu') : null;
}
export const tok = (s: string): string => (CODE_RE ? s.replace(CODE_RE, (m) => CODE[m] ?? m) : s);

export interface Level {
  id: string;
  n: number;
  title: string;
  tag: string;
  learn: string[];
  starter: string;
  breakIt: Stage;
  fixIt: Stage;
  final?: boolean;
}

const kind = (r: RunResult) => (r.error ? friendly(r.error).kind : null);
const ok = (r: RunResult) => !r.error;
const outs = (r: RunResult) => r.logs.filter((l) => l.level === 'log').map((l) => l.text.trim());
const has = (r: RunResult, t: string) => outs(r).includes(t);
const last = (r: RunResult) => outs(r).at(-1);
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const noComments = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/** ON pulses of a pin: start time and how long it stayed HIGH (ms of board time). */
export const pulses = (r: RunResult, pin: number) => {
  const ev = (r.pins ?? []).filter((p) => p.pin === pin);
  const out: { t: number; d: number }[] = [];
  ev.forEach((e, i) => { if (e.on) out.push({ t: e.t, d: (ev[i + 1]?.t ?? Infinity) - e.t }); });
  return out;
};
const isOn = (r: RunResult, pin: number) => (r.pins ?? []).filter((p) => p.pin === pin).at(-1)?.on === true;
const near = (a: number, b: number, tol = 40) => Math.abs(a - b) <= tol;
const usedPins = (r: RunResult) => new Set((r.pins ?? []).map((p) => p.pin));

const L = (o: Omit<Level, 'n'>) => o;

export const LEVELS: Level[] = [
  L({
    id: 'hola', title: 'Hola, Arduino', tag: 'Serial.println',
    learn: ['Todo sketch de Arduino tiene dos funciones: `setup()` se ejecuta una vez al encender la placa y `loop()` se repite para siempre.', '`Serial.begin(9600)` abre el cable con el ordenador y `Serial.println("hola")` le manda una línea. Arduino es C++: las líneas acaban en `;`.'],
    starter: 'void setup() {\n  Serial.begin(9600);\n  Serial.println("Hola, mundo");\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra las comillas del final de "Hola, mundo" y dale a Ejecutar.',
      pass: (r) => kind(r) === 'unclosed-string',
      win: '¡Primer crash! Ni ha llegado a la placa: el compilador te para antes de subir nada.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que el monitor serie diga exactamente: Hola, Kodeboom',
      pass: (r) => ok(r) && has(r, tok('Hola, Kodeboom')),
      win: 'Tu placa (virtual) habla. Lo mismo, en una de verdad, funciona igual.',
      nudge: (r) => (ok(r) ? N(0) : null),
      nudges: ['Casi. Tiene que salir justo: Hola, Kodeboom'],
    },
  }),
  L({
    id: 'parpadeo', title: 'Blink: el hola mundo de verdad', tag: 'pinMode digitalWrite',
    learn: ['El pin 13 lleva un LED dentro de la placa. `pinMode(13, OUTPUT)` lo prepara y `digitalWrite(13, HIGH)` lo enciende (`LOW` lo apaga).', '`delay(500)` para la placa medio segundo. Encender, esperar, apagar, esperar, dentro de `loop()`: eso es un parpadeo.'],
    starter: 'void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(1000);\n  digitalWrite(13, LOW);\n  delay(1000);\n}\n',
    breakIt: {
      goal: 'Rómpelo: escribe pinmode en minúsculas, en vez de pinMode',
      pass: (r) => kind(r) === 'undefined-var',
      win: 'pinmode y pinMode son dos cosas distintas para el compilador. Las mayúsculas cuentan, siempre.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que el LED parpadee el doble de rápido: medio segundo encendido, medio segundo apagado',
      pass: (r) => { const p = pulses(r, 13); return ok(r) && p.length >= 5 && p.slice(0, 4).every((x, i) => near(x.d, 500) && (i === 0 || near(x.t - p[i - 1].t, 1000))); },
      win: 'Has hecho el primer programa que hace todo el mundo con un Arduino. Ya eres oficialmente de los nuestros.',
      nudge: (r) => { const p = pulses(r, 13); return !ok(r) ? null : !p.length ? N(0) : N(1, { ms: p[0].d === Infinity ? '∞' : p[0].d }); },
      nudges: ['El LED no se enciende nunca. ¿Has puesto pinMode(13, OUTPUT) y digitalWrite(13, HIGH)?', 'Se queda encendido {ms} ms. Tiene que ser 500: delay(500) en los dos.'],
    },
  }),
  L({
    id: 'variables', title: 'Variables y const', tag: 'int const',
    learn: ['`int vidas = 3;` guarda un número entero. Para un pin que no cambia nunca, `const int LED = 13;`: si alguien lo intenta cambiar, el compilador salta.', 'Así, si mueves el LED a otro pin, cambias una línea y no veinte.'],
    starter: 'const int LED = 13;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}\n',
    breakIt: {
      goal: 'Rómpelo: dentro de setup(), antes del pinMode, añade LED = 8;',
      pass: (r) => kind(r) === 'const-assign',
      win: 'const es una promesa. El compilador no te deja romperla, ni sin querer.',
    },
    fixIt: {
      goal: 'Arréglalo: quita esa línea y mueve el LED al pin 8 cambiando solo el const. Tiene que parpadear el 8 y no el 13.',
      pass: (r, c) => ok(r) && pulses(r, 8).length >= 3 && !usedPins(r).has(13) && !/\b8\b/.test(noComments(c).replace(/const\s+int\s+\w+\s*=\s*8\s*;/, '')),
      win: 'Una línea cambiada, todo el programa movido. Para esto sirven las constantes.',
      nudge: (r, c) => (!ok(r) ? null : pulses(r, 8).length < 3 ? N(0) : /\b8\b/.test(noComments(c).replace(/const\s+int\s+\w+\s*=\s*8\s*;/, '')) ? N(1) : null),
      nudges: ['El pin 8 no parpadea. Cambia el valor de const int LED.', 'Funciona, pero usa LED en todo el código y escribe el 8 solo en el const.'],
    },
  }),
  L({
    id: 'tipos', title: 'Números enteros y con decimales', tag: 'int float',
    learn: ['`int` es un entero; `float` lleva decimales. Ojo: `15 / 2` entre enteros da 7, se come los decimales. Para 7.5: `15 / 2.0`.', '`Serial.println(7.5)` saca `7.50`: Arduino escribe los float con dos decimales por defecto.'],
    starter: 'int puntos = 15;\nint partidas = 2;\n\nvoid setup() {\n  Serial.begin(9600);\n  Serial.print("Media: ");\n  Serial.println(puntos / partidas);\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: en setup(), antes del print, añade la línea puntos(2);',
      pass: (r) => kind(r) === 'not-a-function',
      win: 'puntos es un número, no una función. Los paréntesis después de un nombre significan "ejecuta esto".',
    },
    fixIt: {
      goal: 'Arréglalo y guarda la media en una variable float media para que diga: Media: 7.50',
      pass: (r, c) => ok(r) && has(r, tok('Media: 7.50')) && new RegExp(`float\\s+${tok('media')}\\b`).test(noComments(c)),
      win: 'Ya sabes por qué tu media salía 7: entero entre entero, entero.',
      nudge: (r, c) => (!ok(r) ? null : has(r, tok('Media: 7')) || has(r, tok('Media: 7.00')) ? N(0) : !new RegExp(`float\\s+${tok('media')}\\b`).test(noComments(c)) ? N(1) : N(2)),
      nudges: ['Sale 7: la división se hace entre enteros. Divide entre 2.0, o usa (float)puntos / partidas', 'Guárdalo en una variable: float media = ...;', 'Tiene que salir: Media: 7.50'],
    },
  }),
  L({
    id: 'puntoycoma', title: 'El punto y coma', tag: '; print',
    learn: ['En C++ cada instrucción acaba en `;`. Se te olvidará mil veces. A todos.', '`Serial.print` escribe sin saltar de línea y `Serial.println` salta al final. Con varios `print` y un `println` montas una línea a trozos.'],
    starter: 'int vidas = 3;\n\nvoid setup() {\n  Serial.begin(9600);\n  Serial.println(vidas);\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra el ; del final de Serial.begin(9600);',
      pass: (r) => kind(r) === 'missing-semicolon',
      win: 'Fíjate: el error puede salir en la línea de abajo. El compilador se da cuenta cuando ya ha pasado.',
    },
    fixIt: {
      goal: 'Arréglalo y, con print y println, haz que diga exactamente: Vidas: 3 (usando la variable, sin escribir el 3 a mano)',
      pass: (r, c) => ok(r) && has(r, tok('Vidas: 3')) && new RegExp(`print(ln)?\\s*\\(\\s*${tok('vidas')}\\s*\\)`).test(noComments(c)),
      win: 'print + println: así sacan datos todos los proyectos de Arduino.',
      nudge: (r, c) => (!ok(r) ? null : !new RegExp(`print(ln)?\\s*\\(\\s*${tok('vidas')}\\s*\\)`).test(noComments(c)) ? N(0) : N(1, { got: last(r) ?? '' })),
      nudges: ['Usa la variable: Serial.print("Vidas: "); y luego Serial.println(vidas);', 'Sale "{got}". Tiene que salir: Vidas: 3'],
    },
  }),
  L({
    id: 'decisiones', title: 'if y else', tag: 'if else ==',
    learn: ['`if (vidas == 0) { ... } else { ... }` elige un camino. Comparar es `==` (dos iguales); con uno solo asignas.', 'Cada `{` necesita su `}`. Con if, else, setup y loop, se acumulan rápido.'],
    starter: 'int vidas = 0;\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(13, OUTPUT);\n  if (vidas == 0) {\n    Serial.println("Game over");\n  } else {\n    Serial.println("Sigue jugando");\n  }\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra la } que cierra setup() (la de justo antes de void loop)',
      pass: (r) => kind(r) === 'unclosed-brace',
      win: 'Una llave menos y el compilador cree que loop() está dentro de setup(). Por eso el error sale más abajo.',
    },
    fixIt: {
      goal: 'Arréglalo y, además, cuando sea Game over, enciende el LED 13 (y déjalo encendido)',
      pass: (r, c) => ok(r) && has(r, tok('Game over')) && isOn(r, 13) && /\belse\b/.test(noComments(c)),
      win: 'Tu placa ya decide sola. Un if y un LED: así empieza cualquier alarma.',
      nudge: (r) => (!ok(r) ? null : !isOn(r, 13) ? N(0) : null),
      nudges: ['El LED 13 está apagado. Mete digitalWrite(13, HIGH); dentro del if.'],
    },
  }),
  L({
    id: 'bucles', title: 'Bucles for', tag: 'for i++',
    learn: ['`for (int i = 0; i < 3; i++) { ... }` repite lo de dentro 3 veces: empieza en 0, sigue mientras i < 3 y suma 1 cada vuelta.', 'Dentro de `setup()` se hace una vez. Dentro de `loop()`, para siempre.'],
    starter: 'void setup() {\n  Serial.begin(9600);\n  for (int i = 0; i < 3; i++) {\n    Serial.println(i);\n  }\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: borra el ) del final de la línea del for (deja i++ {)',
      pass: (r) => kind(r) === 'unclosed-paren',
      win: 'Paréntesis abierto, compilador perdido. Cuenta siempre los que abres y los que cierras.',
    },
    fixIt: {
      goal: 'Arréglalo y, con el for, haz que el LED 13 parpadee exactamente 3 veces en setup() y luego se quede apagado',
      pass: (r, c) => ok(r) && pulses(r, 13).length === 3 && !isOn(r, 13) && /\bfor\s*\(/.test(noComments(c)),
      win: 'Tres parpadeos y quieto. Ya puedes hacer que tu placa avise de cosas.',
      nudge: (r) => (!ok(r) ? null : N(0, { n: pulses(r, 13).length })),
      nudges: ['El LED se ha encendido {n} veces. Tienen que ser 3: pinMode(13, OUTPUT) y dentro del for HIGH, delay, LOW, delay.'],
    },
  }),
  L({
    id: 'arrays', title: 'Arrays de pines', tag: 'int pines[]',
    learn: ['Un array guarda varios valores: `int pines[] = {2, 3, 4};`. Se leen con `pines[0]`, `pines[1]`... Se empieza a contar en 0.', 'Con un for recorres todos: `for (int i = 0; i < 3; i++) pinMode(pines[i], OUTPUT);`'],
    starter: 'int pines[] = {2, 3, 4};\n\nvoid setup() {\n  Serial.begin(9600);\n  Serial.println(pines[0]);\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: en setup() añade pines = 5;',
      pass: (r) => kind(r) === 'incompatible',
      win: 'Un array no es un número. Cambias sus casillas (pines[0] = 5), no el array entero.',
    },
    fixIt: {
      goal: 'Arréglalo y, con un for sobre el array, enciende los LEDs de los pines 2, 3 y 4 (y déjalos encendidos)',
      pass: (r, c) => ok(r) && [2, 3, 4].every((p) => isOn(r, p)) && /\bfor\s*\(/.test(noComments(c)) && /\[\s*\w+\s*\]/.test(noComments(c).replace(/int\s+\w+\[\]/, '')),
      win: 'Tres LEDs con un bucle. Con diez sería igual de corto.',
      nudge: (r, c) => (!ok(r) ? null : !/\bfor\s*\(/.test(noComments(c)) ? N(1) : N(0, { off: [2, 3, 4].filter((p) => !isOn(r, p)).join(', ') })),
      nudges: ['Estos pines siguen apagados: {off}. Recuerda pinMode(pines[i], OUTPUT) antes de digitalWrite.', 'Hazlo con un for que recorra pines[i].'],
    },
  }),
  L({
    id: 'funciones', title: 'Funciones', tag: 'int f(int x)',
    learn: ['Una función se escribe `int doble(int x) { return x * 2; }`: tipo que devuelve, nombre, lo que recibe. Si no devuelve nada, `void`.', 'Al llamarla le pasas lo que pide: `doble(21)`. Ni más ni menos.'],
    starter: 'int doble(int x) {\n  return x * 2;\n}\n\nvoid setup() {\n  Serial.begin(9600);\n  Serial.println(doble(21));\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: llama a doble() sin nada dentro de los paréntesis',
      pass: (r) => kind(r) === 'wrong-args',
      win: 'doble pide un número y no le has dado ninguno. El compilador lleva la cuenta por ti.',
    },
    fixIt: {
      goal: 'Arréglalo y escribe otra función int triple(int x) que devuelva x por 3. La comprobaré yo con triple(7).',
      check: 'triple(7)',
      pass: (r) => ok(r) && r.check === '21',
      win: 'Funciones propias. Ya puedes dejar de copiar y pegar el mismo trozo diez veces.',
      nudge: (r) => (r.checkError ? N(0) : ok(r) ? N(1, { got: String(r.check) }) : null),
      nudges: ['No encuentro triple. Escríbela fuera de setup(): int triple(int x) { return x * 3; }', 'triple(7) da {got}. Tiene que dar 21.'],
    },
  }),
  L({
    id: 'serial', title: 'Serial en binario', tag: 'print(x, BIN)',
    learn: ['`Serial` tiene más trucos: `Serial.print(5, BIN)` escribe 101, el 5 en binario. Con `HEX` lo escribe en hexadecimal.', 'Así hablan los registros de la placa por dentro: puros unos y ceros.'],
    starter: 'void setup() {\n  Serial.begin(9600);\n  Serial.println(5, BIN);\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: escribe Serial.printn en vez de Serial.println',
      pass: (r) => kind(r) === 'undefined-member',
      win: 'Serial no tiene printn. Fíjate que el compilador hasta te sugiere el bueno.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que saque el 10 en binario y debajo el 255 en hexadecimal (1010 y FF)',
      pass: (r, c) => ok(r) && same(outs(r).slice(-2), ['1010', 'FF']) && /\bBIN\b/.test(c) && /\bHEX\b/.test(c),
      win: '255 es FF: el valor máximo de un byte. Lo vas a ver muchísimo.',
      nudge: (r, c) => (!ok(r) ? null : !/\bBIN\b/.test(c) || !/\bHEX\b/.test(c) ? N(0) : N(1, { got: outs(r).join(' / ') })),
      nudges: ['Usa Serial.println(10, BIN); y Serial.println(255, HEX); en vez de escribirlo a mano.', 'Sale "{got}". Tiene que salir 1010 y debajo FF.'],
    },
  }),
  L({
    id: 'semaforo', title: 'Semáforo', tag: 'secuencias',
    learn: ['Un semáforo es una secuencia: verde, ámbar, rojo, y vuelta a empezar. Cada luz es un pin y cada espera un `delay`.', 'Una variable solo se crea una vez. Para cambiarla después, sin tipo delante: `espera = 300;`'],
    starter: 'const int ROJO = 2;\nconst int AMBAR = 3;\nconst int VERDE = 4;\n\nvoid setup() {\n  pinMode(ROJO, OUTPUT);\n  pinMode(AMBAR, OUTPUT);\n  pinMode(VERDE, OUTPUT);\n  int espera = 1000;\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: justo debajo de int espera = 1000; añade int espera = 300;',
      pass: (r) => kind(r) === 'already-defined',
      win: 'Dos variables con el mismo nombre en el mismo sitio. El compilador no sabría a cuál te refieres.',
    },
    fixIt: {
      goal: 'Arréglalo y monta el semáforo en loop(): verde 1 segundo, ámbar medio segundo, rojo 1 segundo (solo una luz a la vez)',
      pass: (r) => {
        if (!ok(r)) return false;
        const v = pulses(r, 4), a = pulses(r, 3), o = pulses(r, 2);
        return v.length >= 2 && a.length >= 2 && o.length >= 2 && near(v[0].d, 1000) && near(a[0].d, 500) && near(o[0].d, 1000) && v[0].t < a[0].t && a[0].t < o[0].t && o[0].t < v[1].t;
      },
      win: 'Un semáforo de verdad. Cambia los delays y tienes el de tu calle.',
      nudge: (r) => (!ok(r) ? null : N(0)),
      nudges: ['Orden: VERDE HIGH, delay(1000), VERDE LOW; AMBAR HIGH, delay(500), AMBAR LOW; ROJO HIGH, delay(1000), ROJO LOW. Todo dentro de loop().'],
    },
  }),
  L({
    id: 'vueltas', title: 'setup, loop y la memoria', tag: 'loop() global',
    learn: ['Sin `loop()` (o sin `setup()`) el sketch ni compila, aunque estén vacías. El enlazador las busca sí o sí.', 'Una variable creada fuera de las funciones (global) recuerda su valor entre vueltas de `loop()`. Una creada dentro empieza de cero cada vuelta.'],
    starter: 'int vueltas = 0;\n\nvoid setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  vueltas++;\n  delay(1000);\n}\n',
    breakIt: {
      goal: 'Rómpelo: cambia el nombre de loop por bucle (void bucle())',
      pass: (r) => kind(r) === 'missing-setup',
      win: 'Arduino busca loop() por su nombre exacto. Si no está, no hay programa.',
    },
    fixIt: {
      goal: 'Arréglalo y haz que en cada vuelta saque el número de vuelta (1, 2, 3...), pero solo hasta 5. Después, silencio.',
      pass: (r) => ok(r) && same(outs(r), ['1', '2', '3', '4', '5']),
      win: 'loop() da vueltas para siempre, pero tú decides qué pasa en cada una.',
      nudge: (r) => (!ok(r) ? null : N(0, { got: outs(r).slice(0, 8).join(', ') })),
      nudges: ['Sale: {got}. Tienen que salir 1 a 5. Imprime vueltas con un if (vueltas <= 5).'],
    },
  }),
  L({
    id: 'proyecto', title: 'Proyecto: SOS en Morse', tag: 'todo junto', final: true,
    learn: ['Proyecto final: el LED 13 pide socorro en Morse. S es tres destellos cortos, O tres largos. SOS: corto corto corto, largo largo largo, corto corto corto.', 'Escribe funciones `punto()` y `raya()` y úsalas. Tiempos: punto 200 ms encendido, raya 600 ms, y 200 ms apagado entre destellos.'],
    starter: 'const int LED = 13;\n\nvoid punto() {\n  digitalWrite(LED, HIGH);\n  delay(200);\n  digitalWrite(LED, LOW);\n  delay(200);\n}\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n  punto();\n}\n\nvoid loop() {\n}\n',
    breakIt: {
      goal: 'Rómpelo: en setup(), llama a raya(); antes de que exista',
      pass: (r) => kind(r) === 'undefined-var',
      win: 'raya() todavía no existe. Ahora te toca escribirla.',
    },
    fixIt: {
      goal: 'Escribe raya() y haz que setup() saque SOS por el Serial y lo destelle una vez: 3 puntos, 3 rayas, 3 puntos',
      pass: (r, c) => {
        const p = pulses(r, 13);
        const want = [200, 200, 200, 600, 600, 600, 200, 200, 200];
        return ok(r) && has(r, 'SOS') && p.length === 9 && p.every((x, i) => near(x.d, want[i], 60)) && new RegExp(`void\\s+${tok('raya')}\\s*\\(`).test(noComments(c));
      },
      win: 'SOS en Morse con un Arduino. Ya sabes encender cosas, esperar, repetir y decidir. Lo demás son sensores.',
      nudge: (r) => (!ok(r) ? null : !has(r, 'SOS') ? N(0) : N(1, { got: pulses(r, 13).map((x) => (x.d < 400 ? '·' : '—')).join('') })),
      nudges: ['Falta sacar SOS por el Serial: Serial.println("SOS");', 'El LED hace {got}. Tiene que hacer ···———···'],
    },
  }),
].map((l, i) => ({ ...l, n: i + 1 }));

export interface LevelText {
  title: string;
  tag: string;
  learn: string[];
  breakGoal: string;
  breakWin: string;
  fixGoal: string;
  fixWin: string;
  breakNudges?: string[];
  fixNudges?: string[];
}
export type LevelsPack = Record<string, LevelText>;

export function textOf(l: Level): LevelText {
  return {
    title: l.title, tag: l.tag, learn: l.learn,
    breakGoal: l.breakIt.goal, breakWin: l.breakIt.win, fixGoal: l.fixIt.goal, fixWin: l.fixIt.win,
    ...(l.breakIt.nudges ? { breakNudges: l.breakIt.nudges } : {}),
    ...(l.fixIt.nudges ? { fixNudges: l.fixIt.nudges } : {}),
  };
}

export function localizeLevels(pack: LevelsPack | null, code: Record<string, string>): Level[] {
  setCodeMap(code);
  return LEVELS.map((l) => {
    const t = pack?.[l.id] ?? textOf(l);
    const st = (s: Stage, goal: string, win: string, nudges?: string[]): Stage => ({
      ...s, goal, win, check: s.check && tok(s.check), nudges: nudges ?? s.nudges,
    });
    return {
      ...l, title: t.title, tag: t.tag, learn: t.learn, starter: tok(l.starter),
      breakIt: st(l.breakIt, t.breakGoal, t.breakWin, t.breakNudges),
      fixIt: st(l.fixIt, t.fixGoal, t.fixWin, t.fixNudges),
    };
  });
}

export function nudgeText(st: Stage, n: Nudge): string | null {
  if (!n) return null;
  const s = st.nudges?.[n.i];
  return s ? s.replace(/\{(\w+)\}/g, (m, k: string) => (n.v && k in n.v ? String(n.v[k]) : m)) : null;
}
