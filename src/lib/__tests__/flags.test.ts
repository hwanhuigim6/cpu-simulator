import { describe, expect, it } from "vitest";
import { EXAMPLES } from "@/examples/programs";
import { explainFlags } from "../flags";
import { getLastStep, loadSimulator, simulatorReducer, type Simulator } from "../simulator";

function run(code: string): Simulator {
  let simulator = loadSimulator(code);
  while (!simulator.cpu.halted && !simulator.runtimeError) simulator = simulatorReducer(simulator, { type: "step" });
  return simulator;
}

function reportOf(simulator: Simulator) {
  const last = getLastStep(simulator);
  if (!last) throw new Error("실행한 명령이 없습니다.");
  return explainFlags(last.instruction, last.before);
}

describe("explainFlags", () => {
  it.each([
    ["MOV R0, 255\nADD R0, 1", "결과가 0이라서 1입니다.", "255 + 1 = 256. 255를 넘어서 1입니다."],
    ["MOV R0, 5\nSUB R0, 7", "결과가 254라서 0입니다.", "5 − 7 = −2. 0보다 작아 빌려 왔으므로 1입니다."],
    ["MOV R0, 7\nCMP R0, 7", "결과가 0이라서 1입니다.", "7 − 7 = 0. 빌려 오지 않아서 0입니다."],
    ["STC\nADC R0, 3", "결과가 4라서 0입니다.", "0 + 3 + 1(이전 CF) = 4. 255를 넘지 않아서 0입니다."],
    ["MOV R0, 6\nAND R0, 1", "결과가 0이라서 1입니다.", "논리 연산은 CF를 항상 0으로 만듭니다."],
    ["MOV R0, 129\nROL R0, 1", "회전은 Z를 바꾸지 않습니다.", "마지막으로 빠져나온 비트가 1입니다."],
    ["MOV R0, 20\nMOV R1, 20\nMUL R1", "이 CPU의 곱셈은 Z를 바꾸지 않습니다.", "곱 400, 0~255 범위를 벗어나서 1입니다."],
  ])("%j", (code, zero, carry) => expect(reportOf(run(code))).toEqual({ zero, carry }));

  it("플래그를 읽기만 하는 명령과 상관없는 명령을 구분한다", () => {
    expect(reportOf(run("JNZ end\nend: HLT"))).toEqual({ note: "이 명령(HLT)은 Z와 CF를 바꾸지 않습니다." });
    const jump = simulatorReducer(loadSimulator("JNZ end\nend: HLT"), { type: "step" });
    expect(reportOf(jump)).toEqual({
      note: "플래그를 읽기만 합니다. Z가 0이면 이동하는 명령인데, Z가 0, CF가 0이라 이동했습니다.",
    });
  });

  it.each(EXAMPLES)("$id의 모든 단계에서 설명에 적힌 0과 1이 실제 플래그와 같다", ({ code }) => {
    let simulator = loadSimulator(code);
    while (!simulator.cpu.halted) {
      simulator = simulatorReducer(simulator, { type: "step" });
      const report = reportOf(simulator);
      const before = getLastStep(simulator)?.before;
      const { zero, carry } = simulator.cpu;
      if ("note" in report) {
        expect([zero, carry]).toEqual([before?.zero, before?.carry]);
        continue;
      }
      const said = (text: string) => /([01])(?:입니다|으로 만듭니다)\.$/.exec(text)?.[1];
      expect(said(report.zero) ?? String(Number(before?.zero))).toBe(String(Number(zero)));
      if (said(report.carry)) expect(said(report.carry)).toBe(String(Number(carry)));
    }
  });
});
