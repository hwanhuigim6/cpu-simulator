import { calculate, calculatePair } from "./cpu/alu";
import { keepsLooping, keepsRepeating } from "./cpu/executor";
import { isJump, JUMPS } from "./cpu/jumps";
import { addressOf, read, shiftCount } from "./cpu/operands";
import { signedByte } from "./cpu/state";
import type { CpuState, Instruction, Loop, Operand, Program, Shift, StringOp } from "./cpu/types";
import { flagText } from "./flags";
import { and, object, subject, toward, withMinus } from "./korean";
import type { Change } from "./simulator";

/** 방금 실행한 명령어를 설명한다. 실행하기 전과 후의 상태만 보고 만든다. */
export function explainStep(
  instruction: Instruction,
  before: CpuState,
  after: CpuState,
  program: Program,
): string {
  const { registers, memory } = before;
  if ("count" in instruction) {
    const { target, op } = instruction;
    const count = shiftCount(instruction, before);
    if (!count) return "이동 횟수가 0이라 값과 플래그를 그대로 두었습니다.";
    const amount = instruction.count.kind === "number" ? ""
      : registers.R3 > 31 ? `R3의 값 ${registers.R3}에서 아래 다섯 비트만 써서 ${count}칸입니다. ` : `R3의 값만큼 ${count}칸입니다. `;
    const old = bits(read(target, before));
    const result = bits(read(target, after, before));
    return `${placeText(target, before)} · ${old} → ${result}. ${amount}${shiftRule[op]} CF는 ${Number(before.carry)} → ${Number(after.carry)}입니다.`;
  }
  const { op } = instruction;
  if (isJump(op) && "label" in instruction) {
    const { when, means } = JUMPS[op];
    // CMP 바로 다음 줄일 때만 플래그의 조건을 두 값의 크기로 바꿔 말할 수 있다.
    const meaning = program[before.pc - 1]?.op === "CMP" ? `, 곧 ${means}` : "";
    return `${when}${meaning} 이동합니다. ${JUMPS[op].test(before)
      ? `조건에 맞아 ${lineOf(program, after.pc)}행(${instruction.label})으로 이동했습니다.`
      : "조건에 맞지 않아 다음 줄로 넘어갔습니다."}`;
  }

  switch (instruction.op) {
    case "HLT": return "프로그램을 끝냈습니다.";
    case "NOP": return "아무 일도 하지 않고 다음 줄로 넘어갔습니다.";
    case "CLC": return "CF를 0으로 지웠습니다. 다른 플래그는 그대로입니다.";
    case "STC": return "CF를 1로 설정했습니다. 다른 플래그는 그대로입니다.";
    case "CMC": return `CF를 ${Number(before.carry)}에서 ${Number(after.carry)}로 뒤집었습니다. 다른 플래그는 그대로입니다.`;
    case "CBW":
      return `R0의 부호 비트 ${registers.R0 >>> 7}로 R1을 채웠습니다. R1:R0을 부호 있게 읽으면 ${withMinus(signedByte(registers.R0))}입니다.`;

    case "MOV": {
      const value = read(instruction.source, before);
      return `${sourceText(instruction.source, before)}${object(value)} ${placeText(instruction.target, before)}에 넣었습니다.`;
    }
    case "LEA": {
      const { source, target } = instruction;
      return `${placeText(source, before)}의 주소 ${object(addressOf(source, before))} ${target.name}에 넣었습니다. 메모리의 값은 읽지 않았습니다.`;
    }
    case "XCHG": {
      const { source, target } = instruction;
      return `${placeText(target, before)}의 ${and(read(target, before))} ${placeText(source, before)}의 ${object(read(source, before))} 맞바꿨습니다.`;
    }

    case "ADD":
    case "SUB": {
      const isAdd = instruction.op === "ADD";
      const left = read(instruction.target, before);
      const right = read(instruction.source, before);
      const result = read(instruction.target, after, before);
      const place = placeText(instruction.target, before);
      const action = `${place}${isAdd ? "에" : "에서"} ${sourceText(instruction.source, before)}${object(right)} ${isAdd ? "더" : "빼"}`;
      const isWrapped = isAdd ? left + right > 255 : left < right;

      const change = isWrapped
        ? `${action}${isAdd ? "하니 255를 넘어서" : "니 0보다 작아져서"} ${subject(result)} 되었고`
        : left === result
          ? `${action}${isAdd ? "했지만" : "도"} 값은 그대로 ${result}이고`
          : `${action}${isAdd ? "해서" : "서"} ${subject(left)} ${subject(result)} 되었고`;
      return `${change}, ${after.zero ? "결과가 0이라 ZF가 켜졌습니다." : "ZF는 꺼져 있습니다."}`;
    }
    case "INC":
    case "DEC": {
      const isAdd = instruction.op === "INC";
      const old = read(instruction.target, before);
      const result = read(instruction.target, after, before);
      return `${placeText(instruction.target, before)}${isAdd ? "에 1을 더해서" : "에서 1을 빼서"} ${subject(old)} ${subject(result)} 되었습니다. CF는 바꾸지 않습니다.`;
    }
    case "NEG": {
      const old = read(instruction.target, before);
      const result = read(instruction.target, after, before);
      return `0에서 ${placeText(instruction.target, before)}의 값 ${object(old)} 뺐습니다. 부호 있게 보면 ${subject(withMinus(signedByte(old)))} ${subject(withMinus(signedByte(result)))} 되었습니다.`;
    }
    case "NOT":
      return `${placeText(instruction.target, before)}의 각 비트를 반전했습니다. ${bits(read(instruction.target, before))} → ${bits(read(instruction.target, after, before))}. 플래그는 그대로입니다.`;
    case "ADC":
    case "SBB": {
      const { target, source } = instruction;
      const sign = instruction.op === "ADC" ? "+" : "−";
      const left = read(target, before);
      const right = read(source, before);
      const { raw, value: result } = calculate(instruction.op, left, right, before.carry);
      const equation = `${left} ${sign} ${right} ${sign} ${Number(before.carry)}(이전 CF) = ${withMinus(raw)}`;
      return `${equation}. ${placeText(target, before)}에 ${object(result)} 저장하고 CF를 ${toward(Number(after.carry))} 정했습니다.`;
    }
    case "CMP": {
      const left = read(instruction.target, before);
      const right = read(instruction.source, before);
      return `${sourceText(instruction.target, before)}${and(left)} ${sourceText(instruction.source, before)}${subject(right)} ${
        after.zero ? "서로 같아서 ZF가 켜졌습니다." : "서로 달라서 ZF는 꺼져 있습니다."
      }`;
    }
    case "AND":
    case "OR":
    case "XOR":
    case "TEST": {
      const { source, target } = instruction;
      const a = read(target, before);
      const b = read(source, before);
      const saved = instruction.op === "TEST" ? "결과는 저장하지 않습니다." : `${placeText(target, before)}에 저장했습니다.`;
      const { value: result } = calculate(instruction.op, a, b, before.carry);
      return `${bits(a)} ${instruction.op === "TEST" ? "AND" : instruction.op} ${bits(b)} = ${bits(result)}. ${saved} ZF는 ${Number(after.zero)}, CF는 0입니다.`;
    }
    case "MUL":
    case "IMUL":
    case "DIV":
    case "IDIV": {
      const pair = calculatePair(instruction.op, before, read(instruction.source, before));
      if (!pair.ok) return pair.message;
      if (pair.remainder !== undefined) {
        return `R1:R0을 하나로 읽어 ${withMinus(pair.left)} ÷ ${withMinus(pair.right)} 연산을 했습니다. R0에는 몫 ${object(withMinus(pair.result))}, R1에는 나머지 ${object(withMinus(pair.remainder))} 저장했습니다.`;
      }
      return `${withMinus(pair.left)} × ${withMinus(pair.right)} = ${withMinus(pair.result)}. 상위 바이트 R1은 ${pair.high}, 하위 바이트 R0은 ${pair.low}입니다. 곱이 ${instruction.op === "IMUL" ? "부호 있는" : "부호 없는"} 8비트 범위${pair.carry ? "를 넘어 CF와 OF가 1입니다." : "에 들어 CF와 OF가 0입니다."}`;
    }

    case "JMP":
      return `${lineOf(program, instruction.destination)}행(${instruction.label})으로 이동했습니다.`;
    case "CALL":
      return `복귀 주소 ${object(before.pc + 1)} 스택 ${after.sp}번 칸에 저장하고 ${lineOf(program, after.pc)}행(${instruction.label})으로 이동했습니다.`;
    case "RET": {
      if (before.calls.at(-1)?.slot !== before.sp) {
        return `스택 ${before.sp}번 칸의 ${object(after.pc)} PC에 넣었습니다. CALL이 저장한 복귀 주소가 아니므로 PUSH와 POP의 짝을 확인하세요.`;
      }
      const cleanup = instruction.bytes ? `인수 ${instruction.bytes}바이트를 정리한 뒤 ` : "";
      return `스택 ${before.sp}번 칸에서 복귀 주소 ${object(after.pc)} 꺼냈습니다. ${cleanup}${after.halted ? "실행을 마쳤습니다." : `${lineOf(program, after.pc)}행으로 돌아왔습니다.`}`;
    }
    case "LOOP":
    case "LOOPE":
    case "LOOPZ":
    case "LOOPNE":
    case "LOOPNZ": {
      const count = after.registers.R3;
      const left = `R3에서 1을 ${registers.R3 === 0 ? "빼니 0보다 작아져서" : "빼서"} ${subject(registers.R3)} ${subject(count)} 되었습니다.`;
      if (keepsLooping(instruction.op, after)) {
        return `${left} 0이 아니${loopRule[instruction.op]}라서 ${lineOf(program, after.pc)}행(${instruction.label})으로 돌아갔습니다.`;
      }
      return `${left} ${count === 0 ? "0이 되어" : `ZF가 ${toward(Number(after.zero))} 정해져 있어서`} 반복을 끝냈습니다.`;
    }

    case "PUSH": {
      const value = read(instruction.source, before);
      return `${sourceText(instruction.source, before)}${object(value)} 스택 맨 위인 ${after.sp}번 칸에 넣었습니다.`;
    }
    case "POP":
      return `스택 맨 위인 ${before.sp}번 칸에서 ${object(memory[before.sp])} 꺼내 ${placeText(instruction.target, before)}에 넣었습니다.`;
    case "PUSHF":
      return `${flagText(before)}을 한 바이트 ${toward(after.memory[after.sp])} 묶어 스택 ${after.sp}번 칸에 넣었습니다.`;
    case "POPF":
      return `스택 ${before.sp}번 칸의 ${object(memory[before.sp])} 꺼내 플래그를 ${flagText(after)}로 되돌렸습니다.`;

    case "MOVSB":
    case "LODSB":
    case "STOSB":
    case "CMPSB":
    case "SCASB": {
      const { repeat } = instruction;
      if (repeat && registers.R3 === 0) return "R3이 0이라 한 번도 실행하지 않고 다음 줄로 넘어갔습니다.";
      const done = stringText(instruction.op, before);
      if (!repeat) return done;
      const left = after.registers.R3;
      if (keepsRepeating(instruction.op, repeat, after)) return `${done} R3이 ${toward(left)} 줄었고, 0이 아니라서 같은 명령을 다시 실행합니다.`;
      return `${done} ${left === 0 ? "R3이 0이 되어" : `두 값이 ${after.zero ? "같아서" : "달라서"} R3이 ${left} 남았지만`} 반복을 끝냈습니다.`;
    }
  }
  return "";
}

