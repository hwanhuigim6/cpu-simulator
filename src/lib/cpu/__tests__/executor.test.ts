import { describe, expect, it } from "vitest";
import { step } from "../executor";
import { parse } from "../parser";
import { createInitialState } from "../state";
import type { CpuState } from "../types";

/** 코드를 count번 실행하면서 지나온 상태를 모두 돌려준다. 0번째는 처음 상태다. */
function run(code: string, count: number): CpuState[] {
  const parsed = parse(code);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));

  const states = [createInitialState()];
  for (let i = 0; i < count; i += 1) {
    const result = step(parsed.program, states[i]);
    if (!result.ok) throw new Error(result.error.message);
    states.push(result.state);
  }
  return states;
}

function lastOf(code: string, count: number): CpuState {
  return run(code, count)[count];
}

describe("처음 상태", () => {
  it("레지스터와 메모리는 0, SP는 256, ZF는 꺼짐이다", () => {
    const state = createInitialState();
    expect(state.registers).toEqual({ R0: 0, R1: 0, R2: 0, R3: 0 });
    expect(state.memory).toHaveLength(256);
    expect(state.memory.every((value) => value === 0)).toBe(true);
    expect(state).toMatchObject({ pc: 0, sp: 256, zero: false, halted: false });
  });
});

