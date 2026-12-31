import { MEMORY_SIZE } from "./cpu/state";
import { splitComment } from "./cpu/syntax";
import type { CpuState, Instruction, Program } from "./cpu/types";

/** 화면에서 가리킬 명령의 위치. 프로그램의 끝을 가리키면 line이 null이다. */
export type Spot = { address: number; line: number | null };

export type CallView = {
  /** 지금 PC가 가리키는 명령. 끝났으면 null */
  current: Spot | null;
  /** CALL이면 저장할 주소, RET이면 꺼낼 주소, 그 밖에는 현재 프로시저가 돌아갈 주소 */
  back: Spot | null;
  /** CALL이나 RET이 실행되면 PC에 들어갈 주소 */
  jump: Spot | null;
  message: string;
  /** RET이 꺼낼 값이 CALL이 넣은 복귀 주소가 아니면 true */
  isMismatch: boolean;
  /** 최근에 부른 것부터. label은 부른 프로시저의 이름이다. */
  frames: { slot: number; label: string; callLine: number; back: Spot }[];
};

/** 주석을 뺀 코드에 CALL이 있는지 본다. 고치는 중이라 문법이 틀려도 화면 배치가 바뀌지 않게 글자로 찾는다. */
export function usesCall(code: string): boolean {
  return code.split("\n").some((line) => /(?:^|[\s:])CALL(?:\s|$)/i.test(splitComment(line).code));
}

export function viewCalls(program: Program, cpu: CpuState): CallView {
  const spot = (address: number): Spot => ({ address, line: program[address]?.line ?? null });
  const frames = cpu.calls.map(({ slot, from }) => {
    const call = program[from];
    return {
      slot,
      label: "label" in call ? call.label : "",
      callLine: call.line,
      back: spot(cpu.memory[slot]),
    };
  }).reverse();

  const instruction: Instruction | undefined = cpu.halted ? undefined : program[cpu.pc];
  const inside = frames.at(0) ?? null;
  const base = { frames, isMismatch: false, back: inside?.back ?? null, jump: null };
  if (!instruction) {
    return { ...base, current: null, message: "실행이 끝나서 더 실행할 명령이 없습니다." };
  }
  const current = spot(cpu.pc);

  if (instruction.op === "CALL") {
    const back = spot(cpu.pc + 1);
    const message = cpu.sp === 0
      ? "스택이 가득 차서 복귀 주소를 저장할 수 없습니다."
      : `실행하면 다음 명령의 주소 ${back.address}번을 스택 ${cpu.sp - 1}번 칸에 저장하고, PC를 ${instruction.destination}번으로 바꿉니다.`;
    return { ...base, current, back, jump: spot(instruction.destination), message };
  }
  if (instruction.op === "RET") {
    if (cpu.sp === MEMORY_SIZE) {
      return { ...base, current, message: "스택이 비어 있어서 꺼낼 복귀 주소가 없습니다.", isMismatch: true };
    }
    const back = spot(cpu.memory[cpu.sp]);
    const isMismatch = inside?.slot !== cpu.sp;
    const cleanup = instruction.bytes ? ` 이어서 인수 ${instruction.bytes}칸도 정리합니다.` : "";
    return {
      ...base, current, back, jump: back, isMismatch,
      message: isMismatch
        ? `스택 맨 위의 ${back.address}번은 CALL이 저장한 복귀 주소가 아닙니다. 빠뜨린 POP이 있는지 확인하세요.`
        : `실행하면 스택 ${cpu.sp}번 칸의 ${back.address}번을 꺼내 PC에 넣습니다.${cleanup}`,
    };
  }
  return {
    ...base, current,
    message: inside
      ? `${inside.label} 안에서 실행 중입니다. RET를 만나면 ${inside.back.address}번으로 돌아갑니다.`
      : "아직 프로시저 안이 아닙니다. CALL을 만나면 돌아올 주소를 스택에 저장합니다.",
  };
}