/** 방금 실행한 행 옆에 빨간 펜으로 적을 짧은 말 */
export function noteStep(
  instruction: Instruction,
  before: CpuState,
  after: CpuState,
  changes: readonly Change[],
  program: Program,
): string {
  const { op } = instruction;
  if (op === "MUL" || op === "IMUL" || op === "DIV" || op === "IDIV") {
    return `R1:R0 = ${after.registers.R1}:${after.registers.R0}`;
  }
  if (op === "XCHG") return `${read(instruction.target, before)} ↔ ${read(instruction.source, before)}`;
  if (op === "CMP" || op === "CMPSB" || op === "SCASB") return after.zero ? "ZF 켜짐" : "ZF 꺼짐";
  // 문자열 명령은 값과 함께 주소를 담은 레지스터도 바꾼다. 옮긴 값을 적는 편이 알아보기 쉽다.
  const change = changes.find(({ kind }) => kind === "memory") ?? changes[0];
  if (change) {
    const place = change.kind === "memory" ? `${change.address}번 칸 ` : op.startsWith("LOOP") ? "R3 " : "";
    return `${place}${change.before} → ${change.after}`;
  }
  // 바로 다음 명령으로 이동할 때도 있어서 PC가 얼마나 바뀌었는지로는 알 수 없다.
  const isTaken = !isJump(op) || JUMPS[op].test(before);
  if (("destination" in instruction || op === "RET") && isTaken && !after.halted) {
    return `${lineOf(program, after.pc)}행으로`;
  }
  if (before.carry !== after.carry) return `CF → ${Number(after.carry)}`;
  return "";
}

