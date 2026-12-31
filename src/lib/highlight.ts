import { BRANCHES, OP_NAMES } from "./cpu/types";
import { includes, isByte, isRegisterName, isReserved, LABEL_NAME } from "./cpu/syntax";

export type TokenKind = "op" | "register" | "number" | "label" | "comment" | "plain";
export type Token = { kind: TokenKind; text: string };


/**
 * 코드 한 줄을 색칠할 조각으로 나눈다. 보여 주기만 하고, 문법 검사는 parser.ts가 한다.
 * 조각을 이으면 원래 글자와 똑같아야 한다. 그래야 색칠한 글자와 실제 입력 위치가 맞는다.
 */
export function highlightLine(line: string): Token[] {
  const commentAt = line.indexOf(";");
  let code = commentAt < 0 ? line : line.slice(0, commentAt);
  const tokens: Token[] = [];

  const colonAt = code.indexOf(":");
  if (colonAt >= 0) {
    const label = code.slice(0, colonAt + 1);
    tokens.push({ kind: isLabel(label.slice(0, -1).trim()) ? "label" : "plain", text: label });
    code = code.slice(colonAt + 1);
  }

  let op: string | null = null;
  for (const text of code.match(/[\s+,[\]]+|[^\s+,[\]]+/g) ?? []) {
    if (/^[\s+,[\]]/.test(text)) {
      tokens.push({ kind: "plain", text });
    } else if (op === null) {
      op = text.toUpperCase();
      tokens.push({ kind: includes(OP_NAMES, op) ? "op" : "plain", text });
    } else {
      tokens.push({ kind: getOperandKind(op, text), text });
    }
  }

  if (commentAt >= 0) tokens.push({ kind: "comment", text: line.slice(commentAt) });
  return tokens;
}

function getOperandKind(op: string, text: string): TokenKind {
  if (includes(BRANCHES, op)) return isLabel(text) ? "label" : "plain";
  if (text.toUpperCase() === "SP" || isRegisterName(text.toUpperCase())) return "register";
  return isByte(text) ? "number" : "plain";
}

function isLabel(name: string): boolean {
  return LABEL_NAME.test(name) && !isReserved(name);
}
