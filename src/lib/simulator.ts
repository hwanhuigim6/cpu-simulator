import { step } from "./cpu/executor";
import { parse } from "./cpu/parser";
import { createInitialState } from "./cpu/state";
import { splitComment } from "./cpu/syntax";
import {
  REGISTER_NAMES,
  type CpuError,
  type CpuState,
  type Instruction,
  type ParseResult,
  type RegisterName,
} from "./cpu/types";

/** 되돌릴 수 있는 최대 단계 수. 넘치면 가장 오래된 것부터 버린다. */
export const HISTORY_LIMIT = 1_000;
/** 자동 실행을 한 번 시작했을 때 실행하는 최대 단계 수 */
export const RUN_LIMIT = 10_000;

/** 화면 하나가 기억하는 모든 것. CPU 규칙은 lib/cpu에 있고, 여기서는 그 결과를 이어 붙인다. */
export type Simulator = {
  readonly code: string;
  readonly parsed: ParseResult;
  readonly cpu: CpuState;
  /** 지나온 상태들. 맨 뒤가 방금 실행하기 직전의 상태다. */
  readonly history: readonly CpuState[];
  /** 처음부터 성공한 단계 수. 기록을 버려도 이 수는 그대로 센다. */
  readonly stepCount: number;
  readonly runtimeError: CpuError | null;
  readonly running: boolean;
  /** 이번 자동 실행에서 성공한 단계 수 */
  readonly runCount: number;
  /** 자동 실행이 RUN_LIMIT에 닿아 멈췄으면 true */
  readonly limitReached: boolean;
  /** 앞으로 실행할 때마다 커지는 번호. 0이면 보여 줄 움직임이 없다. */
  readonly motionId: number;
};

export type SimulatorAction =
  | { type: "edit"; code: string }
  | { type: "step" }
  | { type: "undo" }
  | { type: "restore"; stepCount: number }
  | { type: "reset" }
  | { type: "run" }
  | { type: "stop" }
  /** 자동 실행의 한 박자. 빠를 때는 한 박자에 여러 단계를 실행하고 움직임은 보여 주지 않는다. */
  | { type: "tick"; count: number; animate: boolean };

export type Change =
  | { kind: "register"; name: RegisterName; before: number; after: number }
  | { kind: "memory"; address: number; before: number; after: number };

const START = {
  history: [],
  stepCount: 0,
  runtimeError: null,
  running: false,
  runCount: 0,
  limitReached: false,
  motionId: 0,
} as const;

/** 코드가 바뀌면 이전 실행 결과는 새 코드와 맞지 않으므로 CPU도 처음부터 시작한다. */
export function loadSimulator(code: string): Simulator {
  const parsed = parse(code);
  return { ...START, code, parsed, cpu: startState(parsed) };
}

/** 데이터를 메모리에 넣고 첫 명령을 가리키는 상태. 문법 오류가 있으면 빈 상태다. */
function startState(parsed: ParseResult): CpuState {
  return parsed.ok ? createInitialState(parsed.bytes, parsed.entry) : createInitialState();
}

export function simulatorReducer(current: Simulator, action: SimulatorAction): Simulator {
  switch (action.type) {
    case "edit":
      return loadSimulator(action.code);

    case "reset":
      return { ...current, ...START, cpu: startState(current.parsed) };

    case "step":
      if (!canStep(current)) return current;
      return advance({ ...current, running: false, limitReached: false }, 1, true);

    case "undo":
    case "restore": {
      const target = action.type === "undo" ? current.stepCount - 1 : action.stepCount;
      const index = current.history.length - (current.stepCount - target);
      const previous = current.history[index];
      if (previous === undefined) return current;
      return {
        ...current,
        cpu: previous,
        history: current.history.slice(0, index),
        stepCount: target,
        runtimeError: null,
        running: false,
        limitReached: false,
        motionId: 0,
      };
    }

    case "run":
      if (current.running || !canStep(current)) return current;
      return { ...current, running: true, runCount: 0, limitReached: false };

    case "stop":
      return current.running ? { ...current, running: false } : current;

    case "tick": {
      // 멈춘 뒤에 늦게 도착한 박자가 값을 바꾸지 못하게 한다.
      if (!current.running) return current;
      const count = Math.min(action.count, RUN_LIMIT - current.runCount);
      const next = advance(current, count, action.animate);
      const runCount = current.runCount + next.stepCount - current.stepCount;
      // 마지막 단계에서 프로그램이 끝났다면 제한에 걸린 것이 아니라 정상 종료다.
      const isOver = !canStep(next);
      const limitReached = !isOver && runCount >= RUN_LIMIT;
      return { ...next, runCount, limitReached, running: !isOver && !limitReached };
    }
  }
}

