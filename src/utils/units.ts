/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UnitSystem } from '../types/obd';

export function convertSpeed(kmh: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? Math.round(kmh * 0.621371) : Math.round(kmh);
}

export function speedUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? 'MPH' : 'KM/H';
}

export function convertTempC(celsius: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
}

export function tempUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? '°F' : '°C';
}

export function convertPressureKpa(kpa: number, unitSystem: UnitSystem): number {
  if (unitSystem === 'imperial') {
    return parseFloat((kpa * 0.145038).toFixed(1));
  }
  return Math.round(kpa);
}

export function pressureUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? 'PSI' : 'kPa';
}

export function convertDistanceKm(km: number, unitSystem: UnitSystem): number {
  return unitSystem === 'imperial' ? parseFloat((km * 0.621371).toFixed(1)) : parseFloat(km.toFixed(1));
}

export function distanceUnitLabel(unitSystem: UnitSystem): string {
  return unitSystem === 'imperial' ? 'mi' : 'km';
}

/**
 * Deterministic recursive-descent / Shunting-Yard arithmetic expression parser
 * for OBD-II Mode 21/22 custom PID formulas (supports A, B, C, D variables, +, -, *, /, parentheses).
 * Completely avoids eval() and new Function().
 */
export function evaluatePidFormula(formula: string, bytes: number[]): number {
  const vars: Record<string, number> = {
    A: bytes[0] ?? 0,
    B: bytes[1] ?? 0,
    C: bytes[2] ?? 0,
    D: bytes[3] ?? 0,
  };

  const tokens: string[] = [];
  const clean = formula.replace(/\s+/g, '').toUpperCase();
  if (!clean) return vars.A;

  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (/[0-9.]/.test(ch)) {
      let numStr = ch;
      i++;
      while (i < clean.length && /[0-9.]/.test(clean[i])) {
        numStr += clean[i];
        i++;
      }
      tokens.push(numStr);
    } else if (ch === 'A' || ch === 'B' || ch === 'C' || ch === 'D') {
      tokens.push(String(vars[ch]));
      i++;
    } else if ('+-*/()'.includes(ch)) {
      // Handle unary minus at start or after operator / '('
      const prev = tokens[tokens.length - 1];
      if (ch === '-' && (!prev || '+-*/('.includes(prev))) {
        tokens.push('0');
      }
      tokens.push(ch);
      i++;
    } else {
      throw new Error(`Unsupported character "${ch}" in PID formula`);
    }
  }

  const precedence: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const output: (number | string)[] = [];
  const ops: string[] = [];

  for (const tok of tokens) {
    if (!'+-*/()'.includes(tok)) {
      const val = parseFloat(tok);
      if (Number.isNaN(val)) throw new Error(`Invalid numeric token "${tok}"`);
      output.push(val);
    } else if (tok === '(') {
      ops.push(tok);
    } else if (tok === ')') {
      while (ops.length > 0 && ops[ops.length - 1] !== '(') {
        output.push(ops.pop()!);
      }
      if (ops.pop() !== '(') throw new Error('Mismatched parentheses in PID formula');
    } else {
      while (
        ops.length > 0 &&
        ops[ops.length - 1] !== '(' &&
        precedence[ops[ops.length - 1]] >= precedence[tok]
      ) {
        output.push(ops.pop()!);
      }
      ops.push(tok);
    }
  }

  while (ops.length > 0) {
    const op = ops.pop()!;
    if (op === '(') throw new Error('Mismatched parentheses in PID formula');
    output.push(op);
  }

  const stack: number[] = [];
  for (const item of output) {
    if (typeof item === 'number') {
      stack.push(item);
    } else {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) throw new Error('Malformed expression');
      if (item === '+') stack.push(a + b);
      else if (item === '-') stack.push(a - b);
      else if (item === '*') stack.push(a * b);
      else if (item === '/') stack.push(b === 0 ? 0 : a / b);
    }
  }

  const result = stack[0];
  return typeof result === 'number' && Number.isFinite(result) ? result : 0;
}
