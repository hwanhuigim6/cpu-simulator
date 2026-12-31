import { shiftBits } from "./cpu/alu";
import { read, shiftCount } from "./cpu/operands";
import type { CpuState, Instruction, ShiftInstruction } from "./cpu/types";
import { FLAGS } from "./flags";
import { changesBetween, type Simulator } from "./simulator";

const binary = (value: number) => value.toString(2).padStart(8, "0");

/** 원본 비트를 순서대로 가져오는 SHLD/SHRD를 위해 항상 처음 상태에서 n칸을 센다. */
export function traceShift(instruction: ShiftInstruction, before: CpuState) {
  const { op, target } = instruction;
  const source = "source" in instruction ? read(instruction.source, before) : 0;
  return Array.from({ length: shiftCount(instruction, before) + 1 }, (_, n) => {
    const { value, carry } = shiftBits(op, read(target, before), n, before, source);
    return { bits: binary(value), value, carry: Number(carry) };
  });
}

export function describeChange(before: CpuState, after: CpuState, instruction: Instruction) {
  const items = changesBetween(before, after).map((c) =>
    `${c.kind === "register" ? c.name : "[" + c.address + "]"} ${c.before} → ${c.after}`
  );
  if (before.sp !== after.sp) items.push(`SP ${before.sp} → ${after.sp}`);
  for (const { name, key } of FLAGS) {
    if (before[key] !== after[key]) items.push(`${name} ${Number(before[key])} → ${Number(after[key])}`);
  }
  if (after.halted) items.push("종료");
  else if ("destination" in instruction || instruction.op === "RET") items.push(`PC ${before.pc} → ${after.pc}`);
  return items.join(" · ") || "값 유지";
}

export function recentSteps({ parsed, history, cpu, stepCount }: Simulator, limit: number) {
  if (!parsed.ok) return [];
  const first = Math.max(0, history.length - limit);
  return history.slice(first).map((before, i) => {
    const after = history[first + i + 1] ?? cpu;
    const instruction = parsed.program[before.pc];
    return {
      step: stepCount - history.length + first + i + 1,
      line: instruction.line,
      op: instruction.op,
      summary: describeChange(before, after, instruction),
    };
  }).reverse();
}
