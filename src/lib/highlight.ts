import { KEYWORDS, indexOutsideQuotes, isRegisterName, isReserved, NAME, OP_NAMES, parseNumber, splitComment } from "./cpu/syntax";

export type TokenKind = "op" | "register" | "number" | "label" | "comment" | "plain";
export type Token = { kind: TokenKind; text: string };

/**
 * 코드에서 만든 이름을 찾는다. 이름표, PROC, 상수, 데이터의 이름이다.
 * 고치는 중이라 문법이 틀린 코드에서도 색이 사라지지 않게, 파서를 쓰지 않고 행의 앞부분만 본다.
 */
export function findNames(code: string): Set<string> {
  const names = new Set<string>();
  for (const line of code.split(/\r\n|\r|\n/)) {
    const { code: text } = splitComment(line);
    const colon = indexOutsideQuotes(text, ":");
    const defined = colon >= 0 ? text.slice(0, colon).trim()
      : /^\s*(\w+)\s*(?:=|(?:EQU|BYTE|SBYTE|DB|PROC)\b)/i.exec(text)?.[1];
    if (defined && isName(defined)) names.add(defined.toUpperCase());
  }
  return names;
}

/**
 * 코드 한 줄을 색칠할 조각으로 나눈다. 보여 주기만 하고, 문법 검사는 parser.ts가 한다.
 * 조각을 이으면 원래 글자와 똑같아야 한다. 그래야 색칠한 글자와 실제 입력 위치가 맞는다.
 */
export function highlightLine(line: string, names: ReadonlySet<string>): Token[] {
  const { code, comment } = splitComment(line);
  const tokens: Token[] = [];

  let rest = code;
  const colonAt = indexOutsideQuotes(code, ":");
  if (colonAt >= 0) {
    const label = code.slice(0, colonAt + 1);
    tokens.push({ kind: isName(label.slice(0, -1).trim()) ? "label" : "plain", text: label });
    rest = code.slice(colonAt + 1);
  }

  let isFirst = true;
  for (const text of rest.match(/'[^']*'|"[^"]*"|\.?\w+|\s+|[^\w\s]/g) ?? []) {
    const kind = /^[\w.'"]/.test(text) ? kindOf(text, isFirst, names) : "plain";
    if (/\S/.test(text)) isFirst = isFirst && /^REP/i.test(text);
    const last = tokens.at(-1);
    // 색이 같은 글자는 한 조각으로 합쳐서 화면에 만들 요소를 줄인다.
    if (kind === "plain" && last?.kind === "plain") last.text += text;
    else tokens.push({ kind, text });
  }

  if (comment) tokens.push({ kind: "comment", text: comment });
  return tokens;
}

function kindOf(text: string, isFirst: boolean, names: ReadonlySet<string>): TokenKind {
  const upper = text.toUpperCase();
  if (/^['"]/.test(text) || parseNumber(text) !== null) return "number";
  if (names.has(upper)) return "label";
  if (upper === "SP" || isRegisterName(upper)) return isFirst ? "plain" : "register";
  if (KEYWORDS.includes(upper) || upper === ".DATA" || upper === ".CODE") return "op";
  // 명령어는 행의 맨 앞에서만 쓸 수 있다. MOV MOV처럼 잘못 쓴 단어는 색칠하지 않는다.
  if (isFirst && (OP_NAMES.includes(upper) || upper === "END")) return "op";
  return "plain";
}

function isName(name: string): boolean {
  return NAME.test(name) && !isReserved(name);
}
