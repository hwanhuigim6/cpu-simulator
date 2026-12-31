import { describe, expect, it } from "vitest";
import {
  canStep,
  getChanges,
  getInstructionText,
  getLastStep,
  getNextLine,
  HISTORY_LIMIT,
  loadSimulator,
  RUN_LIMIT,
  simulatorReducer,
  type Simulator,
  type SimulatorAction,
} from "../simulator";

const act = (simulator: Simulator, ...actions: SimulatorAction[]) =>
  actions.reduce(simulatorReducer, simulator);

function stepTimes(simulator: Simulator, count: number): Simulator {
  let current = simulator;
  for (let i = 0; i < count; i += 1) current = act(current, { type: "step" });
  return current;
}

const lastLineOf = (simulator: Simulator) => getLastStep(simulator)?.instruction.line ?? null;
const FOREVER = "again: JMP again";

describe("행 번호", () => {
  const code = "; 설명\n\nMOV R0, 5 ; 다섯\n\nSUB R0, 1\nHLT";

  it("빈 줄과 주석이 섞여도 다음 행과 방금 행이 맞다", () => {
    const start = loadSimulator(code);
    expect([lastLineOf(start), getNextLine(start)]).toEqual([null, 3]);

    const one = stepTimes(start, 1);
    expect([lastLineOf(one), getNextLine(one)]).toEqual([3, 5]);
    expect(one.cpu.pc).toBe(1);
  });

  it("끝나면 다음 행이 없고 방금 행은 남는다", () => {
    const end = stepTimes(loadSimulator(code), 3);
    expect([lastLineOf(end), getNextLine(end)]).toEqual([6, null]);
  });

  it("이동하면 이름표가 아니라 그 뒤의 명령어 행을 가리킨다", () => {
    const simulator = stepTimes(loadSimulator("MOV R0, 1\nJMP end\nMOV R1, 1\nend:\nHLT"), 2);
    expect(getNextLine(simulator)).toBe(5);
  });

  it("오류가 있거나 명령어가 없으면 다음 행이 없다", () => {
    expect(getNextLine(loadSimulator("MOV R0, 1\nFOO"))).toBeNull();
    expect(getNextLine(loadSimulator("; 주석만"))).toBeNull();
  });

  it("안내에 쓸 글자에서 주석을 뺀다", () => {
    expect(getInstructionText(code, 3)).toBe("MOV R0, 5");
  });
});

describe("바뀐 곳", () => {
  it("레지스터의 이름과 이전 값, 새 값을 알려 준다", () => {
    const simulator = stepTimes(loadSimulator("MOV R1, 5\nSUB R1, 1"), 2);
    expect(getChanges(simulator)).toEqual([{ kind: "register", name: "R1", before: 5, after: 4 }]);
  });

  it("메모리의 주소와 이전 값, 새 값을 알려 준다", () => {
    const simulator = stepTimes(loadSimulator("PUSH 7"), 1);
    expect(getChanges(simulator)).toEqual([{ kind: "memory", address: 255, before: 0, after: 7 }]);
  });

  it("같은 값을 넣거나 HLT를 실행하면 바뀐 것이 없다", () => {
    expect(getChanges(loadSimulator("HLT"))).toEqual([]);
    expect(getChanges(stepTimes(loadSimulator("MOV R0, 0"), 1))).toEqual([]);
    expect(getChanges(stepTimes(loadSimulator("MOV R0, 1\nHLT"), 2))).toEqual([]);
  });
});

describe("처음으로, 코드 고치기", () => {
  it("실행 흔적이 모두 없어진다", () => {
    const ran = act(stepTimes(loadSimulator("MOV R0, 1\nPOP R1"), 2), { type: "run" });
    expect(ran.runtimeError).not.toBeNull();

    const reset = act(ran, { type: "reset" });
    expect(reset).toEqual(loadSimulator("MOV R0, 1\nPOP R1"));
    expect(act(ran, { type: "edit", code: "MOV R0, 2" })).toEqual(loadSimulator("MOV R0, 2"));
  });

  it("오류가 있거나 이미 끝났으면 실행해도 아무것도 바뀌지 않는다", () => {
    const broken = loadSimulator("FOO");
    const ended = stepTimes(loadSimulator("HLT"), 1);
    for (const simulator of [broken, ended, loadSimulator("")]) {
      expect(act(simulator, { type: "step" })).toBe(simulator);
      expect(act(simulator, { type: "run" })).toBe(simulator);
    }
  });
});

describe("되돌리기", () => {
  it("끝까지 갔다가 되돌리면 지나온 상태를 똑같이 거슬러 간다", () => {
    const code = "MOV R0, 7\nPUSH R0\nCMP R0, 7\nPOP R1\nMOV [3], 9\nHLT";
    const states = [loadSimulator(code)];
    while (canStep(states[states.length - 1])) states.push(stepTimes(states[states.length - 1], 1));
    expect(states).toHaveLength(7);

    let current = states[states.length - 1];
    for (let i = states.length - 2; i >= 0; i -= 1) {
      current = act(current, { type: "undo" });
      expect(current.cpu).toEqual(states[i].cpu);
      expect(current.stepCount).toBe(i);
      expect(current.motionId).toBe(0);
    }
    expect(act(current, { type: "undo" })).toBe(current);
  });

  it("기록은 1,000개까지만 남고, 가장 오래된 것부터 버린다", () => {
    let simulator = stepTimes(loadSimulator("again: ADD R0, 1\nJMP again"), HISTORY_LIMIT + 1);
    expect(simulator.history).toHaveLength(HISTORY_LIMIT);
    for (let i = 0; i < HISTORY_LIMIT; i += 1) simulator = act(simulator, { type: "undo" });
    // 첫 명령어를 실행한 직후까지만 돌아갈 수 있다.
    expect(simulator.history).toHaveLength(0);
    expect(simulator.stepCount).toBe(1);
    expect(simulator.cpu).toMatchObject({ pc: 1, registers: { R0: 1 } });
  });

  it("되돌린 뒤 다시 실행하면 같은 결과가 나온다", () => {
    const end = stepTimes(loadSimulator("MOV R0, 5\nSUB R0, 1\nHLT"), 3);
    const again = stepTimes(act(end, { type: "undo" }, { type: "undo" }), 2);
    expect(again.cpu).toEqual(end.cpu);
  });
});

