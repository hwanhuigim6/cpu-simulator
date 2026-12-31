import { fail, isRegisterName, KEYWORDS, parseNumber, type Parsed } from "./syntax";
import type { DataName } from "./types";

/** 코드에서 만든 이름들. 열쇠는 대문자로 바꾼 이름이다. */
export type Symbols = {
  constants: ReadonlyMap<string, number>;
  data: ReadonlyMap<string, DataName>;
  /** $의 값. 데이터를 넣을 다음 칸이다. 명령어 안에서는 쓰지 않는다. */
  here?: number;
};

export type Evaluated = {
  value: number;
  /** 더해진 레지스터(R0~R3, SP). 실행할 때 값이 정해지므로 이름만 모은다. */
  registers: string[];
  /** 주소로 쓰인 데이터. OFFSET이나 LENGTHOF를 붙이면 숫자이므로 넣지 않는다. */
  data: DataName | null;
};

class ExpressionError extends Error {}

const TOKEN = /\s*('[^']*'|"[^"]*"|[A-Za-z_]\w*|\d\w*|[-+*()$])/y;

/**
 * 숫자와 이름으로 된 식을 실행하기 전에 계산한다. 예: COUNT*2-1, nums+R1, 'a', OFFSET nums
 * 더하기와 빼기로 이어진 항(sum), 곱하기로 이어진 인수(product), 값 하나(factor) 순서로 읽어서 곱하기를 먼저 계산한다.
 */
export function evaluate(text: string, symbols: Symbols): Parsed<Evaluated> {
  try {
    const tokens = tokenize(text);
    const registers: string[] = [];
    let data: DataName | null = null;
    let at = 0;

    const sum = (isOutermost: boolean): number => {
      let total = 0;
      let sign = 1;
      for (;;) {
        const name = tokens[at]?.toUpperCase() ?? "";
        if (isRegisterName(name) || name === "SP") {
          if (!isOutermost || sign < 0 || tokens[at + 1] === "*") {
            throw new ExpressionError(`레지스터는 더하기만 할 수 있습니다: ${text}. 예: [R1+2]`);
          }
          registers.push(name);
          at += 1;
        } else {
          total += sign * product();
        }
        if (tokens[at] !== "+" && tokens[at] !== "-") return total;
        sign = tokens[at] === "+" ? 1 : -1;
        at += 1;
      }
    };

    const product = (): number => {
      let total = factor();
      while (tokens[at] === "*") {
        at += 1;
        total *= factor();
      }
      return total;
    };

    const factor = (): number => {
      const token = tokens[at];
      at += 1;
      if (token === undefined) throw new ExpressionError(`값이 빠졌습니다: ${text || "(빈칸)"}`);
      if (token === "-") return -factor();
      if (token === "+") return factor();
      if (token === "(") {
        const inside = sum(false);
        if (tokens[at] !== ")") throw new ExpressionError(`괄호를 닫지 않았습니다: ${text}`);
        at += 1;
        return inside;
      }
      if (token === "$") {
        if (symbols.here === undefined) throw new ExpressionError("$는 상수나 데이터를 만들 때만 쓸 수 있습니다.");
        return symbols.here;
      }
      if (/^['"]/.test(token)) return characterCode(token);
      if (/^\d/.test(token)) return numberOf(token);

      const upper = token.toUpperCase();
      if (upper === "OFFSET" || upper === "LENGTHOF" || upper === "SIZEOF" || upper === "TYPE") {
        const target = symbols.data.get(tokens[at]?.toUpperCase() ?? "");
        if (!target) throw new ExpressionError(`${upper} 뒤에는 BYTE로 만든 데이터의 이름을 쓰세요. 예: ${upper} nums`);
        at += 1;
        if (upper === "TYPE") return 1;
        return upper === "OFFSET" ? target.address : target.length;
      }
      const constant = symbols.constants.get(upper);
      if (constant !== undefined) return constant;
      const found = symbols.data.get(upper);
      if (found) {
        data ??= found;
        return found.address;
      }
      if (KEYWORDS.includes(upper)) throw new ExpressionError(`이 자리에 쓸 수 없는 단어입니다: ${token}`);
      if (/^[A-F][0-9A-F]*H$/.test(upper)) {
        throw new ExpressionError(`알 수 없는 이름입니다: ${token}. 16진수라면 앞에 0을 붙여 0${token}로 쓰세요.`);
      }
      throw new ExpressionError(`알 수 없는 이름입니다: ${token}. R0~R3, 숫자, 직접 만든 이름 중 하나를 쓰세요.`);
    };

    const value = sum(true);
    if (at < tokens.length) throw new ExpressionError(`식을 읽을 수 없습니다: ${text}. ${tokens[at]} 앞을 확인하세요.`);
    return { ok: true, value: { value, registers, data } };
  } catch (error) {
    if (error instanceof ExpressionError) return fail(error.message);
    throw error;
  }
}

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const source = text.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const start = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match) throw new ExpressionError(`알 수 없는 값입니다: ${source.slice(start).trim()}`);
    tokens.push(match[1]);
  }
  return tokens;
}

function numberOf(token: string): number {
  const value = parseNumber(token);
  if (value !== null) return value;
  const hint = /^0x[0-9a-f]+$/i.test(token)
    ? `16진수는 ${/^[a-f]/i.test(token.slice(2)) ? "0" : ""}${token.slice(2)}h처럼 끝에 h를 붙이세요.`
    : "10진수 200, 16진수 0C8h, 2진수 11001000b처럼 쓰세요.";
  throw new ExpressionError(`쓸 수 없는 숫자입니다: ${token}. ${hint}`);
}

function characterCode(token: string): number {
  const text = token.slice(1, -1);
  if (!isPlainText(text) || text.length !== 1) {
    throw new ExpressionError(`따옴표 안에는 영문자, 숫자, 기호를 한 글자만 쓰세요: ${token}`);
  }
  return text.charCodeAt(0);
}

/** 한 글자가 1바이트에 들어가는 ASCII 글자로만 되어 있는지 본다. */
export function isPlainText(text: string): boolean {
  return /^[\x20-\x7e]+$/.test(text);
}
