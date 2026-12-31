import { MAX_BYTE, signedByte, toByte } from "./state";
import type { BinaryOp, CpuState, Flags, PairOp, Shift, UnaryOp } from "./types";

type Result = Flags & { value: number };

/** raw는 8비트로 자르기 전의 값, signed는 두 값을 부호 있게 읽고 계산한 값이다. */
export function calculate(
  op: Exclude<BinaryOp, "MOV">, a: number, b: number, carry: boolean,
): Result & { raw: number; signed: number } {
  let raw: number;
  let signed = 0;
  const extra = Number(carry);
  switch (op) {
    case "ADD": raw = a + b; signed = signedByte(a) + signedByte(b); break;
    case "ADC": raw = a + b + extra; signed = signedByte(a) + signedByte(b) + extra; break;
    case "SUB":
    case "CMP": raw = a - b; signed = signedByte(a) - signedByte(b); break;
    case "SBB": raw = a - b - extra; signed = signedByte(a) - signedByte(b) - extra; break;
    case "TEST":
    case "AND": raw = a & b; break;
    case "OR": raw = a | b; break;
    case "XOR": raw = a ^ b; break;
  }
  const value = toByte(raw);
  // 논리 연산은 raw가 0~255를, signed가 0을 벗어나지 않으므로 CF와 OF가 저절로 0이 된다.
  return {
    value, raw, signed,
    carry: raw < 0 || raw > MAX_BYTE,
    zero: value === 0,
    sign: value >= 128,
    overflow: signed < -128 || signed > 127,
  };
}

/** INC와 DEC는 1을 더하거나 빼지만 CF는 건드리지 않는다. NOT은 플래그를 하나도 바꾸지 않는다. */
export function calculateUnary(op: UnaryOp, value: number, flags: Flags): Result {
  switch (op) {
    case "INC": return { ...calculate("ADD", value, 1, false), carry: flags.carry };
    case "DEC": return { ...calculate("SUB", value, 1, false), carry: flags.carry };
    case "NEG": return calculate("SUB", 0, value, false);
    case "NOT": {
      const { carry, zero, sign, overflow } = flags;
      return { value: toByte(~value), carry, zero, sign, overflow };
    }
  }
}

export function isRotate(op: Shift): boolean {
  return op === "ROL" || op === "ROR" || op === "RCL" || op === "RCR";
}

export function shiftBits(op: Shift, original: number, count: number, flags: Flags, source = 0): Result {
  let { carry, zero, sign, overflow } = flags;
  let value = original;
  const left = op === "SHL" || op === "SAL" || op === "SHLD" || op === "ROL" || op === "RCL";
  // 한 칸마다 CF를 갱신한다. RCL/RCR은 직전 칸의 CF를 다음 입력으로 사용한다.
  for (let i = 0; i < count; i += 1) {
    const high = value >>> 7;
    const low = value & 1;
    const oldCarry = Number(carry);
    carry = Boolean(left ? high : low);
    switch (op) {
      case "SHL":
      case "SAL": value = toByte(value << 1); break;
      case "SHR": value >>>= 1; break;
      case "SAR": value = (value >>> 1) | (high << 7); break;
      case "ROL": value = toByte(value << 1) | high; break;
      case "ROR": value = (value >>> 1) | (low << 7); break;
      case "RCL": value = toByte(value << 1) | oldCarry; break;
      case "RCR": value = (value >>> 1) | (oldCarry << 7); break;
      case "SHLD": value = toByte(value << 1) | ((source >>> (7 - i)) & 1); break;
      case "SHRD": value = (value >>> 1) | (((source >>> i) & 1) << 7); break;
    }
  }
  // 회전과 이동 횟수 0은 ZF와 SF를 건드리지 않는다.
  if (!isRotate(op) && count > 0) {
    zero = value === 0;
    sign = value >= 128;
  }
  // 한 칸일 때만 OF가 정해진다. 부호 비트가 바뀌었으면 1이다. 두 칸부터는 x86에서도 정해져 있지 않아 그대로 둔다.
  if (count === 1) overflow = value >= 128 !== original >= 128;
  return { value, carry, zero, sign, overflow };
}

export type PairResult =
  | { ok: true; low: number; high: number; carry: boolean; left: number; right: number; result: number; remainder?: number }
  | { ok: false; message: string };

/** 이 CPU에서 R1:R0은 16비트 한 쌍이다. 곱셈은 R0만, 나눗셈은 두 바이트를 읽는다. */
export function calculatePair(op: PairOp, state: CpuState, operand: number): PairResult {
  const { R0, R1 } = state.registers;
  const signed = op === "IMUL" || op === "IDIV";
  const right = signed ? signedByte(operand) : operand;
  if (op === "MUL" || op === "IMUL") {
    const left = signed ? signedByte(R0) : R0;
    const result = left * right;
    const low = toByte(result);
    // IMUL은 하위 바이트를 부호 확장해 전체 곱을 되살릴 수 있는지 본다.
    const carry = (signed ? signedByte(low) : low) !== result;
    return { ok: true, left, right, result, low, high: toByte(result >> 8), carry };
  }
  if (right === 0) return { ok: false, message: "0으로 나눌 수 없습니다. 나누는 값을 확인하세요." };
  const left = (signed ? signedByte(R1) : R1) * 256 + R0;
  const result = Math.trunc(left / right);
  const remainder = left % right;
  if (result < (signed ? -128 : 0) || result > (signed ? 127 : MAX_BYTE)) {
    return { ok: false, message: `몫 ${result}을 R0에 담을 수 없습니다. ${op}의 몫 범위는 ${signed ? "−128~127" : "0~255"}입니다.` };
  }
  return {
    ok: true, left, right, result, remainder,
    low: toByte(result), high: toByte(remainder), carry: state.carry,
  };
}