function lineOf(program: Program, pc: number): number {
  return program[pc].line;
}

/** 값 앞에 붙일 말. 숫자를 직접 썼으면 붙일 말이 없다. */
function sourceText(operand: Operand, state: CpuState): string {
  return operand.kind === "number" ? "" : `${placeText(operand, state)}의 값 `;
}

function placeText(operand: Operand, state: CpuState): string {
  switch (operand.kind) {
    case "number":
      return String(operand.value);
    case "register":
      return operand.name;
    case "direct":
      return operand.name ? `${operand.name}(${operand.address}번 칸)` : `${operand.address}번 칸`;
    case "stack":
      return `SP(${state.sp}) + ${toward(operand.offset)} 찾은 ${addressOf(operand, state)}번 칸`;
    case "indirect": {
      const { name, index, offset = 0, data } = operand;
      if (!index && !data && offset === 0) return `${subject(name)} 가리키는 ${state.registers[name]}번 칸`;
      const rest = offset - (data?.address ?? 0);
      const terms = [
        ...(data ? [`${data.name}(${data.address})`] : []),
        `${name}(${state.registers[name]})`,
        ...(index ? [`${index}(${state.registers[index]})`] : []),
      ].join(" + ");
      const sum = rest === 0 ? `${terms}로` : `${terms} ${rest < 0 ? "−" : "+"} ${toward(Math.abs(rest))}`;
      return `${sum} 찾은 ${addressOf(operand, state)}번 칸`;
    }
  }
}

