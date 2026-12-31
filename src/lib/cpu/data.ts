import { evaluate, isPlainText, type Symbols } from "./expression";
import { MAX_BYTE, MEMORY_SIZE, toByte } from "./state";
import { fail, splitArguments, type Parsed } from "./syntax";

/** BYTE 뒤의 목록을 바이트로 바꾼다. 예: 1, 2, 'a', "abc", ?, 5 DUP(0) */
export function parseBytes(text: string, symbols: Symbols): Parsed<number[]> {
  const bytes: number[] = [];
  for (const item of splitArguments(text)) {
    const result = parseItem(item, symbols);
    if (!result.ok) return result;
    if (bytes.length + result.value.length > MEMORY_SIZE) {
      return fail(`데이터가 너무 많습니다. 메모리는 ${MEMORY_SIZE}칸입니다.`);
    }
    bytes.push(...result.value);
  }
  return { ok: true, value: bytes };
}

function parseItem(item: string, symbols: Symbols): Parsed<number[]> {
  if (item === "") return fail("쉼표 사이나 BYTE 뒤에 값이 빠졌습니다. 예: nums BYTE 1, 2, 3");
  // 값을 정하지 않은 칸. 이 CPU의 메모리는 0에서 시작한다.
  if (item === "?") return { ok: true, value: [0] };

  const string = /^(["'])(.*)\1$/.exec(item);
  if (string && !string[2].includes(string[1])) {
    if (!isPlainText(string[2])) return fail(`따옴표 안에는 영문자, 숫자, 기호만 한 글자 이상 쓰세요: ${item}`);
    return { ok: true, value: Array.from(string[2], (char) => char.charCodeAt(0)) };
  }

  const repeated = /^(.+?)\s*\bDUP\s*\((.*)\)$/i.exec(item);
  if (repeated) {
    const count = evaluateNumber(repeated[1], symbols, 0, MEMORY_SIZE, "DUP의 횟수");
    if (!count.ok) return count;
    const inside = parseBytes(repeated[2], symbols);
    if (!inside.ok) return inside;
    if (count.value * inside.value.length > MEMORY_SIZE) {
      return fail(`데이터가 너무 많습니다. 메모리는 ${MEMORY_SIZE}칸입니다.`);
    }
    return { ok: true, value: Array.from({ length: count.value }, () => inside.value).flat() };
  }

  const value = evaluateByte(item, symbols);
  return value.ok ? { ok: true, value: [value.value] } : value;
}

/** 레지스터가 없는 식을 계산해 min~max인지 확인한다. */
export function evaluateNumber(text: string, symbols: Symbols, min: number, max: number, name: string): Parsed<number> {
  const result = evaluate(text, symbols);
  if (!result.ok) return result;
  const { value, registers } = result.value;
  if (registers.length > 0) return fail(`${name}에는 레지스터를 쓸 수 없습니다: ${text}`);
  if (value < min || value > max) return fail(`${name}의 범위는 ${min < 0 ? `−${-min}` : min}부터 ${max}까지입니다: ${text}`);
  return { ok: true, value };
}

/** 한 칸에 담을 값. 음수는 같은 비트를 가진 0~255의 수로 바꾼다. */
export function evaluateByte(text: string, symbols: Symbols): Parsed<number> {
  const result = evaluateNumber(text, symbols, -128, MAX_BYTE, "값");
  return result.ok ? { ok: true, value: toByte(result.value) } : result;
}
