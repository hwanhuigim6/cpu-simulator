import { describe, expect, it } from "vitest";
import { loadSimulator, simulatorReducer } from "@/lib/simulator";
import { CONCEPTS, EXAMPLES, findExample, goalValue } from "./programs";

function finish(id: string) {
  const example = EXAMPLES.find((item) => item.id === id);
  if (!example) throw new Error(id);
  const start = simulatorReducer(loadSimulator(example.code), { type: "run" });
  return simulatorReducer(start, { type: "tick", count: 1000, animate: false });
}

describe("예제", () => {
  it("모두 오류 없이 HLT까지 끝난다", () => {
    for (const { id } of EXAMPLES) {
      expect(finish(id)).toMatchObject({ runtimeError: null, cpu: { halted: true } });
    }
  });

  it("설명한 결과가 나온다", () => {
    expect(finish("sum").cpu.registers).toMatchObject({ R0: 15, R1: 0 });
    expect(finish("sum").stepCount).toBe(18);
    expect(finish("add").cpu.registers).toMatchObject({ R0: 12, R1: 5 });
    expect(finish("memory").cpu).toMatchObject({ registers: { R1: 10, R2: 42 } });
    expect(finish("swap").cpu).toMatchObject({ registers: { R0: 42, R1: 7 }, sp: 256 });
  });

  it.each(EXAMPLES)("$id의 예측 문제는 실제 종료 상태와 일치한다", ({ id, goal, answer, code }) => {
    expect(findExample(code)?.id).toBe(id);
    expect(goalValue(finish(id).cpu, goal)).toBe(answer);
  });

  it("같은 개념의 실습은 목록에서 이어져 있다", () => {
    const order = EXAMPLES.map(({ concept }) => concept);
    const switches = order.filter((concept, index) => concept !== order[index - 1]);
    expect(switches).toEqual(CONCEPTS);
  });

  it("고친 코드는 예제로 보지 않는다", () => {
    expect(findExample(EXAMPLES[0].code)).toBe(EXAMPLES[0]);
    expect(findExample(`${EXAMPLES[0].code} `)).toBeUndefined();
  });
});