/** 문자열 명령이 한 번에 하는 일 */
function stringText(op: StringOp, { registers: { R0, R1, R2 }, memory }: CpuState): string {
  switch (op) {
    case "MOVSB":
      return `R1이 가리키는 ${R1}번 칸의 ${object(memory[R1])} R2가 가리키는 ${R2}번 칸에 복사하고, R1과 R2를 다음 칸으로 옮겼습니다.`;
    case "LODSB":
      return `R1이 가리키는 ${R1}번 칸의 ${object(memory[R1])} R0에 넣고, R1을 다음 칸으로 옮겼습니다.`;
    case "STOSB":
      return `R0의 값 ${object(R0)} R2가 가리키는 ${R2}번 칸에 넣고, R2를 다음 칸으로 옮겼습니다.`;
    case "CMPSB":
      return `R1이 가리키는 ${R1}번 칸의 ${and(memory[R1])} R2가 가리키는 ${R2}번 칸의 ${object(memory[R2])} 비교하고, R1과 R2를 다음 칸으로 옮겼습니다.`;
    case "SCASB":
      return `R0의 값 ${and(R0)} R2가 가리키는 ${R2}번 칸의 ${object(memory[R2])} 비교하고, R2를 다음 칸으로 옮겼습니다.`;
  }
}

const bits = (value: number) => value.toString(2).padStart(8, "0");

/** "0이 아니"와 "라서" 사이에 넣을 조건 */
const loopRule: Record<Loop, string> = {
  LOOP: "",
  LOOPE: "고 ZF가 1이",
  LOOPZ: "고 ZF가 1이",
  LOOPNE: "고 ZF가 0이",
  LOOPNZ: "고 ZF가 0이",
};

const LEFT = "왼쪽으로 밀고 오른쪽을 0으로 채웠습니다.";
const shiftRule: Record<Shift, string> = {
  SHL: LEFT,
  SAL: LEFT,
  SHR: "오른쪽으로 밀고 왼쪽을 0으로 채웠습니다.",
  SAR: "오른쪽으로 밀면서 부호 비트를 유지했습니다.",
  ROL: "왼쪽에서 나온 비트를 오른쪽 끝과 CF에 복사했습니다.",
  ROR: "오른쪽에서 나온 비트를 왼쪽 끝과 CF에 복사했습니다.",
  RCL: "매번 이전 CF를 오른쪽에 넣고 왼쪽에서 나온 비트를 새 CF로 썼습니다.",
  RCR: "매번 이전 CF를 왼쪽에 넣고 오른쪽에서 나온 비트를 새 CF로 썼습니다.",
  SHLD: "왼쪽으로 밀고 원본의 상위 비트를 복사했습니다.",
  SHRD: "오른쪽으로 밀고 원본의 하위 비트를 복사했습니다.",
};
