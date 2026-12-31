import { calculate, calculatePair, calculateUnary, shiftBits } from "./alu";
import { isJump, JUMPS } from "./jumps";
import { addressOf, read, shiftCount, write } from "./operands";
import { MAX_BYTE, MEMORY_SIZE, packFlags, toByte, unpackFlags } from "./state";
import { includes } from "./syntax";
import {
  LOOPS, STRING_OPS, UNARY_OPS,
  type CpuState, type Flags, type Instruction, type Loop, type Program, type RegisterName, type Repeat, type StepResult,
  type StringOp,
} from "./types";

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

  // SP는 빈 스택에서 256이고, 레지스터와 숫자의 합은 메모리 범위를 넘어갈 수 있다.
  const operands = ["target" in instruction && instruction.target, "source" in instruction && instruction.source];
  for (const operand of operands) {
    if (operand && (operand.kind === "indirect" || operand.kind === "stack")) {
      const address = addressOf(operand, state);
      if (address < 0 || address >= MEMORY_SIZE) {
        return fail(`계산한 주소가 ${address}입니다. 메모리 범위(0~255)를 확인하세요.`);
      }
    }
  }

  if (op === "PUSH" || op === "PUSHF" || op === "CALL") {
    if (state.sp === 0) return fail("스택이 가득 차서 더 넣을 수 없습니다.");
    const sp = state.sp - 1;
    const value = op === "CALL" ? state.pc + 1 : op === "PUSHF" ? packFlags(state) : read(instruction.source, state);
    if (value > MAX_BYTE) return fail("복귀 주소가 255를 넘어서 스택 한 칸에 담을 수 없습니다.");
    const pushed = write(state, { kind: "direct", address: sp }, value);
    if (op !== "CALL") return finish({ ...pushed, sp });
    const calls = [...state.calls, { slot: sp, from: state.pc, to: instruction.destination }];
    return finish({ ...pushed, sp, calls }, instruction.destination);
  }
  if (op === "POP" || op === "POPF" || op === "RET") {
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
    if (op === "POPF") return finish({ ...popped, ...unpackFlags(value) });
    // 꺼낸 칸은 지우지 않는다. SP가 지나갔으므로 더 이상 스택이 아닐 뿐이다.
    return finish(write(popped, instruction.target, value));
  }

  if ("destination" in instruction) {
    if (isLoop(instruction)) {
      const next = setRegisters(state, { R3: toByte(state.registers.R3 - 1) });
      return finish(next, keepsLooping(instruction.op, next) ? instruction.destination : undefined);
    }
    const isTaken = !isJump(instruction.op) || JUMPS[instruction.op].test(state);
    return finish(state, isTaken ? instruction.destination : undefined);
  }
  if ("count" in instruction) {
    const source = "source" in instruction ? read(instruction.source, state) : 0;
    const count = shiftCount(instruction, state);
    if ("source" in instruction && count > 7) return fail(`R3에 든 이동 횟수가 ${count}입니다. ${op}는 0부터 7까지만 옮길 수 있습니다.`);
    const { value, ...flags } = shiftBits(instruction.op, read(instruction.target, state), count, state, source);
    return finish({ ...write(state, instruction.target, value), ...flags });
  }
  if (isUnary(instruction)) {
    const { value, carry, zero, sign, overflow } = calculateUnary(instruction.op, read(instruction.target, state), state);
    return finish({ ...write(state, instruction.target, value), carry, zero, sign, overflow });
  }
  if (isString(instruction)) {
    const { repeat } = instruction;
    // R3이 0이면 한 번도 실행하지 않는다.
    if (repeat && state.registers.R3 === 0) return finish(state);
    const ran = runString(instruction.op, state);
    if (!repeat) return finish(ran);
    // 되풀이할 때도 한 단계에 한 번만 실행한다. PC를 그대로 두어 같은 명령을 다시 실행한다.
    const next = setRegisters(ran, { R3: state.registers.R3 - 1 });
    return finish(next, keepsRepeating(instruction.op, repeat, next) ? state.pc : undefined);
  }

  switch (instruction.op) {
    case "HLT":
    case "NOP": return finish(state);
    case "CBW": return finish(setRegisters(state, { R1: state.registers.R0 & 0x80 ? MAX_BYTE : 0 }));
    case "CLC":
    case "STC": return finish({ ...state, carry: instruction.op === "STC" });
    case "CMC": return finish({ ...state, carry: !state.carry });
    case "MOV": return finish(write(state, instruction.target, read(instruction.source, state)));
    case "LEA": return finish(write(state, instruction.target, addressOf(instruction.source, state)));
    case "XCHG": {
      const { target, source } = instruction;
      const moved = write(state, target, read(source, state));
      // XCHG R1, [R1]처럼 첫 번째 쓰기가 주소를 바꿀 수 있으므로 주소는 처음 상태로 계산한다.
      return finish(write(moved, source, read(target, state), state));
    }
    case "MUL":
    case "IMUL":
    case "DIV":
    case "IDIV": {
      const pair = calculatePair(instruction.op, state, read(instruction.source, state));
      if (!pair.ok) return fail(pair.message);
      const next = setRegisters(state, { R0: pair.low, R1: pair.high });
      const isMultiply = instruction.op === "MUL" || instruction.op === "IMUL";
      return finish(isMultiply ? { ...next, carry: pair.carry, overflow: pair.carry } : next);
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
      const { value, carry, zero, sign, overflow } =
        calculate(instruction.op, read(target, state), read(source, state), state.carry);
      const onlyFlags = instruction.op === "CMP" || instruction.op === "TEST";
      return finish({ ...(onlyFlags ? state : write(state, target, value)), carry, zero, sign, overflow });
    }
  }
}

