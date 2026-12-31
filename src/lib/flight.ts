import { addressOf, read } from "./cpu/operands";
import type { CpuState, Instruction, Operand } from "./cpu/types";

/** 값이 화면에서 움직이는 길. from과 to는 화면 요소의 data-spot 값이다. */
export type Flight = { from: string; to: string; value: number };

/** MOV, PUSH, POP처럼 값을 옮기는 명령어만 움직임이 있다. 나머지는 null */
export function getFlight(instruction: Instruction, before: CpuState, after: CpuState): Flight | null {
  switch (instruction.op) {
    case "MOV": {
      const to = spotOf(instruction.target, before, instruction.line);
      const from = spotOf(instruction.source, before, instruction.line);
      return { from, to, value: read(instruction.target, after, before) };
    }
    case "CALL":
    case "PUSH":
      return {
        from: instruction.op === "CALL" ? "pc" : spotOf(instruction.source, before, instruction.line),
        to: `stack-${after.sp}`,
        value: after.memory[after.sp],
      };
    case "RET":
      return { from: "stack", to: "pc", value: after.pc };
    case "POP":
      // 꺼낸 칸은 이미 스택 그림에서 사라졌으므로 스택 상자에서 출발한다.
      return { from: "stack", to: `register-${instruction.target.name}`, value: before.memory[before.sp] };
    default:
      return null;
  }
}

function spotOf(operand: Operand, before: CpuState, line: number): string {
  switch (operand.kind) {
    case "number":
      return `line-${line}`;
    case "register":
      return `register-${operand.name}`;
    case "direct":
    case "stack":
    case "indirect":
      return `memory-${addressOf(operand, before)}`;
  }
}
