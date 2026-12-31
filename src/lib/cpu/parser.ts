import { MAX_BYTE } from "./state";
import {
  BINARY_OPS, BRANCHES, NO_ARGS, PAIR_OPS, SHIFTS,
  type CpuError, type Instruction, type NumberOperand, type Operand, type ParseResult,
  type Place, type Shift, type ShiftInstruction,
} from "./types";
import { includes, isByte, isRegisterName, isReserved, LABEL_NAME } from "./syntax";

/** 성공한 값이나 오류 문장. 행 번호는 parse가 붙인다. */
type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

type Label = { name: string; line: number; destination: number };

/**
 * 사용자가 쓴 글자를 명령어 목록으로 바꾼다.
 * 한 행이 틀려도 끝까지 읽어서 오류를 한꺼번에 알려 준다.
 *
 * 이름표는 뒤에 나올 수도 있다. 그래서 먼저 모든 행을 읽어 이름표의 위치를 모으고,
 * 그다음에 이동 명령을 그 위치에 연결한다.
 */
export function parse(code: string): ParseResult {
  const program: Instruction[] = [];
  const errors: CpuError[] = [];
  const labels = new Map<string, Label>();
  // 틀린 명령어도 자리를 차지한다. 세지 않으면 뒤쪽 이름표까지 틀렸다고 잘못 알려 준다.
  let count = 0;

  code.split(/\r\n|\r|\n/).forEach((rawLine, index) => {
    const line = index + 1;
    const report = (message: string) => errors.push({ line, message });
    let text = rawLine.split(";", 1)[0].trim();

    const colon = text.indexOf(":");
    if (colon >= 0) {
      const name = text.slice(0, colon).trim();
      text = text.slice(colon + 1).trim();

      const same = labels.get(name.toUpperCase());
      const problem = checkLabelName(name);
      if (problem !== null) report(problem);
      else if (same) report(`${same.line}행에 이미 있는 이름표입니다: ${name}. 다른 이름을 쓰세요.`);
      else labels.set(name.toUpperCase(), { name, line, destination: count });
    }

    if (text === "") return;
    count += 1;
    const result = parseInstruction(text, line);
    if (result.ok) program.push(result.value);
    else report(result.message);
  });

  const linked = program.map((instruction): Instruction => {
    if (!("destination" in instruction)) return instruction;
    const { label, line } = instruction;
    const found = labels.get(label.toUpperCase());
    if (!found) {
      errors.push({ line, message: `이름표를 찾을 수 없습니다: ${label}. 이동할 곳에 "${label}:"을 쓰세요.` });
    } else if (found.destination >= count) {
      errors.push({ line, message: `이름표 뒤에 실행할 명령어가 없습니다: ${label}. 이름표 다음에 HLT를 쓰세요.` });
    } else {
      return { ...instruction, destination: found.destination };
    }
    return instruction;
  });

  if (errors.length === 0) return { ok: true, program: linked };
  return { ok: false, errors: errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) };
}

function checkLabelName(name: string): string | null {
  if (name === "") return "쌍점(:) 앞에 이름표의 이름을 쓰세요. 예: loop:";
  if (!LABEL_NAME.test(name)) {
    return `쓸 수 없는 이름표입니다: ${name}. 영문자나 _로 시작하고 영문자, 숫자, _만 쓰세요.`;
  }
  if (isReserved(name)) return `명령어나 레지스터와 같은 이름은 이름표로 쓸 수 없습니다: ${name}`;
  return null;
}

function parseInstruction(text: string, line: number): Parsed<Instruction> {
  const [word] = text.split(/\s/, 1);
  const op = word.toUpperCase();
  const rest = text.slice(word.length).trim();
  if (op === "RET") {
    if (rest === "") return { ok: true, value: { op, line } };
    if (!isByte(rest)) return fail("RET 뒤에는 정리할 인수의 바이트 수(0~255)를 쓰세요.");
    return { ok: true, value: { op, bytes: Number(rest), line } };
  }
  if (includes(NO_ARGS, op)) {
    if (rest !== "") return fail(`${op} 뒤에는 아무것도 쓰지 않습니다.`);
    return { ok: true, value: { op, line } };
  }
  if (includes(BRANCHES, op)) {
    if (!LABEL_NAME.test(rest) || isReserved(rest)) {
      return fail(`${op} 뒤에는 이동할 이름표 하나를 쓰세요. 예: ${op} loop`);
    }
    return { ok: true, value: { op, label: rest, destination: -1, line } };
  }
  if (includes(BINARY_OPS, op)) {
    const pair = parsePair(op, rest);
    return pair.ok ? { ok: true, value: { op, ...pair.value, line } } : pair;
  }
  if (includes(SHIFTS, op) || op === "SHLD" || op === "SHRD") {
    const shift = parseShift(op, rest);
    return shift.ok ? { ok: true, value: { ...shift.value, line } } : shift;
  }
  if (op === "PUSH" || op === "POP" || op === "NOT" || includes(PAIR_OPS, op)) {
    const one = parseSingle(op, rest);
    if (!one.ok) return one;
    const { value } = one;
    if (op === "PUSH") {
      if (value.kind !== "register" && value.kind !== "number") {
        return fail("PUSH에는 레지스터나 숫자만 쓸 수 있습니다. 메모리의 값은 레지스터로 먼저 옮기세요.");
      }
      return { ok: true, value: { op, source: value, line } };
    }
    if (op === "POP") {
      if (value.kind !== "register") return fail("POP에는 값을 받을 레지스터만 쓸 수 있습니다. 예: POP R0");
      return { ok: true, value: { op, target: value, line } };
    }
    if (value.kind === "number") return fail(`${op}에는 레지스터나 메모리를 쓰세요. 예: ${op} R2`);
    if (op === "NOT") return { ok: true, value: { op, target: value, line } };
    return { ok: true, value: { op, source: value, line } };
  }
  return fail(`쓸 수 없는 명령어입니다: ${word}. 예제의 명령어와 철자를 비교해 보세요.`);
}

