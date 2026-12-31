import { calculate, calculatePair, shouldJump } from "./cpu/alu";
import { addressOf, read } from "./cpu/operands";
import { signedByte } from "./cpu/state";
import type { Branch, Shift, CpuState, Instruction, Operand, Program } from "./cpu/types";
import type { Change } from "./simulator";

/**
 * 숫자를 소리 내어 읽었을 때 받침으로 끝나는지 본다.
 * 0(영, 십, 백), 1(일), 3(삼), 6(육), 7(칠), 8(팔)이 받침으로 끝난다.
 */
export function pick(value: number, withFinal: string, withoutFinal: string): string {
  return value + (/[013678]$/.test(String(value)) ? withFinal : withoutFinal);
}
const subject = (value: number) => pick(value, "이", "가");
const object = (value: number) => pick(value, "을", "를");
const and = (value: number) => pick(value, "과", "와");

/** 방금 실행한 명령어를 한 문장으로 설명한다. 실행하기 전과 후의 상태만 보고 만든다. */
export function explainStep(
  instruction: Instruction,
  before: CpuState,
  after: CpuState,
  program: Program,
): string {
  if ("count" in instruction) {
    const { target, op, count } = instruction;
    if (!count) return "이동 횟수가 0이라 값과 플래그를 그대로 두었습니다.";
    const old = bits(read(target, before));
    const result = bits(read(target, after, before));
    return `${placeText(target, before)} · ${old} → ${result}. ${shiftRule[op]} CF는 ${Number(before.carry)} → ${Number(after.carry)}입니다.`;
  }
  switch (instruction.op) {
    case "CBW":
      return `R0의 부호 비트 ${before.registers.R0 >>> 7}로 R1을 채웠습니다. R1:R0을 부호 있게 읽으면 ${signedByte(before.registers.R0)}입니다.`;
    case "CLC": return "CF를 0으로 지웠습니다. Z는 그대로입니다.";
    case "STC": return "CF를 1로 설정했습니다. Z는 그대로입니다.";
    case "ADC":
    case "SBB": {
      const { target, source, op } = instruction;
      const sign = op === "ADC" ? "+" : "−";
      const left = read(target, before);
      const right = read(source, before);
      const { raw, value: result } = calculate(op, left, right, before.carry);
      const equation = `${left} ${sign} ${right} ${sign} ${Number(before.carry)}(이전 CF) = ${raw}`;
      return `${equation}. ${placeText(target, before)}에 ${object(result)} 저장하고 CF를 ${Number(after.carry)}로 정했습니다.`;
    }
    case "AND":
    case "OR":
    case "XOR":
    case "TEST": {
      const { op, source, target } = instruction;
      const a = read(target, before);
      const b = read(source, before);
      const saved = op === "TEST" ? "결과는 저장하지 않습니다." : `${placeText(target, before)}에 저장했습니다.`;
      const { value: result } = calculate(op, a, b, before.carry);
      return `${bits(a)} ${op === "TEST" ? "AND" : op} ${bits(b)} = ${bits(result)}. ${saved} Z는 ${Number(after.zero)}, CF는 0입니다.`;
    }
    case "NOT":
      return `${placeText(instruction.target, before)}의 각 비트를 반전했습니다. ${bits(read(instruction.target, before))} → ${bits(read(instruction.target, after, before))}. 플래그는 그대로입니다.`;
    case "MUL":
    case "IMUL":
    case "DIV":
    case "IDIV": {
      const pair = calculatePair(instruction.op, before, read(instruction.source, before));
      if (!pair.ok) return pair.message;
      if (pair.remainder !== undefined) {
        return `R1:R0을 하나로 읽어 ${pair.left} ÷ ${pair.right} 연산을 했습니다. R0에는 몫 ${object(pair.result)}, R1에는 나머지 ${object(pair.remainder)} 저장했습니다.`;
      }
      return `${pair.left} × ${pair.right} = ${pair.result}. 상위 바이트 R1은 ${pair.high}, 하위 바이트 R0은 ${pair.low}입니다. 곱이 ${instruction.op === "IMUL" ? "부호 있는" : "부호 없는"} 8비트 범위${pair.carry ? "를 넘어 CF가 1입니다." : "에 들어 CF가 0입니다."}`;
    }
    case "CALL":
      return `복귀 주소 ${object(before.pc + 1)} 스택 ${after.sp}번 칸에 저장하고 ${lineOf(program, after.pc)}행(${instruction.label})으로 이동했습니다.`;
    case "RET": {
      const cleanup = instruction.bytes ? `인수 ${instruction.bytes}바이트를 정리한 뒤 ` : "";
      if (before.calls.at(-1)?.slot !== before.sp) {
        return `스택 ${before.sp}번 칸의 ${object(after.pc)} PC에 넣었습니다. CALL이 저장한 복귀 주소가 아니므로 PUSH와 POP의 짝을 확인하세요.`;
      }
      return `스택 ${before.sp}번 칸에서 복귀 주소 ${object(after.pc)} 꺼냈습니다. ${cleanup}${after.halted ? "실행을 마쳤습니다." : `${lineOf(program, after.pc)}행으로 돌아왔습니다.`}`;
    }
    case "JZ":
    case "JC":
    case "JNC":
    case "JA":
    case "JAE":
    case "JB":
    case "JBE": {
      const condition = jumpRule[instruction.op];
      return shouldJump(instruction.op, before)
        ? `${condition} 조건에 맞아 ${lineOf(program, after.pc)}행(${instruction.label})으로 이동했습니다.`
        : `${condition} 조건에 맞지 않아 점프하지 않았습니다.`;
    }
    case "MOV": {
      const value = read(instruction.source, before);
      return `${sourceText(instruction.source, before)}${object(value)} ${placeText(instruction.target, before)}에 넣었습니다.`;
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
      return `${change}, ${after.zero ? "결과가 0이라 Z가 켜졌습니다." : "Z는 꺼져 있습니다."}`;
    }

    case "CMP": {
      const left = read(instruction.target, before);
      const right = read(instruction.source, before);
      return `${sourceText(instruction.target, before)}${and(left)} ${sourceText(instruction.source, before)}${subject(right)} ${
        after.zero ? "서로 같아서 Z가 켜졌습니다." : "서로 달라서 Z는 꺼져 있습니다."
      }`;
    }

    case "JMP":
      return `${lineOf(program, instruction.destination)}행(${instruction.label})으로 이동했습니다.`;

    case "JNZ":
      return before.zero
        ? "Z가 켜져 있어서 이동하지 않고 다음 줄로 넘어갔습니다."
        : `Z가 꺼져 있어서 ${lineOf(program, instruction.destination)}행(${instruction.label})으로 이동했습니다.`;

    case "PUSH": {
      const value = read(instruction.source, before);
      return `${sourceText(instruction.source, before)}${object(value)} 스택 맨 위인 ${after.sp}번 칸에 넣었습니다.`;
    }

    case "POP":
      return `스택 맨 위인 ${before.sp}번 칸에서 ${object(before.memory[before.sp])} 꺼내 ${instruction.target.name}에 넣었습니다.`;

    case "HLT":
      return "프로그램을 끝냈습니다.";
  }
}