/** count단계까지 실행한다. 프로그램이 끝나거나 오류가 나면 그 자리에서 멈춘다. */
function advance(current: Simulator, count: number, animate: boolean): Simulator {
  if (!current.parsed.ok) return current;
  const { program } = current.parsed;
  const history = [...current.history];
  let { cpu, stepCount } = current;
  let runtimeError: CpuError | null = null;

  for (let i = 0; i < count && !cpu.halted; i += 1) {
    const result = step(program, cpu);
    if (!result.ok) {
      runtimeError = result.error;
      break;
    }
    history.push(cpu);
    cpu = result.state;
    stepCount += 1;
  }

  const moved = stepCount > current.stepCount;
  return {
    ...current,
    cpu,
    history: history.length > HISTORY_LIMIT ? history.slice(-HISTORY_LIMIT) : history,
    stepCount,
    runtimeError,
    motionId: moved && animate ? current.motionId + 1 : 0,
  };
}

export function canStep(simulator: Simulator): boolean {
  return getNextLine(simulator) !== null && simulator.runtimeError === null;
}

/** 다음에 실행할 원본 행 번호. PC는 명령어만 세므로 빈 줄과 주석이 있으면 행 번호와 다르다. */
export function getNextLine({ parsed, cpu }: Simulator): number | null {
  if (!parsed.ok || cpu.halted) return null;
  return parsed.program[cpu.pc]?.line ?? null;
}

/** 방금 실행한 명령어와 그 직전 상태. 실행하기 직전의 PC가 그 명령어를 가리킨다. */
export function getLastStep({
  parsed,
  history,
}: Simulator): { instruction: Instruction; before: CpuState } | null {
  const before = history.at(-1);
  if (!parsed.ok || before === undefined) return null;
  return { instruction: parsed.program[before.pc], before };
}

/** 곱셈, XCHG, 문자열 명령에서는 여러 곳이 한꺼번에 바뀔 수 있다. */
export function changesBetween(before: CpuState, cpu: CpuState): Change[] {
  const changes: Change[] = [];
  if (before.registers !== cpu.registers) {
    for (const name of REGISTER_NAMES) {
      if (before.registers[name] !== cpu.registers[name]) {
        changes.push({ kind: "register", name, before: before.registers[name], after: cpu.registers[name] });
      }
    }
  }
  // 한 명령으로 쓸 수 있는 메모리는 최대 한 칸이다.
  if (before.memory !== cpu.memory) {
    const address = cpu.memory.findIndex((value, index) => value !== before.memory[index]);
    if (address >= 0) changes.push({ kind: "memory", address, before: before.memory[address], after: cpu.memory[address] });
  }
  return changes;
}

export function getChanges({ cpu, history }: Simulator): Change[] {
  const before = history.at(-1);
  return before ? changesBetween(before, cpu) : [];
}

export function splitLines(code: string): string[] {
  return code.split(/\r\n|\r|\n/);
}

/** 안내 문장에 쓸 명령어 글자. 주석은 뺀다. */
export function getInstructionText(code: string, line: number): string {
  return splitComment(splitLines(code)[line - 1] ?? "").code.trim();
}
