import { describe, expect, it } from "vitest";
import { calculateFlags, divideByTwo, formatByte, parseBase, parseByte, type Base } from "../number";

const BASES: Base[] = ["unsigned", "signed", "binary", "hex"];
const flagsOf = (op: "ADD" | "SUB", a: number, b: number) =>
  Object.fromEntries(calculateFlags(op, a, b).flags.map(({ name, value }) => [name, value]));

describe("진수 변환", () => {
  it("0~255를 네 가지 진수로 쓰고 다시 읽으면 같은 값이다", () => {
    for (let value = 0; value < 256; value += 1) {
      for (const base of BASES) expect(parseBase(formatByte(value, base), base)).toBe(value);
    }
  });

  it("같은 비트를 네 가지로 보여 준다", () => {
    expect(BASES.map((base) => formatByte(156, base))).toEqual(["156", "-100", "10011100", "9C"]);
  });

  it.each<[string, Base]>([
    ["256", "unsigned"], ["-1", "unsigned"], ["1.5", "unsigned"], ["", "unsigned"],
    ["128", "signed"], ["-129", "signed"], ["2", "binary"], ["100000000", "binary"], ["100", "hex"], ["G", "hex"],
  ])("%s은 %s으로 읽지 않는다", (text, base) => expect(parseBase(text, base)).toBeNull());

  it("나머지를 뒤에서부터 읽으면 2진수가 된다", () => {
    for (let value = 0; value < 256; value += 1) {
      const digits = divideByTwo(value).map(({ remainder }) => remainder).reverse().join("");
      expect(digits).toBe(value.toString(2));
    }
  });

  it.each([
    ["200", 200], ["-56", 200], ["−56", 200], ["0C8h", 200], ["0xC8", 200], ["11001000b", 200], [" 1100 1000b", 200],
    ["10", 10], ["10b", 2], ["10h", 16], ["0Bh", 11], ["-128", 128],
  ])("계산기 입력 %j는 %i이다", (text, value) => expect(parseByte(text)).toBe(value));

  it.each(["", "-", "256", "-129", "C8", "0b101", "1e2", "h"])("계산기 입력 %j는 받지 않는다", (text) =>
    expect(parseByte(text)).toBeNull());
});

describe("플래그 계산", () => {
  it.each([
    ["ADD", 200, 100, { CF: 1, ZF: 0, SF: 0, OF: 0 }],
    ["ADD", 127, 1, { CF: 0, ZF: 0, SF: 1, OF: 1 }],
    ["ADD", 128, 128, { CF: 1, ZF: 1, SF: 0, OF: 1 }],
    ["ADD", 255, 1, { CF: 1, ZF: 1, SF: 0, OF: 0 }],
    ["SUB", 5, 7, { CF: 1, ZF: 0, SF: 1, OF: 0 }],
    ["SUB", 7, 7, { CF: 0, ZF: 1, SF: 0, OF: 0 }],
    ["SUB", 128, 1, { CF: 0, ZF: 0, SF: 0, OF: 1 }],
    ["SUB", 127, 255, { CF: 1, ZF: 0, SF: 1, OF: 1 }],
  ] as const)("%s %i, %i", (op, a, b, flags) => expect(flagsOf(op, a, b)).toEqual(flags));

  it("모든 두 바이트에서 맨 왼쪽 올림이 CF, 맨 앞 두 올림이 다르면 OF다", () => {
    for (const op of ["ADD", "SUB"] as const) {
      for (let a = 0; a < 256; a += 1) {
        for (let b = 0; b < 256; b += 1) {
          const { carries, flags } = calculateFlags(op, a, b);
          if (carries[7] !== flags[0].value || (carries[7] ^ carries[6]) !== flags[3].value) {
            throw new Error(`${op} ${a}, ${b}`);
          }
        }
      }
    }
  });
});
