import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EXAMPLES } from "@/examples/programs";
import { loadSimulator, simulatorReducer, getLastStep } from "@/lib/simulator";
import { recentSteps, traceShift } from "@/lib/trace";
import { decodeShare, encodeShare } from "@/lib/share";
import { BaseConverter, FlagCalculator } from "./Calculator";
import { CallPanel } from "./CallPanel";
import { ControlBar } from "./ControlBar";
import { HistoryPanel } from "./HistoryPanel";
import { LessonMemory } from "./ConceptNotes";
import { Prediction } from "./Lessons";
import { Simulator } from "./Simulator";
import { StackPanel } from "./StackPanel";
import { StepGuide } from "./StepGuide";

function exampleById(id: string) {
  const example = EXAMPLES.find((item) => item.id === id);
  if (!example) throw Error(id);
  return example;
}

function play(code: string, count = 200) {
  const start = simulatorReducer(loadSimulator(code), { type: "run" });
  return simulatorReducer(start, { type: "tick", count, animate: false });
}

describe("계산기와 호출 흐름", () => {
  it("모든 바이트의 변환 과정과 플래그 계산을 빈틈없이 그린다", () => {
    for (let value = 0; value < 256; value += 1) {
      const html = render(h(BaseConverter, { value, onChange: () => {} }));
      expect(html).not.toMatch(/undefined|NaN/);
      expect(html).toContain(value.toString(2).padStart(8, "0"));
    }
    const html = render(h(FlagCalculator));
    expect(html).toContain("200 + 100 = 300");
    expect(html).toContain("OF");
  });

  it("CALL이 있는 실습에서만 주소를 그린다", () => {
    const { code } = exampleById("nested");
    const { parsed, cpu } = play(code, 6);
    if (!parsed.ok) throw Error("실행할 수 없는 예제");
    const html = render(h(CallPanel, { code, program: parsed.program, cpu }));
    expect(html).toContain("8행 POP R2");
    expect(html).toContain("쌓인 호출 2개");
    expect(render(h(StackPanel, { cpu, isPushed: false })).match(/복귀 주소/g)).toHaveLength(2);
    expect(render(h(Simulator))).not.toContain("호출 흐름");
  });
});

describe("화면과 명령 연결", () => {
  it("첫 화면에 코드, 다음 줄, 레지스터 4개, 플래그와 256칸이 표시된다", () => {
    const html = render(h(Simulator));
    expect(html).toContain(EXAMPLES[0].name);
    expect(html).toContain("다음 1행");
    expect(html).toContain('aria-label="어셈블리 코드"');
    expect(html.match(/data-spot="memory-\d+"/g)).toHaveLength(256);
    expect(html.match(/data-spot="register-R\d"/g)).toHaveLength(4);
    expect(html).toContain("CF");
    expect(html).toContain("되돌리기");
  });

  it("실행 여부에 따라 실행과 멈춤 버튼이 바뀐다", () => {
    const ignore = () => {};
    const controls = {
      speed: "1" as const, setSpeed: ignore, canStep: true, canUndo: false,
      onStep: ignore, onUndo: ignore, onStop: ignore, onRun: ignore, onReset: ignore,
    };
    expect(render(h(ControlBar, { ...controls, running: false }))).toContain("실행</button>");
    expect(render(h(ControlBar, { ...controls, running: true }))).toContain("멈춤</button>");
  });

  it.each(EXAMPLES)("$id의 문제는 정답을 미리 보이지 않고 모든 단계의 설명을 렌더링한다", (example) => {
    const question = render(h(Prediction, { example }));
    expect(question).toContain(example.bridge);
    expect(question).not.toContain(example.why);
    const hash = encodeShare(example.code);
    if (!hash.ok) throw Error(hash.message);
    expect(decodeShare(hash.value)).toEqual({ ok: true, value: example.code });
    let sim = loadSimulator(example.code);
    while (sim.stepCount < 200 && !sim.cpu.halted) {
      sim = simulatorReducer(sim, { type: "step" });
      if (sim.runtimeError || !sim.parsed.ok) throw Error("실행할 수 없는 예제");
      const step = render(h(StepGuide, { simulator: sim }));
      expect(step).not.toMatch(/undefined|NaN/);
      expect(step).toContain(sim.cpu.halted ? "실행 완료" : "다음 ");
    }
    expect(sim.cpu.halted).toBe(true);
    expect(sim.cpu).toEqual(play(example.code).cpu);
  });

  it("첫 명령의 오류에서는 사용할 수 없는 되돌리기를 안내하지 않는다", () => {
    const html = render(h(StepGuide, { simulator: play("POP R0") }));
    expect(html).toContain("비어");
    expect(html).not.toContain("되돌리기");
  });

  it("STC, RCR, RCL을 차례로 실행한 값과 칸별 CF가 일치한다", () => {
    const sim = play(exampleById("reverse").code, 4);
    const last = getLastStep(sim);
    if (!last || !("count" in last.instruction)) throw Error("회전 단계가 없음");
    expect(traceShift(last.instruction, last.before).map((s) => [s.value, s.carry])).toEqual([
      [0xb5, 1], [0x6b, 1], [0xd7, 0], [0xae, 1],
    ]);
    expect(render(h(StepGuide, { simulator: sim }))).toContain("한 칸씩 비트와 CF 보기");
  });

  it("최근 실행 기록의 행 번호와 되돌아갈 시점이 일치한다", () => {
    const sim = play(exampleById("sum").code);
    const rows = recentSteps(sim, 8);
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ step: 18, line: 7, op: "HLT" });
    const markup = render(h(HistoryPanel, { simulator: sim, onRestore: () => {} }));
    for (const { step, line } of rows) {
      expect(markup).toContain(`${step}단계 실행 직전으로 되돌리기`);
      const restored = simulatorReducer(sim, { type: "restore", stepCount: step - 1 });
      expect(restored.parsed.ok && restored.parsed.program[restored.cpu.pc].line).toBe(line);
    }
  });

  it("2차원 배열의 주소 157과 표의 원소 80h가 일치한다", () => {
    const example = exampleById("matrix");
    const { cpu } = play(example.code);
    expect(cpu.registers.R1 + cpu.registers.R2).toBe(157);
    expect(cpu.memory[157]).toBe(0x80);
    expect(render(h(LessonMemory, { example, cpu, changed: null }))).toContain('class="pointed"><small>157</small>128');
  });

  it("메모리의 ASCII 바이트열은 입력 비트와 일치한다", () => {
    const { cpu } = play(exampleById("display").code);
    expect(String.fromCharCode(...cpu.memory.slice(32, 40))).toBe("10100110");
    expect(play(exampleById("ascii").code).cpu.memory.slice(32, 35)).toEqual([49, 50, 51]);
  });
});
