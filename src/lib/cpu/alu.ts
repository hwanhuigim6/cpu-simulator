import { MAX_BYTE, signedByte, toByte } from "./state";
import type { BinaryOp, Branch, CpuState, PairOp, Shift } from "./types";

type Flags = Pick<CpuState, "zero" | "carry">;
type Result = Flags & { value: number };

export function calculate(op: Exclude<BinaryOp, "MOV">, a: number, b: number, carry: boolean): Result & { raw: number } {
  let raw: number;
  switch (op) {
    case "ADD": raw = a + b; break;
    case "ADC": raw = a + b + Number(carry); break;
    case "SUB":
    case "CMP": raw = a - b; break;
    case "SBB": raw = a - b - Number(carry); break;
    case "TEST":
    case "AND": raw = a & b; break;
    case "OR": raw = a | b; break;
    case "XOR": raw = a ^ b; break;
  }
  const value = toByte(raw);
  return { value, raw, zero: value === 0, carry: raw < 0 || raw > MAX_BYTE };
}

export function shouldJump(op: Branch, { zero, carry }: Flags): boolean {
  switch (op) {
    case "JMP":
    case "CALL": return true;
    case "JZ": return zero;
    case "JNZ": return !zero;
    case "JB":
    case "JC": return carry;
    case "JAE":
    case "JNC": return !carry;
    case "JA": return !carry && !zero;
    case "JBE": return carry || zero;
  }
}

export function shiftBits(op: Shift, value: number, count: number, flags: Flags, source = 0): Result {
  let { carry, zero } = flags;
  const left = op === "SHL" || op === "SHLD" || op === "ROL" || op === "RCL";
  const rotate = op === "ROL" || op === "ROR" || op === "RCL" || op === "RCR";
  // 한 칸마다 CF를 갱신한다. RCL/RCR은 직전 칸의 CF를 다음 입력으로 사용한다.
  for (let i = 0; i < count; i += 1) {
    const high = value >>> 7;
    const low = value & 1;
    const oldCarry = Number(carry);
    carry = Boolean(left ? high : low);
    switch (op) {
      case "SHL": value = toByte(value << 1); break;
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
  // 회전과 이동 횟수 0은 Z를 건드리지 않는다.
  if (!rotate && count > 0) zero = value === 0;
  return { value, carry, zero };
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
