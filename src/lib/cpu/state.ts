import type { CpuState } from "./types";

export const MEMORY_SIZE = 256;
export const MAX_BYTE = 255;

/**
 * 계산 결과를 0~255로 맞춘다.
 * JavaScript에서 -1 % 256은 255가 아니라 -1이다. 그래서 나머지 대신 아래쪽 8비트만 남긴다.
 */
export function toByte(value: number): number {
  return value & 0xff;
}

export function createInitialState(): CpuState {
  return {
    registers: { R0: 0, R1: 0, R2: 0, R3: 0 },
    memory: Array<number>(MEMORY_SIZE).fill(0),
    pc: 0,
    sp: MEMORY_SIZE,
    zero: false,
    carry: false,
    halted: false,
    calls: [],
  };
}

/** 같은 비트열을 2의 보수로 읽는다. 저장된 값은 바뀌지 않는다. */
export function signedByte(value: number): number {
  return value >= 128 ? value - 256 : value;
}
