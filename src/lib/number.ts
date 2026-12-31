import { calculate } from "./cpu/alu";
import { MAX_BYTE, signedByte, toByte } from "./cpu/state";
import { withMinus } from "./flags";

/** 같은 8비트를 읽는 네 가지 방법 */
export type Base = "unsigned" | "signed" | "binary" | "hex";

export const toBinary = (value: number) => value.toString(2).padStart(8, "0");
export const toHex = (value: number) => value.toString(16).toUpperCase().padStart(2, "0");

export function formatByte(value: number, base: Base): string {
  switch (base) {
    case "unsigned": return String(value);
    case "signed": return String(signedByte(value));
    case "binary": return toBinary(value);
    case "hex": return toHex(value);
  }
}

/** 입력칸의 글자를 0~255로 바꾼다. 읽을 수 없거나 8비트를 넘으면 null */
export function parseBase(text: string, base: Base): number | null {
  const clean = text.replace(/\s/g, "").replace("−", "-");
  switch (base) {
    case "unsigned": return /^\d+$/.test(clean) ? within(Number(clean), 0, MAX_BYTE) : null;
    case "signed": return /^-?\d+$/.test(clean) ? within(Number(clean), -128, 127) : null;
    case "binary": return /^[01]+b?$/i.test(clean) ? within(parseInt(clean, 2), 0, MAX_BYTE) : null;
    case "hex": {
      const digits = /^(?:0x)?([0-9a-f]+)h?$/i.exec(clean)?.[1];
      return digits ? within(parseInt(digits, 16), 0, MAX_BYTE) : null;
    }
  }
}

/** 계산기의 A와 B는 한 칸에 10진수, 16진수(0C8h, 0xC8), 2진수(11001000b)를 모두 받는다. */
export function parseByte(text: string): number | null {
  const clean = text.replace(/\s/g, "").replace("−", "-");
  if (/^-/.test(clean)) return parseBase(clean, "signed");
  if (/^0x|h$/i.test(clean)) return parseBase(clean, "hex");
  if (/^[01]+b$/i.test(clean)) return parseBase(clean, "binary");
  return parseBase(clean, "unsigned");
}

function within(value: number, min: number, max: number): number | null {
  return value >= min && value <= max ? toByte(value) : null;
}

/** 10진수를 2로 계속 나눈 과정. 나머지를 뒤에서부터 읽으면 2진수가 된다. */
export function divideByTwo(value: number) {
  const steps: { value: number; quotient: number; remainder: number }[] = [];
  do {
    const quotient = value >>> 1;
    steps.push({ value, quotient, remainder: value & 1 });
    value = quotient;
  } while (value > 0);
  return steps;
}

export type Arithmetic = {
  result: number;
  /** 각 자리에서 다음 자리로 넘긴 올림(뺄셈은 빌림). 0번이 맨 오른쪽 자리, 7번이 맨 왼쪽 자리다. */
  carries: number[];
  flags: { name: "CF" | "ZF" | "SF" | "OF"; value: number; reason: string }[];
};

/** 두 바이트를 더하거나 빼고, 실제 x86의 플래그 네 개를 이유와 함께 구한다. */
export function calculateFlags(op: "ADD" | "SUB", a: number, b: number): Arithmetic {
  const { value: result, raw, carry } = calculate(op, a, b, false);
  const isAdd = op === "ADD";
  const sign = isAdd ? "+" : "−";

  const carries: number[] = [];
  for (let i = 0, previous = 0; i < 8; i += 1) {
    const x = (a >>> i) & 1;
    const y = (b >>> i) & 1;
    previous = Number(isAdd ? x + y + previous > 1 : x - y - previous < 0);
    carries.push(previous);
  }

  const left = signedByte(a);
  const right = signedByte(b);
  const signed = isAdd ? left + right : left - right;
  const overflow = signed < -128 || signed > 127;
  const second = right < 0 ? `(${withMinus(right)})` : String(right);
  return {
    result,
    carries,
    flags: [
      {
        name: "CF",
        value: Number(carry),
        reason: `부호 없이 보면 ${a} ${sign} ${b} = ${withMinus(raw)}. 0~255를 ${carry ? "벗어나서 1" : "벗어나지 않아서 0"}입니다.`,
      },
      { name: "ZF", value: Number(result === 0), reason: result === 0 ? "결과가 0이라서 1입니다." : "결과가 0이 아니라서 0입니다." },
      { name: "SF", value: result >>> 7, reason: `결과의 맨 앞 비트를 그대로 가져와 ${result >>> 7}입니다.` },
      {
        name: "OF",
        value: Number(overflow),
        reason: `부호 있게 보면 ${withMinus(left)} ${sign} ${second} = ${withMinus(signed)}. −128~127을 ${overflow ? "벗어나서 1" : "벗어나지 않아서 0"}입니다.`,
      },
    ],
  };
}
