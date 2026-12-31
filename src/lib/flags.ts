import { calculate, calculatePair, shiftBits, shouldJump } from "./cpu/alu";
import { read } from "./cpu/operands";
import type { Branch, CpuState, Instruction } from "./cpu/types";
import { pick } from "./explain";

/** 플래그를 바꾸는 명령은 Z와 CF의 이유를 따로, 바꾸지 않는 명령은 한 문장으로 알려 준다. */
export type FlagReport = { zero: string; carry: string } | { note: string };

/** 명령이 끝난 뒤의 Z와 CF가 왜 그 값인지 설명한다. 명령을 실행하기 직전의 상태만 보고 만든다. */
export function explainFlags(instruction: Instruction, before: CpuState): FlagReport {
  if ("count" in instruction) {
    const { op, target, count } = instruction;
    if (count === 0) return { note: "이동 횟수가 0이라 Z와 CF를 바꾸지 않습니다." };
    const source = "source" in instruction ? read(instruction.source, before) : 0;
    const { value, carry } = shiftBits(op, read(target, before), count, before, source);
    const isRotate = op === "ROL" || op === "ROR" || op === "RCL" || op === "RCR";
    return {
      zero: isRotate ? "회전은 Z를 바꾸지 않습니다." : zeroReason(value),
      carry: `마지막으로 빠져나온 비트가 ${Number(carry)}입니다.`,
    };
  }

  switch (instruction.op) {
    case "ADD":
    case "ADC":
    case "SUB":
    case "SBB":
    case "CMP": {
      const { op, target, source } = instruction;
      const a = read(target, before);
      const b = read(source, before);
      const { raw, value, carry } = calculate(op, a, b, before.carry);
      const isAdd = op === "ADD" || op === "ADC";
      const sign = isAdd ? "+" : "−";
      const extra = op === "ADC" || op === "SBB" ? ` ${sign} ${Number(before.carry)}(이전 CF)` : "";
      const reason = isAdd
        ? carry ? "255를 넘어서 1입니다." : "255를 넘지 않아서 0입니다."
        : carry ? "0보다 작아 빌려 왔으므로 1입니다." : "빌려 오지 않아서 0입니다.";
      return { zero: zeroReason(value), carry: `${a} ${sign} ${b}${extra} = ${withMinus(raw)}. ${reason}` };
    }
    case "AND":
    case "OR":
    case "XOR":
    case "TEST": {
      const { op, target, source } = instruction;
      const { value } = calculate(op, read(target, before), read(source, before), before.carry);
      return { zero: zeroReason(value), carry: "논리 연산은 CF를 항상 0으로 만듭니다." };
    }
    case "MUL":
    case "IMUL": {
      const pair = calculatePair(instruction.op, before, read(instruction.source, before));
      if (!pair.ok) return { note: pair.message };
      const range = instruction.op === "MUL" ? "0~255" : "−128~127";
      return {
        zero: "이 CPU의 곱셈은 Z를 바꾸지 않습니다.",
        carry: `곱 ${withMinus(pair.result)}, ${range} 범위${pair.carry ? "를 벗어나서 1입니다." : "에 들어서 0입니다."}`,
      };
    }
    case "CLC":
      return { zero: "이 명령은 Z를 바꾸지 않습니다.", carry: "CF를 0으로 지우는 명령입니다." };
    case "STC":
      return { zero: "이 명령은 Z를 바꾸지 않습니다.", carry: "CF를 1로 정하는 명령입니다." };
    case "JZ":
    case "JNZ":
    case "JC":
    case "JB":
    case "JNC":
    case "JAE":
    case "JA":
    case "JBE": {
      const moved = shouldJump(instruction.op, before) ? "이동했습니다" : "이동하지 않았습니다";
      return {
        note: `플래그를 읽기만 합니다. ${JUMP_WHEN[instruction.op]} 이동하는 명령인데, Z가 ${Number(before.zero)}, CF가 ${Number(before.carry)}이라 ${moved}.`,
      };
    }
    default:
      return { note: `이 명령(${instruction.op})은 Z와 CF를 바꾸지 않습니다.` };
  }
}

const zeroReason = (value: number) =>
  value === 0 ? "결과가 0이라서 1입니다." : `결과가 ${pick(value, "이라서", "라서")} 0입니다.`;

/** 빼기 기호와 음수 부호가 같은 모양으로 보이게 한다. */
export const withMinus = (value: number) => (value < 0 ? `−${-value}` : String(value));

const JUMP_WHEN: Record<Exclude<Branch, "JMP" | "CALL">, string> = {
  JZ: "Z가 1이면",
  JNZ: "Z가 0이면",
  JC: "CF가 1이면",
  JB: "CF가 1이면",
  JNC: "CF가 0이면",
  JAE: "CF가 0이면",
  JA: "CF와 Z가 모두 0이면",
  JBE: "CF나 Z가 1이면",
};