function parseShift(op: Shift, rest: string): Parsed<ShiftInstruction> {
  const args = rest.split(",").map((arg) => arg.trim());
  const double = op === "SHLD" || op === "SHRD";
  if (args.length !== (double ? 3 : 2) || args.includes("")) {
    return fail(`${op}의 형식을 확인하세요. 예: ${op} R0, ${double ? "R1, " : ""}1`);
  }
  const dest = parseOperand(args[0]);
  if (!dest.ok) return dest;
  const target = dest.value;
  if (target.kind === "number") return fail(`${op}의 첫 번째 자리에는 레지스터나 메모리를 쓰세요.`);
  const digits = args[args.length - 1];
  const count = Number(digits);
  // 피연산자 폭 이상의 시프트에서 정의되지 않는 플래그를 가르치지 않는다.
  if (!isByte(digits) || count > 7) return fail(`${op}의 이동 횟수는 0부터 7까지의 정수로 쓰세요.`);
  if (!double) return { ok: true, value: { op, target, count } };
  const name = args[1].toUpperCase();
  if (!isRegisterName(name)) return fail(`${op}의 두 번째 자리에는 비트를 가져올 레지스터를 쓰세요.`);
  return { ok: true, value: { op, target, count, source: { kind: "register", name } } };
}

function parseSingle(op: string, rest: string): Parsed<Operand> {
  if (rest === "" || rest.includes(",")) return fail(`${op} 뒤에는 값 하나를 쓰세요. 예: ${op} R0`);
  return parseOperand(rest);
}

function parsePair(op: string, rest: string): Parsed<{ target: Place; source: Operand }> {
  const parts = rest.split(",").map((part) => part.trim());
  if (parts.length !== 2 || parts.includes("")) {
    return fail(`${op}에는 값 두 개를 쉼표로 나눠 써야 합니다. 예: ${op} R0, 5`);
  }

  const target = parseOperand(parts[0]);
  if (!target.ok) return target;
  if (target.value.kind === "number") {
    return fail(`${op}의 첫 번째 자리에는 숫자를 쓸 수 없습니다. 레지스터나 메모리를 쓰세요.`);
  }

  const source = parseOperand(parts[1]);
  if (!source.ok) return source;
  if (isMemory(target.value) && isMemory(source.value)) {
    return fail(`${op}의 두 자리에 모두 메모리를 쓸 수는 없습니다. 한쪽은 레지스터로 옮겨서 쓰세요.`);
  }

  return { ok: true, value: { target: target.value, source: source.value } };
}

function parseOperand(text: string): Parsed<Operand> {
  const upper = text.toUpperCase();
  if (isRegisterName(upper)) return { ok: true, value: { kind: "register", name: upper } };
  if (text.startsWith("[")) return parseMemory(text);

  if (/^-?\d+$/.test(text)) {
    // 여기서 255를 넘는 수를 받아 주면 사용자가 쓴 값과 저장된 값이 달라진다.
    // 8비트로 맞추는 일은 계산 결과에만 한다.
    if (!isByte(text)) {
      return fail(`쓸 수 없는 숫자입니다: ${text}. 0부터 ${MAX_BYTE}까지만 쓸 수 있습니다.`);
    }
    return { ok: true, value: { kind: "number", value: Number(text) } satisfies NumberOperand };
  }

  return fail(`알 수 없는 값입니다: ${text}. R0~R3, 0~${MAX_BYTE}의 숫자, [10] 같은 메모리를 쓰세요.`);
}

function parseMemory(text: string): Parsed<Operand> {
  const inside = text.endsWith("]") ? text.slice(1, -1).trim() : "";
  const upper = inside.toUpperCase();
  if (isRegisterName(upper)) return { ok: true, value: { kind: "indirect", name: upper } };

  if (upper === "SP") return { ok: true, value: { kind: "stack", offset: 0 } };
  const parts = upper.split("+").map((part) => part.trim());
  if (parts.length === 2) {
    const [base, index] = parts;
    if (base === "SP" && isByte(index)) {
      return { ok: true, value: { kind: "stack", offset: Number(index) } };
    }
    if (isRegisterName(base) && isRegisterName(index)) {
      return { ok: true, value: { kind: "indirect", name: base, index } };
    }
  }
  if (/^-?\d+$/.test(inside)) {
    if (!isByte(inside)) {
      return fail(`없는 메모리 주소입니다: ${text}. 주소는 0부터 ${MAX_BYTE}까지입니다.`);
    }
    return { ok: true, value: { kind: "direct", address: Number(inside) } };
  }

  return fail(`알 수 없는 메모리 주소입니다: ${text}. [10], [R1], [R1+R2], [SP+1] 중 하나로 쓰세요.`);
}

function isMemory(operand: Operand): boolean {
  return operand.kind !== "number" && operand.kind !== "register";
}

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}
