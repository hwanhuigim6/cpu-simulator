import { describe, expect, it } from "vitest";
import { EXAMPLES } from "@/examples/programs";
import { explainFlags, FLAGS } from "../flags";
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
    ["MOV R0, 255\nADD R0, 1", [
      "부호 없이 255 + 1 = 256. 0~255를 벗어나서 1입니다.", "결과가 0이라서 1입니다.",
      "결과의 맨 앞 비트가 0이라서 0입니다.", "부호 있게 −1 + 1 = 0. −128~127 안이라서 0입니다.",
    ]],
    ["MOV R0, 100\nCMP R0, 200", [
      "부호 없이 100 − 200 = −100. 0~255를 벗어나서 1입니다.", "결과가 156이라서 0입니다.",
      "결과의 맨 앞 비트가 1이라서 1입니다.", "부호 있게 100 − (−56) = 156. −128~127을 벗어나서 1입니다.",
    ]],
    ["STC\nADC R0, 3", [
      "부호 없이 0 + 3 + 1(이전 CF) = 4. 0~255 안이라서 0입니다.", "결과가 4라서 0입니다.",
      "결과의 맨 앞 비트가 0이라서 0입니다.", "부호 있게 0 + 3 + 1(이전 CF) = 4. −128~127 안이라서 0입니다.",
    ]],
    ["MOV R0, 129\nROL R0, 1", [
      "마지막으로 빠져나온 비트가 1이라서 1입니다.", "회전은 이 플래그를 바꾸지 않습니다.",
      "회전은 이 플래그를 바꾸지 않습니다.", "맨 앞 비트가 바뀌어서 1입니다.",
    ]],
    ["MOV R0, 20\nMOV R1, 20\nMUL R1", [
      "곱 400. 0~255를 벗어나서 1입니다.", "x86에서도 정해져 있지 않아 그대로 둡니다.",
      "x86에서도 정해져 있지 않아 그대로 둡니다.", "곱 400. 0~255를 벗어나서 1입니다.",
    ]],
  ])("%j", (code, [CF, ZF, SF, OF]) => expect(reportOf(run(code))).toEqual({ reasons: { CF, ZF, SF, OF } }));

  it("플래그를 읽기만 하는 명령과 상관없는 명령을 구분한다", () => {
    expect(reportOf(run("JNZ end\nend: HLT"))).toEqual({ note: "이 명령(HLT)은 플래그를 바꾸지 않습니다." });
    const jump = simulatorReducer(loadSimulator("JNZ end\nend: HLT"), { type: "step" });
    expect(reportOf(jump)).toEqual({
      note: "플래그를 읽기만 합니다. ZF가 0이면 이동하는 명령인데, CF 0, ZF 0, SF 0, OF 0이라 이동했습니다.",
    });
  });

  it.each(EXAMPLES)("$id의 모든 단계에서 설명에 적힌 0과 1이 실제 플래그와 같다", ({ code }) => {
    let simulator = loadSimulator(code);
    while (!simulator.cpu.halted) {
      simulator = simulatorReducer(simulator, { type: "step" });
      const report = reportOf(simulator);
      const last = getLastStep(simulator);
      if (!last) throw new Error("실행한 명령이 없습니다.");
      for (const { name, key } of FLAGS) {
        const now = Number(simulator.cpu[key]);
        if ("note" in report) {
          // CF만 바꾸거나 되돌리는 명령은 한 문장으로 설명한다.
          if (!["CLC", "STC", "CMC", "POPF"].includes(last.instruction.op)) expect(now).toBe(Number(last.before[key]));
        } else {
          const said = /([01])(?:입니다|으로 만듭니다)\.$/.exec(report.reasons[name])?.[1];
          expect(said === undefined ? Number(last.before[key]) : Number(said), `${name}: ${report.reasons[name]}`).toBe(now);
        }
      }
    }
  });
});