describe("실행 중 오류", () => {
  it("직전 상태와 기록을 지키고, 실패한 단계는 세지 않는다", () => {
    const before = stepTimes(loadSimulator("MOV R0, 3\nPOP R0"), 1);
    const failed = stepTimes(before, 1);
    expect(failed.runtimeError?.line).toBe(2);
    expect(failed.cpu).toBe(before.cpu);
    expect(failed.history).toEqual(before.history);
    expect(failed.stepCount).toBe(1);
    expect(canStep(failed)).toBe(false);
  });

  it("되돌리면 오류가 사라진다", () => {
    const failed = stepTimes(loadSimulator("MOV R0, 3\nPOP R0"), 2);
    const undone = act(failed, { type: "undo" });
    expect(undone.runtimeError).toBeNull();
    expect(undone.cpu.registers.R0).toBe(0);
  });
});

describe("자동 실행", () => {
  const tick = (count: number): SimulatorAction => ({ type: "tick", count, animate: true });

  it("한 박자에 여러 단계를 실행하고 끝나면 스스로 멈춘다", () => {
    const code = "MOV R0, 0\nMOV R1, 5\nagain:\nADD R0, R1\nSUB R1, 1\nJNZ again\nHLT";
    const end = act(loadSimulator(code), { type: "run" }, tick(200));
    expect(end).toMatchObject({ running: false, limitReached: false, stepCount: 18 });
    expect(end.cpu.registers).toMatchObject({ R0: 15, R1: 0 });
    // 한 단계씩 실행한 것과 결과가 같다.
    expect(end.cpu).toEqual(stepTimes(loadSimulator(code), 18).cpu);
  });

  it("멈춘 뒤 늦게 도착한 박자는 아무것도 바꾸지 않는다", () => {
    const stopped = act(loadSimulator(FOREVER), { type: "run" }, tick(3), { type: "stop" });
    expect(act(stopped, tick(1))).toBe(stopped);
    expect(stopped.stepCount).toBe(3);
  });

  it("실행 중에 다시 실행을 눌러도 횟수를 새로 세지 않는다", () => {
    const running = act(loadSimulator(FOREVER), { type: "run" }, tick(5));
    expect(act(running, { type: "run" })).toBe(running);
  });

  it("한 단계, 되돌리기, 처음으로를 누르면 자동 실행이 멈춘다", () => {
    const running = act(loadSimulator(FOREVER), { type: "run" }, tick(5));
    expect(act(running, { type: "step" })).toMatchObject({ running: false, stepCount: 6 });
    expect(act(running, { type: "undo" })).toMatchObject({ running: false, stepCount: 4 });
    expect(act(running, { type: "reset" })).toMatchObject({ running: false, stepCount: 0 });
  });

  it("끝나지 않는 프로그램은 10,000단계에서 멈추고, 이어서 다시 실행할 수 있다", () => {
    let simulator = act(loadSimulator(FOREVER), { type: "run" });
    for (let i = 0; i < 100 && simulator.running; i += 1) simulator = act(simulator, tick(300));
    expect(simulator).toMatchObject({ running: false, limitReached: true, stepCount: RUN_LIMIT });
    expect(simulator.history).toHaveLength(HISTORY_LIMIT);

    const again = act(simulator, { type: "run" }, tick(1));
    expect(again).toMatchObject({ running: true, limitReached: false, stepCount: RUN_LIMIT + 1 });
  });

  it("10,000번째에 끝난 프로그램은 정상 종료로 본다", () => {
    // 끝나는 명령어가 정확히 10,000번째인 프로그램
    const code = Array.from({ length: RUN_LIMIT }, () => "MOV R0, 1").join("\n");
    const end = act(loadSimulator(code), { type: "run" }, tick(RUN_LIMIT));
    expect(end).toMatchObject({ running: false, limitReached: false, stepCount: RUN_LIMIT });
    expect(end.cpu.halted).toBe(true);
  });

  it("오류가 나면 멈춘다", () => {
    const failed = act(loadSimulator("PUSH 1\nPOP R0\nPOP R0"), { type: "run" }, tick(50));
    expect(failed).toMatchObject({ running: false, stepCount: 2, runtimeError: { line: 3 } });
  });

  it("빠르게 실행할 때는 움직임을 남기지 않는다", () => {
    const start = act(loadSimulator(FOREVER), { type: "step" }, { type: "run" });
    expect(start.motionId).toBe(1);
    expect(act(start, { type: "tick", count: 5, animate: false }).motionId).toBe(0);
    expect(act(start, { type: "tick", count: 1, animate: true }).motionId).toBe(2);
  });
});
