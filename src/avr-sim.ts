// Runs an Arduino Uno .hex in avr8js (MIT) for a fixed slice of virtual time.
// Pure and synchronous: called from the locked worker (and from the tests).
import { CPU, avrInstruction, AVRTimer, timer0Config, timer1Config, timer2Config, AVRUSART, usart0Config, AVRIOPort, portBConfig, portDConfig, PinState } from 'avr8js';
import { SERIAL_CAP, SIM_MS, type PinEvent } from './ino-core';

const HZ = 16e6;
const MAX_EVENTS = 2000;

export function loadHex(hex: string): Uint16Array {
  const prog = new Uint8Array(0x8000);
  for (const line of hex.split('\n')) {
    if (line[0] !== ':' || line.slice(7, 9) !== '00') continue;
    const n = parseInt(line.slice(1, 3), 16);
    const a = parseInt(line.slice(3, 7), 16);
    for (let i = 0; i < n && a + i < prog.length; i++) prog[a + i] = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
  }
  return new Uint16Array(prog.buffer);
}

export interface SimResult {
  serial: string;
  flooded: boolean;
  pins: PinEvent[];
}

export function simulate(hex: string, ms = SIM_MS): SimResult {
  const cpu = new CPU(loadHex(hex));
  new AVRTimer(cpu, timer0Config);
  new AVRTimer(cpu, timer1Config);
  new AVRTimer(cpu, timer2Config);
  const usart = new AVRUSART(cpu, usart0Config, HZ);
  let serial = '';
  let flooded = false;
  usart.onByteTransmit = (b) => {
    if (serial.length < SERIAL_CAP) serial += String.fromCharCode(b);
    else flooded = true;
  };
  const pins: PinEvent[] = [];
  const state = new Map<number, boolean>();
  const watch = (port: AVRIOPort, first: number, count: number, offset: number) =>
    port.addListener(() => {
      for (let bit = offset; bit < offset + count; bit++) {
        const pin = first + bit - offset;
        const on = port.pinState(bit) === PinState.High;
        if ((state.get(pin) ?? false) !== on) {
          state.set(pin, on);
          if (pins.length < MAX_EVENTS) pins.push({ pin, t: Math.round(cpu.cycles / (HZ / 1000)), on });
        }
      }
    });
  watch(new AVRIOPort(cpu, portDConfig), 2, 6, 2); // D2..D7 = PD2..PD7 (PD0/PD1 are Serial)
  watch(new AVRIOPort(cpu, portBConfig), 8, 6, 0); // D8..D13 = PB0..PB5
  const end = (HZ / 1000) * ms;
  // UTF-8 bytes -> text once at the end
  while (cpu.cycles < end && !flooded) {
    avrInstruction(cpu);
    cpu.tick();
  }
  const bytes = Uint8Array.from(serial, (c) => c.charCodeAt(0));
  return { serial: new TextDecoder().decode(bytes), flooded, pins };
}
