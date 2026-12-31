import { calculate, calculatePair, shiftBits, shouldJump } from "./alu";
import { addressOf, read, write } from "./operands";
import { MAX_BYTE, MEMORY_SIZE, toByte } from "./state";
import type { CpuState, Program, StepResult } from "./types";

/** 실패한 명령은 PC, 스택, 플래그를 포함해 실행 직전의 상태를 전부 보존한다. */
export function step(program: Program, state: CpuState): StepResult {
  const instruction = program[state.pc];
  if (state.halted || !instruction) {
    return { ok: false, error: { line: null, message: "더 실행할 명령어가 없습니다." } };
  }
  const { op, line } = instruction;
  const fail = (message: string): StepResult => ({ ok: false, error: { line, message } });
  const finish = (cpu: CpuState, pc = state.pc + 1): StepResult => ({
    ok: true,
    state: { ...cpu, pc, halted: op === "HLT" || pc >= program.length },
  });

  // SP는 빈 스택에서 256이고, 두 레지스터의 합은 메모리 범위를 넘어갈 수 있다.
  const operands = ["target" in instruction && instruction.target, "source" in instruction && instruction.source];
  for (const operand of operands) {
    if (operand && (operand.kind === "indirect" || operand.kind === "stack")) {
      const address = addressOf(operand, state);
      if (address >= MEMORY_SIZE) return fail(`계산한 주소가 ${address}입니다. 메모리 범위(0~255)를 확인하세요.`);
    }
  }

  if (op === "PUSH" || op === "CALL") {
    if (state.sp === 0) return fail("스택이 가득 차서 더 넣을 수 없습니다.");
    const sp = state.sp - 1;
    const value = op === "CALL" ? state.pc + 1 : read(instruction.source, state);
    if (value > MAX_BYTE) return fail("복귀 주소가 255를 넘어서 스택 한 칸에 담을 수 없습니다.");
    const pushed = write(state, { kind: "direct", address: sp }, value);
    if (op === "PUSH") return finish({ ...pushed, sp });
    const calls = [...state.calls, { slot: sp, from: state.pc, to: instruction.destination }];
    return finish({ ...pushed, sp, calls }, instruction.destination);
  }
  if (op === "POP" || op === "RET") {
    if (state.sp === MEMORY_SIZE) return fail("스택이 비어 있어서 꺼낼 값이 없습니다.");
    const value = state.memory[state.sp];
    const sp = state.sp + 1 + (op === "RET" ? instruction.bytes ?? 0 : 0);
    // SP가 지나간 칸은 더 이상 스택이 아니므로, 거기 있던 복귀 주소도 기록에서 뺀다.
    const popped = { ...state, sp, calls: state.calls.filter(({ slot }) => slot >= sp) };
    if (op === "RET") {
      if (value > program.length) return fail(`복귀 주소 ${value}번은 프로그램 범위를 벗어났습니다. 스택 순서를 확인하세요.`);
      if (sp > MEMORY_SIZE) return fail("RET로 정리할 인수가 스택에 부족합니다.");
      return finish(popped, value);
    }
    // 꺼낸 칸은 지우지 않는다. SP가 지나갔으므로 더 이상 스택이 아닐 뿐이다.
    return finish(write(popped, instruction.target, value));
  }
  if ("destination" in instruction) {
    return finish(state, shouldJump(instruction.op, state) ? instruction.destination : undefined);
  }
  if ("count" in instruction) {
    const source = "source" in instruction ? read(instruction.source, state) : 0;
    const { value, carry, zero } = shiftBits(instruction.op, read(instruction.target, state), instruction.count, state, source);
    return finish({ ...write(state, instruction.target, value), carry, zero });
  }

  switch (instruction.op) {
    case "HLT": return finish(state);
    case "CBW": {
      const high = state.registers.R0 & 0x80 ? MAX_BYTE : 0;
      return finish({ ...state, registers: { ...state.registers, R1: high } });
    }
    case "CLC":
    case "STC": return finish({ ...state, carry: instruction.op === "STC" });
    case "MOV": return finish(write(state, instruction.target, read(instruction.source, state)));
    case "NOT": return finish(write(state, instruction.target, toByte(~read(instruction.target, state))));
    case "MUL":
    case "IMUL":
    case "DIV":
    case "IDIV": {
      const pair = calculatePair(instruction.op, state, read(instruction.source, state));
      if (!pair.ok) return fail(pair.message);
      return finish({
        ...state, carry: pair.carry,
        registers: { ...state.registers, R0: pair.low, R1: pair.high },
      });
    }
    case "ADD":
    case "ADC":
    case "SUB":
    case "SBB":
    case "CMP":
    case "AND":
    case "OR":
    case "XOR":
    case "TEST": {
      const { target, source } = instruction;
      const { value, zero, carry } = calculate(instruction.op, read(target, state), read(source, state), state.carry);
      const onlyFlags = instruction.op === "CMP" || instruction.op === "TEST";
      return finish({ ...(onlyFlags ? state : write(state, target, value)), zero, carry });
    }
  }
}
