import { JUMP_NAMES } from "./jumps";
import {
  BINARY_OPS, DOUBLE_SHIFTS, LOOPS, NO_ARGS, PAIR_OPS, REGISTER_NAMES, REPEATS, SHIFTS, STRING_OPS, UNARY_OPS,
  type RegisterName,
} from "./types";

/** 성공한 값이나 오류 문장. 행 번호는 parse가 붙인다. */
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

/** 뒤에 이동할 이름표를 쓰는 명령어 */
export const LABEL_OPS: readonly string[] = ["JMP", "CALL", ...JUMP_NAMES, ...LOOPS];

export const OP_NAMES: readonly string[] = [
  ...BINARY_OPS, "XCHG", "LEA", ...UNARY_OPS, ...SHIFTS, ...DOUBLE_SHIFTS, ...PAIR_OPS,
  ...LABEL_OPS, "RET", "PUSH", "POP", ...STRING_OPS, ...REPEATS, ...NO_ARGS,
];

/** 명령어는 아니지만 뜻이 정해진 단어. END는 이름표로도 흔히 써서 여기에 넣지 않는다. */
export const KEYWORDS: readonly string[] = [
  "BYTE", "SBYTE", "DB", "DUP", "PTR", "OFFSET", "LENGTHOF", "SIZEOF", "TYPE", "EQU", "PROC", "ENDP",
];

export function includes<T extends string>(items: readonly T[], name: string): name is T {
  return (items as readonly string[]).includes(name);
}

export function isRegisterName(name: string): name is RegisterName {
  return includes(REGISTER_NAMES, name);
}

export function isReserved(name: string): boolean {
  const upper = name.toUpperCase();
  return upper === "SP" || isRegisterName(upper) || OP_NAMES.includes(upper) || KEYWORDS.includes(upper);
}

export const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** 숫자 하나를 읽는다. 10진수 200, 16진수 0C8h, 2진수 11001000b를 받는다. */
export function parseNumber(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text);
  if (/^[01]+b$/i.test(text)) return parseInt(text, 2);
  if (/^\d[0-9a-f]*h$/i.test(text)) return parseInt(text, 16);
  return null;
}

/** 따옴표 밖에서 처음 나오는 글자의 위치. ';'이나 ':'을 문자로 쓴 경우를 건너뛴다. */
export function indexOutsideQuotes(text: string, target: string): number {
  let quote = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === target) {
      return i;
    } else if (char === "'" || char === '"') {
      quote = char;
    }
  }
  return -1;
}

/** 한 행을 코드와 주석으로 나눈다. 주석은 세미콜론부터 끝까지다. */
export function splitComment(line: string): { code: string; comment: string } {
  const at = indexOutsideQuotes(line, ";");
  return at < 0 ? { code: line, comment: "" } : { code: line.slice(0, at), comment: line.slice(at) };
}

/** 쉼표로 나눈다. 따옴표와 괄호 안의 쉼표에서는 나누지 않는다. */
export function splitArguments(text: string): string[] {
  const parts = [""];
  let quote = "";
  let depth = 0;
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    } else if (char === "," && depth <= 0) {
      parts.push("");
      continue;
    }
    parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}
