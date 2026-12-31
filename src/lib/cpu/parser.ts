import { evaluateByte, evaluateNumber, parseBytes } from "./data";
import { evaluate, type Symbols } from "./expression";
import { isJump } from "./jumps";
import { MAX_BYTE, MEMORY_SIZE } from "./state";
import {
  fail, includes, indexOutsideQuotes, isRegisterName, isReserved, NAME, splitArguments, splitComment, type Parsed,
} from "./syntax";
import {
  BINARY_OPS, DOUBLE_SHIFTS, LOOPS, NO_ARGS, PAIR_OPS, REPEATS, SHIFTS, STRING_OPS, UNARY_OPS,
  type CpuError, type DataName, type Instruction, type MemoryOperand, type Operand, type ParseResult, type Place,
  type Repeat, type Shift, type ShiftInstruction,
} from "./types";

type Label = { line: number; destination: number };
/** 행 번호를 뺀 명령어. 행 번호는 parse가 붙인다. */
type Body = Instruction extends infer Each ? (Each extends Instruction ? Omit<Each, "line"> : never) : never;

/**
 * 사용자가 쓴 글자를 명령어 목록으로 바꾼다.
 * 한 행이 틀려도 끝까지 읽어서 오류를 한꺼번에 알려 준다.
 *
 * 이름표와 데이터는 쓰는 곳보다 뒤에 나올 수도 있다. 그래서 두 번 읽는다.
 * 첫 번째에는 이름표, 상수, 데이터의 이름을 모으고, 두 번째에 명령어를 읽으며 이름을 값으로 바꾼다.
 */
export function parse(code: string): ParseResult {
  const errors: CpuError[] = [];
  const { statements, labels, constants, data, bytes, end } = readNames(code, errors);

  const program: Instruction[] = [];
  for (const { text, line } of statements) {
    const result = parseInstruction(text, { constants, data });
    // 정해 둔 모양에 행 번호만 더하므로 Instruction이 된다.
    if (result.ok) program.push({ ...result.value, line } as Instruction);
    else errors.push({ line, message: result.message });
  }

  const link = (name: string, line: number): number => {
    const found = labels.get(name.toUpperCase());
    if (!found) {
      errors.push({ line, message: `이름표를 찾을 수 없습니다: ${name}. 이동할 곳에 "${name}:"을 쓰세요.` });
    } else if (found.destination >= statements.length) {
      errors.push({ line, message: `이름표 뒤에 실행할 명령어가 없습니다: ${name}. 이름표 다음에 HLT를 쓰세요.` });
    } else {
      return found.destination;
    }
    return 0;
  };
  const linked = program.map((instruction): Instruction =>
    "destination" in instruction ? { ...instruction, destination: link(instruction.label, instruction.line) } : instruction);
  const entry = end?.name ? link(end.name, end.line) : 0;

  if (errors.length === 0) return { ok: true, program: linked, bytes, data: [...data.values()], entry };
  return { ok: false, errors: errors.sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) };
}