function setRegisters(state: CpuState, values: Partial<Record<RegisterName, number>>): CpuState {
  return { ...state, registers: { ...state.registers, ...values } };
}

const isLoop = (instruction: Instruction): instruction is Extract<Instruction, { op: Loop }> =>
  includes(LOOPS, instruction.op);
const isUnary = (instruction: Instruction): instruction is Extract<Instruction, { op: (typeof UNARY_OPS)[number] }> =>
  includes(UNARY_OPS, instruction.op);
const isString = (instruction: Instruction): instruction is Extract<Instruction, { op: StringOp }> =>
  includes(STRING_OPS, instruction.op);

/** LOOP는 R3을 1 줄인 뒤에 되돌아갈지 정한다. R3을 줄이는 일은 플래그를 바꾸지 않는다. */
export function keepsLooping(op: Loop, after: Pick<CpuState, "registers"> & Flags): boolean {
  if (after.registers.R3 === 0) return false;
  if (op === "LOOP") return true;
  return op === "LOOPE" || op === "LOOPZ" ? after.zero : !after.zero;
}

/** REPE는 같은 동안, REPNE는 다른 동안 되풀이한다. 복사하는 명령은 플래그를 보지 않는다. */
export function keepsRepeating(op: StringOp, repeat: Repeat, after: CpuState): boolean {
  if (after.registers.R3 === 0) return false;
  if (op !== "CMPSB" && op !== "SCASB") return true;
  return repeat === "REPE" || repeat === "REPZ" ? after.zero : !after.zero;
}

/** 문자열 명령 한 번. R1은 읽을 곳, R2는 쓸 곳을 가리키고, 쓴 레지스터는 다음 칸으로 넘어간다. */
function runString(op: StringOp, state: CpuState): CpuState {
  const { memory, registers: { R0, R1, R2 } } = state;
  const next = { R1: toByte(R1 + 1), R2: toByte(R2 + 1) };
  const store = (value: number) => write(state, { kind: "direct", address: R2 }, value);
  switch (op) {
    case "MOVSB": return setRegisters(store(memory[R1]), next);
    case "LODSB": return setRegisters(state, { R0: memory[R1], R1: next.R1 });
    case "STOSB": return setRegisters(store(R0), { R2: next.R2 });
    case "CMPSB": return { ...setRegisters(state, next), ...compare(memory[R1], memory[R2]) };
    case "SCASB": return { ...setRegisters(state, { R2: next.R2 }), ...compare(R0, memory[R2]) };
  }
}

function compare(a: number, b: number): Flags {
  const { carry, zero, sign, overflow } = calculate("CMP", a, b, false);
  return { carry, zero, sign, overflow };
}
