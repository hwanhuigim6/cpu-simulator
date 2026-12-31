import { describe, expect, it } from "vitest";
import { usesCall, viewCalls } from "../calls";
import { loadSimulator, simulatorReducer } from "../simulator";

function after(code: string, steps: number) {
  let simulator = loadSimulator(code);
  for (let i = 0; i < steps; i += 1) simulator = simulatorReducer(simulator, { type: "step" });
  if (!simulator.parsed.ok) throw new Error("문법 오류가 있는 코드입니다.");
  return { simulator, view: viewCalls(simulator.parsed.program, simulator.cpu) };
}

const NESTED = "CALL outer\nHLT\n\nouter: PUSH 9\nCALL inner\nPOP R2\nRET\ninner: RET";

describe("viewCalls", () => {
  it("CALL 직전에는 실행 주소, 저장할 복귀 주소, 이동할 주소를 보여 준다", () => {
    const { view } = after(NESTED, 0);
    expect(view.current).toEqual({ address: 0, line: 1 });
    expect(view.back).toEqual({ address: 1, line: 2 });
    expect(view.jump).toEqual({ address: 2, line: 4 });
    expect(view.message).toContain("스택 255번 칸");
    expect(view.frames).toEqual([]);
  });

  it("중첩 호출은 최근에 부른 것부터 쌓이고 PUSH한 값은 섞이지 않는다", () => {
    const { view, simulator } = after(NESTED, 3);
    expect(view.frames.map(({ label, slot, back }) => [label, slot, back.address])).toEqual([["inner", 253, 4], ["outer", 255, 1]]);
    expect(simulator.cpu.memory.slice(253)).toEqual([4, 9, 1]);
    expect(view.jump).toEqual({ address: 4, line: 6 });
  });

  it("RET로 돌아오면 기록에서 빠지고, 되돌리면 다시 나타난다", () => {
    const { simulator } = after(NESTED, 4);
    expect(simulator.cpu.calls).toHaveLength(1);
    expect(simulatorReducer(simulator, { type: "undo" }).cpu.calls).toHaveLength(2);
    expect(after(NESTED, 7).simulator.cpu).toMatchObject({ calls: [], sp: 256, halted: true });
  });

  it("POP을 빠뜨린 RET를 실행하기 전에 알려 준다", () => {
    const { view, simulator } = after("CALL f\nHLT\nf: PUSH 1\nRET", 2);
    expect(view.isMismatch).toBe(true);
    expect(view.message).toContain("빠뜨린 POP");
    // 우연히 같은 주소라도 CALL이 저장한 값이 아니면 복귀 주소로 부르지 않는다.
    expect(simulator.cpu.memory[simulator.cpu.sp]).toBe(1);
  });

  it("RET n은 인수까지 정리하고 끝난 뒤에는 가리킬 명령이 없다", () => {
    const { view, simulator } = after("PUSH 6\nPUSH 5\nCALL f\nHLT\nf: RET 2", 5);
    expect(simulator.cpu.sp).toBe(256);
    expect(view).toMatchObject({ current: null, back: null, jump: null, frames: [] });
  });

  it("프로그램의 마지막 CALL은 끝을 복귀 주소로 저장한다", () => {
    expect(after("JMP go\nf: RET\ngo: CALL f", 1).view.back).toEqual({ address: 3, line: null });
  });
});

describe("usesCall", () => {
  it.each([["CALL f", true], ["x: call f", true], ["x:CALL f", true], ["MOV R0, 1\n  CALL", true], ["; CALL f", false], ["MOV R0, 1 ; CALL f", false], ["CALLER: HLT", false], ["", false]])(
    "%j → %s", (code, expected) => expect(usesCall(code)).toBe(expected));
});
