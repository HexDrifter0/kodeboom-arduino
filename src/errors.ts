// Friendly "colega" error engine for Arduino: maps real avr-gcc / linker errors and emulator results to a friendly line + hint.
// The real error is always shown too (small), so people learn to read it.

export interface RawError {
  name: string;
  message: string;
  line?: number;
}

export interface FriendlyError {
  kind: string;
  title: string;
  hint: string;
  real: string;
  line?: number;
}

type M = RegExpMatchArray | null;
interface Rule {
  kind: string;
  test: (e: RawError) => RegExpMatchArray | boolean | null;
  vars?: (m: M, e: RawError) => Record<string, string>;
}

export interface ErrText {
  title: string;
  hint: string;
  [variant: string]: string;
}
export type ErrPack = Record<string, ErrText>;

// Spanish is the source. Other languages come in through setErrorPack().
export const ES_ERRORS: ErrPack = {
  timeout: { title: 'El simulador se ha atascado y lo he parado.', hint: 'Raro en Arduino, pero pasa. Deshaz lo último y prueba otra vez.' },
  output: { title: 'Tu placa está escupiendo texto por el Serial sin parar. He cortado la manguera.', hint: 'Seguramente un bucle que no acaba nunca con un Serial.println dentro. ¿Cambia la variable de la condición?' },
  server: { title: 'El servicio que compila Arduino no contesta ahora mismo. No es culpa de tu código.', hint: 'Espera unos segundos y dale otra vez. Si sigue igual, revisa tu conexión.' },
  'too-long': { title: 'Ese sketch es larguísimo. Aquí el máximo son 20.000 caracteres.', hint: 'Quita lo que no uses. Para aprender, sketches cortos.' },
  'missing-setup': { title: 'Falta {fn}(). Todo sketch de Arduino necesita setup() y loop(), aunque estén vacías.', hint: 'setup() se ejecuta una vez al encender; loop() se repite para siempre. Escribe void {fn}() { }' },
  'unclosed-string': { title: 'Te has dejado unas comillas abiertas. Un texto empieza con " y acaba con ".', hint: 'Busca el texto de esa línea y cierra las comillas.' },
  'missing-semicolon': { title: 'Falta un punto y coma. En Arduino (que es C++) casi cada línea acaba en ;', hint: 'Mira el final de la línea marcada o la de justo antes y pon el ;' },
  'unclosed-brace': { title: 'Queda una llave { sin cerrar.', hint: 'Cada { necesita su }. Cuenta las de setup, loop, el if y el for. (El compilador a veces se queja de la función de abajo: el fallo suele estar justo encima.)' },
  'unclosed-paren': { title: 'Has abierto un paréntesis y no lo cierras.', hint: 'Cada ( necesita su ). Mira el final de la línea marcada.' },
  syntax: { title: 'El compilador no entiende cómo está escrita esa línea.', hint: 'Suele ser algo que sobra o falta: un paréntesis, una llave, un valor después de un +. El mensaje de abajo dice qué esperaba.' },
  'undefined-var': { title: 'Estás usando {name}, pero no existe (o no lo has escrito igual).', hint: 'En Arduino las mayúsculas cuentan: pinMode, no pinmode; HIGH, no high. Y una variable creada dentro de unas llaves solo vive ahí dentro.' },
  'undefined-member': { title: '{cls} no tiene nada que se llame {name}.', hint: 'Mira cómo se escribe, letra a letra.{did}' },
  'wrong-args': { title: 'A {fn}() no le estás pasando lo que pide ({what}).', hint: 'Mira cuántos valores pide la función y pásale todos, en orden.' },
  'already-defined': { title: 'Ya tienes una variable que se llama {name}. No puedes crearla dos veces.', hint: 'Para cambiarla, quita el tipo de delante: {name} = ...;' },
  'const-assign': { title: '{name} es const: no se puede cambiar después de darle valor.', hint: 'Esa es la gracia de const: los pines no se mueven. Si de verdad tiene que cambiar, quita el const.' },
  'not-a-function': { title: '{name} no es una función, no se puede llamar con ().', hint: 'Mira si te sobran los paréntesis o si te has equivocado de nombre.' },
  incompatible: { title: 'Tipos que no encajan: {what}.', hint: 'Mira qué tipo pide ese sitio y qué le estás dando.' },
  'no-loop-return': { title: 'La función promete devolver algo y hay un camino en el que no devuelve nada.', hint: 'Añade un return al final. Si no tiene que devolver nada, usa void.' },
  exception: { title: 'El simulador ha fallado: "{msg}".', hint: 'Esto no debería pasar. Recarga la página y prueba otra vez.' },
  unknown: { title: 'Algo raro ha pasado y ni yo sé muy bien qué. Pasa hasta en las mejores familias.', hint: 'Deshaz lo último que cambiaste y prueba otra vez.' },
};