/** 방금 실행한 행 옆에 빨간 펜으로 적을 짧은 말 */
export function noteStep(
  instruction: Instruction,
  before: CpuState,
  after: CpuState,
  change: Change | null,
  program: Program,
): string {
  if (instruction.op === "MUL" || instruction.op === "IMUL" || instruction.op === "DIV" || instruction.op === "IDIV") {
    return `R1:R0 = ${after.registers.R1}:${after.registers.R0}`;
  }
  if (change) {
    const place = change.kind === "memory" ? `${change.address}번 칸 ` : "";
    return `${place}${change.before} → ${change.after}`;
  }
  if (instruction.op === "CMP") return after.zero ? "Z 켜짐" : "Z 꺼짐";
  if ("destination" in instruction && shouldJump(instruction.op, before)) {
    return `${lineOf(program, instruction.destination)}행으로`;
  }
  if (instruction.op === "RET" && !after.halted) return `${lineOf(program, after.pc)}행으로`;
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
      return `${operand.address}번 칸`;
    case "stack":
      return `SP(${state.sp}) + ${operand.offset}로 찾은 ${addressOf(operand, state)}번 칸`;
    case "indirect": {
      if (operand.index) {
        return `${operand.name}(${state.registers[operand.name]}) + ${operand.index}(${state.registers[operand.index]})로 찾은 ${addressOf(operand, state)}번 칸`;
      }
      const register = operand.name === "R2" ? "R2가" : `${operand.name}이`;
      return `${register} 가리키는 ${state.registers[operand.name]}번 칸`;
    }
  }
}

const bits = (value: number) => value.toString(2).padStart(8, "0");

const shiftRule: Record<Shift, string> = {
  SHL: "왼쪽으로 밀고 오른쪽을 0으로 채웠습니다.",
  SHR: "오른쪽으로 밀고 왼쪽을 0으로 채웠습니다.",
  SAR: "오른쪽으로 밀면서 부호 비트를 유지했습니다.",
  ROL: "왼쪽에서 나온 비트를 오른쪽 끝과 CF에 복사했습니다.",
  ROR: "오른쪽에서 나온 비트를 왼쪽 끝과 CF에 복사했습니다.",
  RCL: "매번 이전 CF를 오른쪽에 넣고 왼쪽에서 나온 비트를 새 CF로 썼습니다.",
  RCR: "매번 이전 CF를 왼쪽에 넣고 오른쪽에서 나온 비트를 새 CF로 썼습니다.",
  SHLD: "왼쪽으로 밀고 원본의 상위 비트를 복사했습니다.",
  SHRD: "오른쪽으로 밀고 원본의 하위 비트를 복사했습니다.",
};

const jumpRule: Record<Exclude<Branch, "JMP" | "CALL" | "JNZ">, string> = {
  JZ: "Z = 1", JC: "CF = 1", JNC: "CF = 0",
  JB: "CF = 1", JAE: "CF = 0", JA: "CF = 0이고 Z = 0", JBE: "CF = 1 또는 Z = 1",
};
