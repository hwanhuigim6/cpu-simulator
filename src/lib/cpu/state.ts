import type { CpuState, Flags } from "./types";

export const MEMORY_SIZE = 256;
export const MAX_BYTE = 255;

/**
 * 계산 결과를 0~255로 맞춘다.
 * JavaScript에서 -1 % 256은 255가 아니라 -1이다. 그래서 나머지 대신 아래쪽 8비트만 남긴다.
 */
export function toByte(value: number): number {
  return value & 0xff;
}

/** bytes는 코드에서 BYTE로 만든 데이터다. 0번 칸부터 채운다. */
export function createInitialState(bytes: readonly number[] = [], pc = 0): CpuState {
  return {
    registers: { R0: 0, R1: 0, R2: 0, R3: 0 },
    memory: Array.from({ length: MEMORY_SIZE }, (_, address) => bytes[address] ?? 0),
    pc,
    sp: MEMORY_SIZE,
    carry: false,
    zero: false,
    sign: false,
    overflow: false,
    halted: false,
    calls: [],
  };
}

/** 같은 비트열을 2의 보수로 읽는다. 저장된 값은 바뀌지 않는다. */
export function signedByte(value: number): number {
  return value >= 128 ? value - 256 : value;
}

/*
 * PUSHF가 넣는 바이트의 자리. CF, ZF, SF는 x86의 FLAGS와 같은 자리다.
 * x86의 OF는 11번 비트라 8비트에 들어가지 않는다. 그래서 x86에서 쓰지 않는 3번 자리에 둔다.
 */
const FLAG_BITS = { carry: 1, overflow: 8, zero: 64, sign: 128 } as const;

export function packFlags(flags: Flags): number {
  return (flags.carry ? FLAG_BITS.carry : 0) | (flags.overflow ? FLAG_BITS.overflow : 0) |
    (flags.zero ? FLAG_BITS.zero : 0) | (flags.sign ? FLAG_BITS.sign : 0);
}

export function unpackFlags(byte: number): Flags {
  return {
    carry: Boolean(byte & FLAG_BITS.carry),
    zero: Boolean(byte & FLAG_BITS.zero),
    sign: Boolean(byte & FLAG_BITS.sign),
    overflow: Boolean(byte & FLAG_BITS.overflow),
  };
}
