// Broken / fixed / wrong solutions per level (Spanish source), shared by the level and locale tests.
import { LEVELS } from '../src/levels';

const S = (id: string) => LEVELS.find((l) => l.id === id)!.starter;
const sub = (id: string, a: string, b: string) => { const s = S(id); if (!s.includes(a)) throw new Error(`${id}: ${a}`); return s.replace(a, b); };
const BLINK = (pin: string, on: number, off = on) => `  digitalWrite(${pin}, HIGH);\n  delay(${on});\n  digitalWrite(${pin}, LOW);\n  delay(${off});\n`;
const RAYA = 'void raya() {\n  digitalWrite(LED, HIGH);\n  delay(600);\n  digitalWrite(LED, LOW);\n  delay(200);\n}\n\n';

export const CASES: Record<string, { broken: string; fixed: string; wrong?: string }> = {
  hola: { broken: sub('hola', 'mundo"', 'mundo'), fixed: sub('hola', 'Hola, mundo', 'Hola, Kodeboom'), wrong: sub('hola', 'Hola, mundo', 'Hola Kodeboom') },
  parpadeo: { broken: sub('parpadeo', 'pinMode', 'pinmode'), fixed: S('parpadeo').replace(/1000/g, '500'), wrong: S('parpadeo').replace('1000', '500') },
  variables: {
    broken: sub('variables', '  pinMode', '  LED = 8;\n  pinMode'),
    fixed: sub('variables', 'LED = 13', 'LED = 8'),
    wrong: sub('variables', 'pinMode(LED, OUTPUT);', 'pinMode(8, OUTPUT);').replace(/digitalWrite\(LED/g, 'digitalWrite(8'),
  },
  tipos: {
    broken: sub('tipos', '  Serial.print(', '  puntos(2);\n  Serial.print('),
    fixed: sub('tipos', '  Serial.print("Media: ");\n  Serial.println(puntos / partidas);', '  float media = puntos / 2.0;\n  Serial.print("Media: ");\n  Serial.println(media);'),
    wrong: sub('tipos', '  Serial.print("Media: ");\n  Serial.println(puntos / partidas);', '  float media = puntos / partidas;\n  Serial.print("Media: ");\n  Serial.println(media);'),
  },
  puntoycoma: {
    broken: sub('puntoycoma', 'begin(9600);', 'begin(9600)'),
    fixed: sub('puntoycoma', '  Serial.println(vidas);', '  Serial.print("Vidas: ");\n  Serial.println(vidas);'),
    wrong: sub('puntoycoma', '  Serial.println(vidas);', '  Serial.println("Vidas: 3");'),
  },
  decisiones: {
    broken: sub('decisiones', '  }\n}\n\nvoid loop', '  }\n\nvoid loop'),
    fixed: sub('decisiones', '    Serial.println("Game over");', '    Serial.println("Game over");\n    digitalWrite(13, HIGH);'),
    wrong: S('decisiones'),
  },
  bucles: {
    broken: sub('bucles', 'i++) {', 'i++ {'),
    fixed: sub('bucles', '  Serial.begin(9600);\n  for (int i = 0; i < 3; i++) {\n    Serial.println(i);', `  pinMode(13, OUTPUT);\n  for (int i = 0; i < 3; i++) {\n${BLINK('13', 200).replace(/^/gm, '  ').trimEnd()}`),
    wrong: sub('bucles', '  Serial.begin(9600);\n  for (int i = 0; i < 3; i++) {\n    Serial.println(i);', `  pinMode(13, OUTPUT);\n  for (int i = 0; i <= 3; i++) {\n${BLINK('13', 200).replace(/^/gm, '  ').trimEnd()}`),
  },
  arrays: {
    broken: sub('arrays', '  Serial.println', '  pines = 5;\n  Serial.println'),
    fixed: sub('arrays', '  Serial.println(pines[0]);', '  for (int i = 0; i < 3; i++) {\n    pinMode(pines[i], OUTPUT);\n    digitalWrite(pines[i], HIGH);\n  }'),
    wrong: sub('arrays', '  Serial.println(pines[0]);', '  for (int i = 0; i < 3; i++) {\n    digitalWrite(pines[i], HIGH);\n  }'),
  },
  funciones: {
    broken: sub('funciones', 'doble(21)', 'doble()'),
    fixed: sub('funciones', 'void setup', 'int triple(int x) {\n  return x * 3;\n}\n\nvoid setup'),
    wrong: sub('funciones', 'void setup', 'int triple(int x) {\n  return x + 3;\n}\n\nvoid setup'),
  },
  serial: {
    broken: sub('serial', 'println', 'printn'),
    fixed: sub('serial', '  Serial.println(5, BIN);', '  Serial.println(10, BIN);\n  Serial.println(255, HEX);'),
    wrong: sub('serial', '  Serial.println(5, BIN);', '  Serial.println("1010");\n  Serial.println("FF");'),
  },
  semaforo: {
    broken: sub('semaforo', '  int espera = 1000;', '  int espera = 1000;\n  int espera = 300;'),
    fixed: sub('semaforo', 'void loop() {\n', `void loop() {\n${BLINK('VERDE', 1000, 0)}${BLINK('AMBAR', 500, 0)}${BLINK('ROJO', 1000, 0)}`).replace(/  delay\(0\);\n/g, ''),
    wrong: sub('semaforo', 'void loop() {\n', `void loop() {\n${BLINK('ROJO', 1000, 0)}${BLINK('AMBAR', 500, 0)}${BLINK('VERDE', 1000, 0)}`).replace(/  delay\(0\);\n/g, ''),
  },
  vueltas: {
    broken: sub('vueltas', 'void loop()', 'void bucle()'),
    fixed: sub('vueltas', '  vueltas++;\n', '  vueltas++;\n  if (vueltas <= 5) {\n    Serial.println(vueltas);\n  }\n').replace('delay(1000)', 'delay(500)'),
    wrong: sub('vueltas', '  vueltas++;\n', '  vueltas++;\n  Serial.println(vueltas);\n').replace('delay(1000)', 'delay(500)'),
  },
  proyecto: {
    broken: sub('proyecto', '  punto();\n}', '  raya();\n  punto();\n}'),
    fixed: sub('proyecto', 'void setup', `${RAYA}void setup`).replace('  punto();\n}', '  Serial.println("SOS");\n  punto();\n  punto();\n  punto();\n  raya();\n  raya();\n  raya();\n  punto();\n  punto();\n  punto();\n}'),
    wrong: sub('proyecto', 'void setup', `${RAYA}void setup`).replace('  punto();\n}', '  Serial.println("SOS");\n  punto();\n  punto();\n  punto();\n  raya();\n  raya();\n  punto();\n  punto();\n  punto();\n}'),
  },
};