/** 첫 번째 읽기. 이름을 모으고, 명령어는 읽지 않은 채 순서대로 남겨 둔다. */
function readNames(code: string, errors: CpuError[]) {
  const statements: { text: string; line: number }[] = [];
  const labels = new Map<string, Label>();
  const constants = new Map<string, number>();
  const data = new Map<string, DataName>();
  const bytes: number[] = [];
  const definedAt = new Map<string, number>();
  let openProc: { name: string; line: number } | null = null;
  let end: { name: string; line: number } | null = null;

  code.split(/\r\n|\r|\n/).forEach((rawLine, index) => {
    const line = index + 1;
    const report = (message: string) => errors.push({ line, message });
    /** 새 이름을 등록한다. 쓸 수 없거나 이미 있는 이름이면 오류를 남기고 false를 돌려준다. */
    const define = (name: string): boolean => {
      const first = definedAt.get(name.toUpperCase());
      const problem = checkName(name);
      if (problem !== null) report(problem);
      else if (first !== undefined) report(`${first}행에 이미 있는 이름입니다: ${name}. 다른 이름을 쓰세요.`);
      else {
        definedAt.set(name.toUpperCase(), line);
        return true;
      }
      return false;
    };
    const symbols: Symbols = { constants, data, here: bytes.length };

    let text = splitComment(rawLine).code.trim();
    const colon = indexOutsideQuotes(text, ":");
    if (colon >= 0) {
      const name = text.slice(0, colon).trim();
      text = text.slice(colon + 1).trim();
      if (name === "") report("쌍점(:) 앞에 이름표의 이름을 쓰세요. 예: again:");
      // 틀린 명령어도 자리를 차지한다. 세지 않으면 뒤쪽 이름표까지 틀렸다고 잘못 알려 준다.
      else if (define(name)) labels.set(name.toUpperCase(), { line, destination: statements.length });
    }
    if (text === "") return;
    if (end) {
      report("END 뒤에는 코드를 쓸 수 없습니다. END를 맨 아래로 옮기세요.");
      return;
    }

    // 데이터와 코드를 나누는 표시는 받기만 한다. 이 CPU에서는 어디에 써도 된다.
    if (/^\.(data|code)$/i.test(text)) return;
    if (text.startsWith(".")) {
      report(`쓸 수 없는 지시어입니다: ${text.split(/\s/, 1)[0]}. 점으로 시작하는 것은 .data와 .code만 쓸 수 있습니다.`);
      return;
    }

    const ending = /^END(?:\s+(\S+))?$/i.exec(text);
    if (ending) {
      end = { name: ending[1] ?? "", line };
      return;
    }

    const constant = /^(\S+?)\s*(?:=|\bEQU\b)\s*(.*)$/i.exec(text);
    if (constant && !/['"]/.test(constant[1])) {
      const value = evaluateNumber(constant[2], symbols, -128, MEMORY_SIZE, "상수");
      if (!value.ok) report(value.message);
      if (define(constant[1]) && value.ok) constants.set(constant[1].toUpperCase(), value.value);
      return;
    }

    const bytesLine = /^(?:(\S+)\s+)?(?:BYTE|SBYTE|DB)(?:\s+(?!PTR\b)(.*))?$/i.exec(text);
    if (bytesLine) {
      const [, name, list = ""] = bytesLine;
      const values = parseBytes(list, symbols);
      if (!values.ok) report(values.message);
      const length = values.ok ? values.value.length : 0;
      if (name && define(name)) data.set(name.toUpperCase(), { name, address: bytes.length, length });
      if (values.ok) {
        if (bytes.length + length > MEMORY_SIZE) report(`데이터가 너무 많습니다. 메모리는 ${MEMORY_SIZE}칸입니다.`);
        else bytes.push(...values.value);
      }
      return;
    }
    const wide = /^(?:\S+\s+)?(S?WORD|S?DWORD|QWORD|DW|DD|DQ|REAL4|REAL8)\b/i.exec(text);
    if (wide) {
      report(`${wide[1]}는 쓸 수 없습니다. 이 CPU의 메모리는 한 칸이 1바이트라 BYTE만 쓸 수 있습니다.`);
      return;
    }

    const proc = /^(\S+)\s+(PROC|ENDP)\b\s*(.*)$/i.exec(text);
    if (proc) {
      const [, name, keyword, rest] = proc;
      if (rest !== "") report(`${keyword.toUpperCase()} 뒤에는 아무것도 쓰지 않습니다. 레지스터는 PUSH와 POP으로 보관하세요.`);
      if (keyword.toUpperCase() === "PROC") {
        if (openProc) report(`${openProc.line}행의 ${openProc.name} PROC가 아직 끝나지 않았습니다. 먼저 ${openProc.name} ENDP를 쓰세요.`);
        openProc = { name, line };
        if (define(name)) labels.set(name.toUpperCase(), { line, destination: statements.length });
      } else {
        if (openProc?.name.toUpperCase() !== name.toUpperCase()) report(`짝이 맞는 PROC가 없습니다: ${name} ENDP`);
        openProc = null;
      }
      return;
    }
    statements.push({ text, line });
  });

  // 콜백 안에서 바꾼 값이라 타입스크립트가 null로만 본다.
  const unclosed = openProc as { name: string; line: number } | null;
  if (unclosed) errors.push({ line: unclosed.line, message: `프로시저를 끝내는 ${unclosed.name} ENDP가 없습니다.` });
  return { statements, labels, constants, data, bytes, end: end as { name: string; line: number } | null };
}

function checkName(name: string): string | null {
  if (!NAME.test(name)) {
    return `쓸 수 없는 이름입니다: ${name}. 영문자나 _로 시작하고 영문자, 숫자, _만 쓰세요.`;
  }
  if (isReserved(name)) return `명령어나 레지스터와 같은 이름은 쓸 수 없습니다: ${name}`;
  return null;
}

function parseInstruction(text: string, symbols: Symbols): Parsed<Body> {
  const [word] = text.split(/\s/, 1);
  const op = word.toUpperCase();
  const rest = text.slice(word.length).trim();

  if (op === "RET") {
    if (rest === "") return { ok: true, value: { op } };
    const bytes = evaluateNumber(rest, symbols, 0, MAX_BYTE, "RET로 정리할 바이트 수");
    return bytes.ok ? { ok: true, value: { op, bytes: bytes.value } } : bytes;
  }
  if (includes(NO_ARGS, op) || includes(STRING_OPS, op)) {
    return rest === "" ? { ok: true, value: { op } } : fail(`${op} 뒤에는 아무것도 쓰지 않습니다.`);
  }
  if (includes(REPEATS, op)) return parseRepeat(op, rest);
  if (op === "JMP" || op === "CALL" || isJump(op) || includes(LOOPS, op)) {
    if (!NAME.test(rest) || isReserved(rest)) {
      return fail(`${op} 뒤에는 이동할 이름표 하나를 쓰세요. 예: ${op} again`);
    }
    // 이름이 많아서 타입스크립트가 하나씩 맞춰 보지 못한다. op는 바로 위에서 확인했다.
    return { ok: true, value: { op, label: rest, destination: -1 } as Body };
  }
  if (includes(BINARY_OPS, op)) {
    const pair = parsePair(op, rest, symbols);
    return pair.ok ? { ok: true, value: { op, ...pair.value } } : pair;
  }
  if (op === "XCHG") {
    const pair = parsePair(op, rest, symbols);
    if (!pair.ok) return pair;
    const { target, source } = pair.value;
    if (source.kind === "number") return fail("XCHG에는 숫자를 쓸 수 없습니다. 서로 바꿀 레지스터나 메모리를 쓰세요.");
    return { ok: true, value: { op, target, source } };
  }
  if (op === "LEA") {
    const pair = parsePair(op, rest, symbols);
    if (!pair.ok) return pair;
    const { target, source } = pair.value;
    if (target.kind !== "register" || !isMemory(source)) {
      return fail("LEA에는 레지스터와 메모리 주소를 차례로 쓰세요. 예: LEA R0, [R1+2]");
    }
    return { ok: true, value: { op, target, source } };
  }
  if (includes(SHIFTS, op) || includes(DOUBLE_SHIFTS, op)) return parseShift(op, rest, symbols);

  if (op === "PUSH" || op === "POP" || includes(UNARY_OPS, op) || includes(PAIR_OPS, op)) {
    const args = splitArguments(rest);
    if (args.length !== 1 || args[0] === "") return fail(`${op} 뒤에는 값 하나를 쓰세요. 예: ${op} R0`);
    const operand = parseOperand(args[0], symbols);
    if (!operand.ok) return operand;
    const { value } = operand;
    if (op === "PUSH") return { ok: true, value: { op, source: value } };
    if (value.kind === "number") return fail(`${op}에는 숫자를 쓸 수 없습니다. 레지스터나 메모리를 쓰세요. 예: ${op} R2`);
    if (op === "POP") {
      // x86은 SP를 늘린 뒤에 주소를 계산해서 결과를 예상하기 어렵다. 배우는 데 필요하지 않아 막는다.
      if (value.kind === "stack") return fail("POP으로 꺼낸 값을 SP로 찾은 칸에 넣을 수는 없습니다. 레지스터로 꺼내세요.");
      return { ok: true, value: { op, target: value } };
    }
    if (includes(UNARY_OPS, op)) return { ok: true, value: { op, target: value } };
    return { ok: true, value: { op, source: value } };
  }
  return fail(`쓸 수 없는 명령어입니다: ${word}. 예제의 명령어와 철자를 비교해 보세요.`);
}

function parseRepeat(repeat: Repeat, rest: string): Parsed<Body> {
  const op = rest.toUpperCase();
  if (!includes(STRING_OPS, op)) return fail(`${repeat} 뒤에는 ${STRING_OPS.join(", ")} 중 하나를 쓰세요.`);
  const compares = op === "CMPSB" || op === "SCASB";
  if (compares && repeat === "REP") return fail(`${op} 앞에는 REPE(같은 동안)나 REPNE(다른 동안)를 쓰세요.`);
  if (!compares && repeat !== "REP") return fail(`${op}는 값을 비교하지 않습니다. 앞에 REP를 쓰세요.`);
  return { ok: true, value: { op, repeat } };
}

function parseShiftCount(op: Shift, text: string, symbols: Symbols): Parsed<ShiftInstruction["count"]> {
  const name = text.toUpperCase();
  if (name === "R3") return { ok: true, value: { kind: "register", name } };
  if (isRegisterName(name)) return fail(`이동 횟수에 쓸 수 있는 레지스터는 R3뿐입니다. x86에서도 CL만 쓸 수 있습니다: ${text}`);
  // 여덟 칸부터는 남는 비트가 없으므로 숫자를 잘못 쓴 것으로 본다.
  const count = evaluateNumber(text, symbols, 0, 7, "이동 횟수");
  return count.ok ? { ok: true, value: { kind: "number", value: count.value } } : count;
}

function parseShift(op: Shift, rest: string, symbols: Symbols): Parsed<Body> {
  const args = splitArguments(rest);
  const isDouble = op === "SHLD" || op === "SHRD";
  if (args.length !== (isDouble ? 3 : 2) || args.includes("")) {
    return fail(`${op}의 형식을 확인하세요. 예: ${op} R0, ${isDouble ? "R1, " : ""}1`);
  }
  const target = parseOperand(args[0], symbols);
  if (!target.ok) return target;
  if (target.value.kind === "number") return fail(`${op}의 첫 번째 자리에는 레지스터나 메모리를 쓰세요.`);
  const count = parseShiftCount(op, args[args.length - 1], symbols);
  if (!count.ok) return count;
  if (!isDouble) return { ok: true, value: { op, target: target.value, count: count.value } };
  const name = args[1].toUpperCase();
  if (!isRegisterName(name)) return fail(`${op}의 두 번째 자리에는 비트를 가져올 레지스터를 쓰세요.`);
  return { ok: true, value: { op, target: target.value, count: count.value, source: { kind: "register", name } } };
}

function parsePair(op: string, rest: string, symbols: Symbols): Parsed<{ target: Place; source: Operand }> {
  const parts = splitArguments(rest);
  if (parts.length !== 2 || parts.includes("")) {
    return fail(`${op}에는 값 두 개를 쉼표로 나눠 써야 합니다. 예: ${op} R0, ${op === "XCHG" ? "R1" : op === "LEA" ? "[R1+2]" : "5"}`);
  }

  const target = parseOperand(parts[0], symbols);
  if (!target.ok) return target;
  if (target.value.kind === "number") {
    return fail(`${op}의 첫 번째 자리에는 숫자를 쓸 수 없습니다. 레지스터나 메모리를 쓰세요.`);
  }
  const source = parseOperand(parts[1], symbols);
  if (!source.ok) return source;
  if (isMemory(target.value) && isMemory(source.value)) {
    return fail(`${op}의 두 자리에 모두 메모리를 쓸 수는 없습니다. 한쪽은 레지스터로 옮겨서 쓰세요.`);
  }
  return { ok: true, value: { target: target.value, source: source.value } };
}

function parseOperand(text: string, symbols: Symbols): Parsed<Operand> {
  // 이 CPU의 메모리는 모두 1바이트라 BYTE PTR은 있으나 없으나 같다.
  const clean = text.replace(/^BYTE\s+PTR\b\s*/i, "");
  const upper = clean.toUpperCase();
  if (isRegisterName(upper)) return { ok: true, value: { kind: "register", name: upper } };

  const hasBracket = indexOutsideQuotes(clean, "[") >= 0 || indexOutsideQuotes(clean, "]") >= 0;
  if (hasBracket) return parseMemory(clean, symbols);

  const result = evaluate(clean, symbols);
  if (!result.ok) return result;
  const { registers, data, value } = result.value;
  if (registers.length > 0) return fail(`레지스터로 주소를 계산하려면 대괄호로 감싸세요: ${text}. 예: [R1+2]`);
  // 데이터의 이름은 주소가 아니라 그 칸에 든 값을 뜻한다. MOV R0, nums는 MOV R0, [nums]와 같다.
  if (data !== null) return direct(value, clean);
  const byte = evaluateByte(clean, symbols);
  return byte.ok ? { ok: true, value: { kind: "number", value: byte.value } } : byte;
}

/** [10], [R1], [R1+R2], [nums+R1], nums[R1], [SP+1] */
function parseMemory(text: string, symbols: Symbols): Parsed<Operand> {
  const parts = /^([^[\]]*)\[([^[\]]*)\]$/.exec(text);
  if (!parts || parts[2].trim() === "") {
    return fail(`알 수 없는 메모리 주소입니다: ${text}. [10], [R1], [R1+R2], [nums+R1], [SP+1]처럼 쓰세요.`);
  }
  const source = parts[1].trim() === "" ? parts[2].trim() : `${parts[1].trim()}+${parts[2].trim()}`;
  const result = evaluate(source, symbols);
  if (!result.ok) return result;
  const { registers, data, value: offset } = result.value;

  const [first, second] = registers;
  if (first === undefined) return direct(offset, data === null ? undefined : source);
  if (first === "SP" && second === undefined && data === null && offset >= 0) {
    return { ok: true, value: { kind: "stack", offset } };
  }
  if (isRegisterName(first) && (second === undefined || isRegisterName(second)) && registers.length <= 2) {
    return {
      ok: true,
      value: {
        kind: "indirect", name: first,
        ...(second !== undefined && { index: second }),
        ...((offset !== 0 || data !== null) && { offset }),
        ...(data !== null && { data }),
      },
    };
  }
  return fail(`쓸 수 없는 메모리 주소입니다: ${text}. 레지스터는 두 개까지, SP에는 0 이상의 숫자만 더할 수 있습니다.`);
}

function direct(address: number, name?: string): Parsed<Operand> {
  if (address < 0 || address > MAX_BYTE) return fail(`없는 메모리 주소입니다: ${address}. 주소는 0부터 ${MAX_BYTE}까지입니다.`);
  return { ok: true, value: { kind: "direct", address, ...(name !== undefined && { name }) } };
}

function isMemory(operand: Operand): operand is MemoryOperand {
  return operand.kind !== "number" && operand.kind !== "register";
}