let TEXT: ErrPack = ES_ERRORS;
export function setErrorPack(p: ErrPack): void {
  TEXT = p;
}
const fillT = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (x, k: string) => v[k] ?? x);
const g1 = (k: string) => (m: M) => ({ [k]: m?.[1] ?? '' });
const comp = (re: RegExp) => (e: RawError) => (e.name === 'CompileError' ? e.message.match(re) : null);

export const RULES: Rule[] = [
  { kind: 'timeout', test: (e) => e.name === 'Timeout' },
  { kind: 'output', test: (e) => e.name === 'Output' },
  { kind: 'server', test: (e) => e.name === 'Server' },
  { kind: 'too-long', test: comp(/^kodeboom: code too long/) },
  { kind: 'missing-setup', test: comp(/undefined reference to `(setup|loop)'/), vars: (m) => ({ fn: m?.[1] ?? '' }) },
  { kind: 'unclosed-string', test: comp(/missing terminating " character/) },
  { kind: 'missing-semicolon', test: comp(/expected ';' before|expected ',' or ';' before/) },
  { kind: 'unclosed-brace', test: comp(/expected '\}' at end of input|a function-definition is not allowed here/) },
  { kind: 'unclosed-paren', test: comp(/expected '\)' before/) },
  { kind: 'undefined-var', test: comp(/'(\w+)' was not declared in this scope/), vars: g1('name') },
  { kind: 'undefined-member', test: comp(/'class (\w+)' has no member named '(\w+)'(?:; did you mean '(\w+)'\?)?/), vars: (m) => ({ cls: m?.[1] === 'HardwareSerial' ? 'Serial' : m?.[1] ?? '', name: m?.[2] ?? '', did: m?.[3] ? ` ¿Querías decir ${m[3]}?` : '' }) },
  { kind: 'wrong-args', test: comp(/too (few|many) arguments to function '(?:[\w ]+ )?(\w+)\(/), vars: (m) => ({ fn: m?.[2] ?? '', what: m?.[1] === 'few' ? 'faltan valores' : 'sobran valores' }) },
  { kind: 'already-defined', test: comp(/redeclaration of '(?:[\w ]+ )?(\w+)'|conflicting declaration '(?:[\w ]+ )?(\w+)'/), vars: (m) => ({ name: m?.[1] ?? m?.[2] ?? '' }) },
  { kind: 'const-assign', test: comp(/assignment of read-only variable '(\w+)'/), vars: g1('name') },
  { kind: 'not-a-function', test: comp(/'(\w+)' cannot be used as a function/), vars: g1('name') },
  { kind: 'incompatible', test: comp(/(incompatible types in assignment of .*|invalid conversion from .*|cannot convert .*)$/), vars: (m) => ({ what: m?.[1] ?? '' }) },
  { kind: 'syntax', test: (e) => e.name === 'CompileError' && /expected|stray|before/.test(e.message) },
  { kind: 'exception', test: (e) => (e.name === 'Exception' ? e.message.match(/^(.*)$/s) : null), vars: (m) => ({ msg: (m?.[1] ?? '').split('\n')[0] }) },
];

export function friendly(e: RawError): FriendlyError {
  const real = e.name === 'Timeout' ? 'timeout' : e.message || e.name;
  for (const r of RULES) {
    const res = r.test(e);
    if (res) {
      const mm = typeof res === 'object' ? res : null;
      const v = r.vars?.(mm, e) ?? {};
      const t = TEXT[r.kind] ?? ES_ERRORS[r.kind];
      return { kind: r.kind, title: fillT(t.title, v), hint: fillT(t.hint, v), real, line: e.line };
    }
  }
  const u = TEXT.unknown ?? ES_ERRORS.unknown;
  return { kind: 'unknown', title: u.title, hint: u.hint, real, line: e.line };
}
