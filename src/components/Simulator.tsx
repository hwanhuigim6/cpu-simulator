"use client";

import { useRef } from "react";
import { EXAMPLES, findExample } from "@/examples/programs";
import { useFlight } from "@/hooks/useFlight";
import { useSimulator } from "@/hooks/useSimulator";
import { useProgram } from "@/hooks/useProgram";
import { usesCall } from "@/lib/calls";
import type { DataName } from "@/lib/cpu/types";
import { noteStep } from "@/lib/explain";
import { explainFlags } from "@/lib/flags";
import { getFlight } from "@/lib/flight";
import { Calculator, type CalculatorHandle } from "./Calculator";
import { CallPanel } from "./CallPanel";
import { CodeEditor } from "./CodeEditor";
import { ControlBar } from "./ControlBar";
import { HistoryPanel } from "./HistoryPanel";
import { Icon } from "./Icon";
import { DataPanel, LessonMemory } from "./ConceptNotes";
import { Lessons, Prediction } from "./Lessons";
import { MemoryPanel } from "./MemoryPanel";
import { NoticeBar } from "./NoticeBar";
import { RegisterPanel } from "./RegisterPanel";
import { StackPanel } from "./StackPanel";
import { StepGuide } from "./StepGuide";
import { ThemeToggle } from "./ThemeToggle";

const GUIDE_ID = "code-guide";
/** 매번 새 배열을 만들면 메모리 256칸을 다시 그리므로 하나를 계속 쓴다. */
const NO_DATA: readonly DataName[] = [];

export function Simulator() {
  const controls = useSimulator(EXAMPLES[0].code);
  const { simulator, nextLine, lastStep, changes } = controls;
  const { code, parsed, cpu, running, runtimeError, motionId, stepCount, history } = simulator;
  const { openCode, share, offline, notice, setNotice } = useProgram(code, controls.edit);
  const example = findExample(code);
  const calculator = useRef<CalculatorHandle>(null);
  const program = parsed.ok ? parsed.program : [];
  const data = parsed.ok ? parsed.data : NO_DATA;
  const hasCall = usesCall(code);
  const errors = !parsed.ok ? parsed.errors : runtimeError ? [runtimeError] : [];
  const status = errors.length ? "오류" : cpu.halted ? "실행 완료"
    : running ? "실행 중" : stepCount ? "일시 정지" : "준비";
  const op = lastStep?.instruction.op;
  const stored = changes.find((change) => change.kind === "memory");
  const changed = stored?.kind === "memory" ? stored.address : null;
  useFlight(motionId, lastStep && getFlight(lastStep.instruction, lastStep.before, cpu));

  /** 계산기가 화면을 가리는 동안 프로그램이 저 혼자 진행되지 않게 멈춘다. */
  function openCalculator(value?: number) {
    controls.stop();
    calculator.current?.open(value);
  }

  return (
    <>
      <header className="app-header">
        <div className="shell">
          <div className="brand">
            <span className="brand-icon"><Icon name="cpu" size={24} /></span>
            <h1>8비트 CPU 시뮬레이터</h1>
          </div>
          <div className="utilities">
            <button type="button" className="btn tool-button" aria-haspopup="dialog" aria-label="계산기"
              onClick={() => openCalculator()}>
              <Icon name="calculator" size={19} /><span>계산기</span>
            </button>
            <button type="button" className="btn share-button" onClick={share} disabled={offline && !code.trim()}
              aria-label={offline ? "코드 복사" : "코드 공유"}>
              <Icon name={offline ? "copy" : "share"} size={19} />
              <span>{offline ? "코드 복사" : "코드 공유"}</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      <Calculator ref={calculator} />
      <main className="shell">
        <div className="workspace-bar">
          <Lessons example={example} onChoose={openCode} onPause={controls.stop} />
          <ControlBar
            canStep={controls.canStep} canUndo={history.length > 0} running={running}
            speed={controls.speed} setSpeed={controls.setSpeed} onStep={controls.step}
            onUndo={controls.undo} onRun={controls.run} onStop={controls.stop} onReset={controls.reset} />
        </div>
        <div className="workspace-grid">
          <section className="panel source" aria-labelledby="source-title">
            <div className="section-title">
              <h2 id="source-title"><Icon name="code" size={21} />어셈블리 코드</h2>
              <div className="step-count">
                <span className={`status ${errors.length ? "problem" : ""}`}>{status}</span>
                <span>{stepCount.toLocaleString("ko-KR")}단계</span>
              </div>
            </div>
            <CodeEditor code={code} nextLine={runtimeError ? null : nextLine}
              lastLine={lastStep?.instruction.line ?? null}
              lastNote={lastStep ? noteStep(lastStep.instruction, lastStep.before, cpu, changes, program) : ""}
              errorLines={errors.flatMap((error) => error.line ?? [])}
              addresses={hasCall ? new Map(program.map(({ line }, address) => [line, address])) : null}
              returnLines={cpu.calls.flatMap(({ slot }) => program[cpu.memory[slot]]?.line ?? [])}
              describedBy={GUIDE_ID} onChange={(next) => { controls.edit(next); setNotice(null); }} />
            <section id={GUIDE_ID} className="guide" aria-label="실행 설명" aria-live={running ? "off" : "polite"}>
              <StepGuide simulator={simulator} />
            </section>
          </section>
          <RegisterPanel cpu={cpu} before={lastStep?.before ?? null} motionId={motionId}
            flags={lastStep && explainFlags(lastStep.instruction, lastStep.before)} onInspect={openCalculator} />
          <div className="insights">
            {example && <Prediction key={example.id} example={example} />}
            <HistoryPanel simulator={simulator} onRestore={controls.restore} />
          </div>
          <div className="data-area">
            {hasCall && <CallPanel code={code} program={program} cpu={cpu} />}
            {data.length > 0 && <DataPanel data={data} memory={cpu.memory} changed={changed} />}
            {example && <LessonMemory example={example} cpu={cpu} changed={changed} />}
            <div className="panel storage">
              <MemoryPanel memory={cpu.memory} sp={cpu.sp} data={data} changed={changed} motionId={changed === null ? 0 : motionId} />
              <StackPanel cpu={cpu} isPushed={motionId > 0 && (op === "PUSH" || op === "PUSHF" || op === "CALL")} />
            </div>
          </div>
        </div>
        <footer>학습용 8비트 CPU · R0~R3과 메모리 한 칸은 모두 8비트입니다. 실제 x86 명령을 이 CPU에 맞게 단순화했습니다.</footer>
      </main>
    </>
  );
}
