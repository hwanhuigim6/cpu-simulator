import { calculate, calculatePair, isRotate, shiftBits } from "./cpu/alu";
import { isJump, JUMPS } from "./cpu/jumps";
import { read, shiftCount } from "./cpu/operands";
import { signedByte, unpackFlags } from "./cpu/state";
import type { CpuState, Flags, Instruction } from "./cpu/types";
import { pick, withMinus } from "./korean";

/** 화면에 보여 주는 순서와 이름 */
export const FLAGS = [
  { name: "CF", key: "carry", label: "캐리" },
  { name: "ZF", key: "zero", label: "제로" },
  { name: "SF", key: "sign", label: "부호" },
  { name: "OF", key: "overflow", label: "오버플로" },
] as const satisfies readonly { name: string; key: keyof Flags; label: string }[];

export type FlagName = (typeof FLAGS)[number]["name"];
export type FlagReasons = Record<FlagName, string>;
/** 플래그를 정하는 명령은 네 플래그의 이유를 따로, 바꾸지 않는 명령은 한 문장으로 알려 준다. */
export type FlagReport = { reasons: FlagReasons } | { note: string };

/** 예: CF 1, ZF 0, SF 0, OF 1 */
export const flagText = (flags: Flags) => FLAGS.map(({ name, key }) => `${name} ${Number(flags[key])}`).join(", ");

/** 명령이 끝난 뒤의 플래그가 왜 그 값인지 설명한다. 명령을 실행하기 직전의 상태만 보고 만든다. */
export function explainFlags(instruction: Instruction, before: CpuState): FlagReport {
  if ("count" in instruction) {
    const { op, target } = instruction;
    const count = shiftCount(instruction, before);
    if (count === 0) return { note: "이동 횟수가 0이라 플래그를 바꾸지 않습니다." };
    const source = "source" in instruction ? read(instruction.source, before) : 0;
    const { value, carry, overflow } = shiftBits(op, read(target, before), count, before, source);
    const keeps = "회전은 이 플래그를 바꾸지 않습니다.";
    return {
      reasons: {
        CF: `마지막으로 빠져나온 비트가 ${Number(carry)}이라서 ${Number(carry)}입니다.`,
        ZF: isRotate(op) ? keeps : zeroReason(value),
        SF: isRotate(op) ? keeps : signReason(value),
        OF: count > 1 ? "두 칸 이상이면 x86에서도 정해져 있지 않아 그대로 둡니다."
          : `맨 앞 비트가 ${overflow ? "바뀌어서 1" : "그대로라서 0"}입니다.`,
      },
    };
  }

  switch (instruction.op) {
    case "ADD":
    case "ADC":
    case "SUB":
    case "SBB":
    case "CMP": {
      const { op, target, source } = instruction;
      return { reasons: arithmeticReasons(op, read(target, before), read(source, before), before.carry) };
    }
    case "NEG":
      return { reasons: arithmeticReasons("SUB", 0, read(instruction.target, before), false) };
    case "INC":
    case "DEC": {
      const reasons = arithmeticReasons(instruction.op === "INC" ? "ADD" : "SUB", read(instruction.target, before), 1, false);
      return { reasons: { ...reasons, CF: `${instruction.op}는 CF를 바꾸지 않습니다.` } };
    }
    case "CMPSB":
    case "SCASB": {
      if (instruction.repeat && before.registers.R3 === 0) return { note: "R3이 0이라 비교하지 않았으므로 플래그도 그대로입니다." };
      const { memory, registers: { R0, R1, R2 } } = before;
      return { reasons: arithmeticReasons("CMP", instruction.op === "SCASB" ? R0 : memory[R1], memory[R2], false) };
    }
    case "AND":
    case "OR":
    case "XOR":
    case "TEST": {
      const { op, target, source } = instruction;
      const { value } = calculate(op, read(target, before), read(source, before), false);
      const cleared = "논리 연산은 항상 0으로 만듭니다.";
      return { reasons: { CF: cleared, ZF: zeroReason(value), SF: signReason(value), OF: cleared } };
    }
    case "MUL":
    case "IMUL": {
      const pair = calculatePair(instruction.op, before, read(instruction.source, before));
      if (!pair.ok) return { note: pair.message };
      const range = instruction.op === "MUL" ? "0~255" : "−128~127";
      const reason = `곱 ${withMinus(pair.result)}. ${range}${pair.carry ? "를 벗어나서 1" : " 안이라서 0"}입니다.`;
      const keeps = "x86에서도 정해져 있지 않아 그대로 둡니다.";
      return { reasons: { CF: reason, ZF: keeps, SF: keeps, OF: reason } };
    }
    case "DIV":
    case "IDIV":
      return { note: "나눗셈 뒤의 플래그는 x86에서도 정해져 있지 않습니다. 여기서는 그대로 둡니다." };
    case "CLC": return { note: "CF만 0으로 지웁니다. 나머지 플래그는 그대로입니다." };
    case "STC": return { note: "CF만 1로 정합니다. 나머지 플래그는 그대로입니다." };
    case "CMC": return { note: `CF만 ${Number(before.carry)}에서 ${Number(!before.carry)}로 뒤집습니다. 나머지 플래그는 그대로입니다.` };
    case "POPF": return { note: `스택에서 꺼낸 값으로 플래그를 되돌렸습니다. ${flagText(unpackFlags(before.memory[before.sp]))}` };
    case "PUSHF": return { note: `플래그를 읽어 스택에 넣기만 합니다. ${flagText(before)}` };
    default:
      if (isJump(instruction.op)) {
        const { when, test } = JUMPS[instruction.op];
        return {
          note: `플래그를 읽기만 합니다. ${when} 이동하는 명령인데, ${flagText(before)}이라 ${test(before) ? "이동했습니다" : "이동하지 않았습니다"}.`,
        };
      }
      return { note: `이 명령(${instruction.op})은 플래그를 바꾸지 않습니다.` };
  }
}

/** 더하거나 뺀 뒤 네 플래그의 이유. 계산기도 같은 문장을 쓴다. */
export function arithmeticReasons(op: "ADD" | "ADC" | "SUB" | "SBB" | "CMP", a: number, b: number, carry: boolean): FlagReasons {
  const result = calculate(op, a, b, carry);
  const sign = op === "ADD" || op === "ADC" ? "+" : "−";
  const extra = op === "ADC" || op === "SBB" ? ` ${sign} ${Number(carry)}(이전 CF)` : "";
  const right = signedByte(b);
  const second = right < 0 ? `(${withMinus(right)})` : right;
  return {
    CF: `부호 없이 ${a} ${sign} ${b}${extra} = ${withMinus(result.raw)}. 0~255${result.carry ? "를 벗어나서 1" : " 안이라서 0"}입니다.`,
    ZF: zeroReason(result.value),
    SF: signReason(result.value),
    OF: `부호 있게 ${withMinus(signedByte(a))} ${sign} ${second}${extra} = ${withMinus(result.signed)}. −128~127${result.overflow ? "을 벗어나서 1" : " 안이라서 0"}입니다.`,
  };
}

const zeroReason = (value: number) =>
  value === 0 ? "결과가 0이라서 1입니다." : `결과가 ${pick(value, "이라서", "라서")} 0입니다.`;
const signReason = (value: number) => `결과의 맨 앞 비트가 ${value >>> 7}이라서 ${value >>> 7}입니다.`;