describe("계산", () => {
  it("두 수를 더해도 원래 레지스터 R1은 그대로다", () => {
    const state = lastOf("MOV R0, 7\nMOV R1, 5\nADD R0, R1\nHLT", 4);
    expect(state.registers).toMatchObject({ R0: 12, R1: 5 });
    expect(state.zero).toBe(false);
  });

  it("255 + 1은 0이 되고 ZF가 켜진다", () => {
    const state = lastOf("MOV R0, 255\nADD R0, 1", 2);
    expect(state.registers.R0).toBe(0);
    expect(state.zero).toBe(true);
  });

  it("0 - 1은 255가 되고 ZF는 꺼져 있다", () => {
    const state = lastOf("SUB R0, 1", 1);
    expect(state.registers.R0).toBe(255);
    expect(state.zero).toBe(false);
  });

  it("같은 레지스터끼리 계산한다", () => {
    expect(lastOf("MOV R0, 200\nADD R0, R0", 2).registers.R0).toBe(144);
    expect(lastOf("MOV R0, 200\nSUB R0, R0", 2)).toMatchObject({ zero: true });
  });

  it("MOV는 켜진 ZF도, 꺼진 ZF도 바꾸지 않는다", () => {
    expect(lastOf("SUB R0, 0\nMOV R1, 5", 2).zero).toBe(true);
    expect(lastOf("ADD R0, 1\nMOV R1, 0", 2).zero).toBe(false);
  });

  it("직접 확인용 예제: R0이 255, 0, 255로 바뀐다", () => {
    const states = run("MOV R0, 255\nADD R0, 1\nSUB R0, 1\nHLT", 4);
    expect(states.map((state) => state.registers.R0)).toEqual([0, 255, 0, 255, 255]);
    expect(states.map((state) => state.zero)).toEqual([false, false, true, false, false]);
    expect(states.map((state) => state.pc)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("끝내기", () => {
  it("HLT도 한 단계로 세고, 뒤에 남은 코드는 실행하지 않는다", () => {
    const code = "HLT\nMOV R0, 1";
    const state = lastOf(code, 1);
    expect(state).toMatchObject({ pc: 1, halted: true });

    const parsed = parse(code);
    if (!parsed.ok) throw new Error("parse 실패");
    expect(step(parsed.program, state).ok).toBe(false);
    expect(state.registers.R0).toBe(0);
  });

  it("HLT가 없어도 마지막 명령어를 지나면 끝난다", () => {
    const states = run("MOV R0, 1\nMOV R1, 2", 2);
    expect(states.map((state) => state.halted)).toEqual([false, false, true]);
  });

  it("명령어가 없으면 실행하지 않는다", () => {
    expect(step([], createInitialState()).ok).toBe(false);
  });
});

describe("이전 상태 보존", () => {
  it("실행해도 받은 상태를 고치지 않는다", () => {
    const before = createInitialState();
    const copy = structuredClone(before);
    // 얼려 둔 객체를 고치면 오류가 나므로, 몰래 고치는 코드가 있으면 바로 드러난다.
    Object.freeze(before);
    Object.freeze(before.registers);
    Object.freeze(before.memory);

    const parsed = parse("SUB R0, 1\nMOV R1, R0");
    if (!parsed.ok) throw new Error("parse 실패");
    const first = step(parsed.program, before);
    if (!first.ok) throw new Error(first.error.message);

    expect(before).toEqual(copy);
    expect(first.state.registers).not.toBe(before.registers);
    expect(first.state.registers.R0).toBe(255);
  });
});

/** 끝날 때까지 실행한다. 끝나지 않으면 시험이 멈추지 않게 1,000단계에서 실패시킨다. */
function runToEnd(code: string): { state: CpuState; count: number } {
  const parsed = parse(code);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  let state = createInitialState();
  for (let count = 0; count < 1000; count += 1) {
    if (state.halted) return { state, count };
    const result = step(parsed.program, state);
    if (!result.ok) throw new Error(result.error.message);
    state = result.state;
  }
  throw new Error("끝나지 않음");
}

describe("비교와 이동", () => {
  it("CMP는 값을 그대로 두고 ZF만 바꾼다", () => {
    const same = lastOf("MOV R0, 5\nCMP R0, 5", 2);
    expect(same).toMatchObject({ zero: true, registers: { R0: 5 } });
    const different = lastOf("MOV R0, 5\nCMP R0, 6", 2);
    expect(different).toMatchObject({ zero: false, registers: { R0: 5 } });
  });

  it("CMP 다음의 MOV는 ZF를 지킨다", () => {
    expect(lastOf("CMP R0, 0\nMOV R1, 5", 2)).toMatchObject({ zero: true, registers: { R1: 5 } });
  });

  it("JNZ는 ZF가 꺼져 있으면 이동하고 켜져 있으면 지나간다", () => {
    const code = (value: number) => `CMP R0, ${value}\nJNZ end\nMOV R1, 1\nend: HLT`;
    expect(lastOf(code(1), 2).pc).toBe(3);
    expect(lastOf(code(0), 2).pc).toBe(2);
  });

  it("5부터 1까지 더하면 18단계 만에 15가 된다", () => {
    const code = "MOV R0, 0\nMOV R1, 5\nagain:\nADD R0, R1\nSUB R1, 1\nJNZ again\nHLT";
    const { state, count } = runToEnd(code);
    expect(count).toBe(18);
    expect(state).toMatchObject({ registers: { R0: 15, R1: 0 }, zero: true, halted: true });

    // 가이드 6-B 표의 중간값
    const states = run(code, 18);
    const at = (index: number) => [
      states[index].registers.R0,
      states[index].registers.R1,
      states[index].zero ? 1 : 0,
      states[index].pc,
    ];
    expect(at(4)).toEqual([5, 4, 0, 4]);
    expect(at(5)).toEqual([5, 4, 0, 2]);
    expect(at(8)).toEqual([9, 3, 0, 2]);
    expect(at(14)).toEqual([14, 1, 0, 2]);
    expect(at(17)).toEqual([15, 0, 1, 5]);
  });
});

describe("메모리와 스택", () => {
  it("직접 주소에 저장하고 간접 주소로 읽는다", () => {
    const { state } = runToEnd("MOV R1, 10\nMOV [10], 42\nMOV R2, [R1]\nHLT");
    expect(state.registers).toMatchObject({ R1: 10, R2: 42 });
    expect(state.memory[10]).toBe(42);
  });

  it("메모리에서도 8비트로 계산하고 ZF를 바꾼다", () => {
    const { state } = runToEnd("MOV R1, 200\nMOV [R1], 255\nADD [200], 1");
    expect(state.memory[200]).toBe(0);
    expect(state.zero).toBe(true);
  });

  it("스택으로 두 값을 바꾸면 SP는 돌아오고 메모리의 값은 남는다", () => {
    const states = run("MOV R0, 7\nMOV R1, 42\nPUSH R0\nPUSH R1\nPOP R0\nPOP R1\nHLT", 7);
    expect(states.slice(2, 7).map((state) => state.sp)).toEqual([256, 255, 254, 255, 256]);
    const end = states[7];
    expect(end.registers).toMatchObject({ R0: 42, R1: 7 });
    expect([end.memory[254], end.memory[255]]).toEqual([42, 7]);
  });

  it("스택과 메모리는 같은 칸이다", () => {
    expect(lastOf("PUSH 7\nMOV [255], 42\nPOP R0", 3).registers.R0).toBe(42);
  });

  it("PUSH와 POP은 ZF를 바꾸지 않는다", () => {
    expect(lastOf("CMP R0, 0\nPUSH 5\nPOP R0", 3).zero).toBe(true);
  });

  it("빈 스택에서 꺼내면 그 행의 오류다", () => {
    const parsed = parse("; 설명\nPOP R0");
    if (!parsed.ok) throw new Error("parse 실패");
    expect(step(parsed.program, createInitialState())).toMatchObject({ ok: false, error: { line: 2 } });
  });

  it("256개까지 넣을 수 있고 그다음은 오류다", () => {
    const parsed = parse("again: PUSH 1\nJMP again");
    if (!parsed.ok) throw new Error("parse 실패");
    let state = createInitialState();
    for (let i = 0; i < 512; i += 1) {
      const result = step(parsed.program, state);
      if (!result.ok) throw new Error(`${i}번째에 실패`);
      state = result.state;
    }
    expect(state.sp).toBe(0);
    expect(step(parsed.program, state)).toMatchObject({ ok: false, error: { line: 1 } });
    expect(state.sp).toBe(0);
  });

  it("메모리에 써도 이전 상태의 메모리는 그대로다", () => {
    const states = run("MOV [3], 9\nPUSH 8", 2);
    expect(states[0].memory.every((value) => value === 0)).toBe(true);
    expect(states[1].memory[255]).toBe(0);
    expect(states[2].memory[255]).toBe(8);
  });
});
