import { shiftCount } from "@/lib/cpu/operands";
import { explainStep } from "@/lib/explain";
import { getInstructionText, getLastStep, getNextLine, RUN_LIMIT, type Simulator } from "@/lib/simulator";
import { traceShift } from "@/lib/trace";
import { Icon } from "./Icon";

export function StepGuide({ simulator }: { simulator: Simulator }) {
  const { code, parsed, cpu, stepCount, runtimeError, limitReached, history } = simulator;
  if (!parsed.ok) return (
    <div className="problem">
      <strong>고칠 곳 {parsed.errors.length}개</strong>
      <ul>
        {parsed.errors.map((error, index) => (
          <li key={index}><strong>{error.line}행</strong> {error.message}</li>
        ))}
      </ul>
    </div>
  );
  if (!parsed.program.length) return <p>코드를 쓰면 한 줄씩 실행할 수 있습니다.</p>;
  if (runtimeError) return (
    <div className="problem">
      <strong>{runtimeError.line}행에서 멈췄습니다</strong>
      <p>{runtimeError.message}</p>
      <p>값은 실행 직전 그대로입니다. {history.length ? "되돌리기를 누르거나 코드를 고쳐 보세요." : "첫 행부터 코드를 확인해 보세요."}</p>
    </div>
  );

  const line = getNextLine(simulator);
  const last = getLastStep(simulator);
  const shift = last && "count" in last.instruction && shiftCount(last.instruction, last.before) > 1
    ? traceShift(last.instruction, last.before) : null;
  return (
    <>
      {limitReached && <p className="problem">{RUN_LIMIT.toLocaleString("ko-KR")}단계에서 멈췄습니다. 반복 조건을 확인하세요.</p>}
      {last ? (
        <>
          <p className="guide-label">방금 실행 <strong>{last.instruction.line}행</strong> {getInstructionText(code, last.instruction.line)}</p>
          <p>{explainStep(last.instruction, last.before, cpu, parsed.program)}</p>
          {["MUL", "IMUL", "DIV", "IDIV"].includes(last.instruction.op) && (
            <p className="model-note">
              {last.instruction.op.endsWith("DIV")
                ? "x86의 나눗셈 뒤에는 플래그가 정해져 있지 않습니다. 이 모형은 이전 값을 유지합니다."
                : "x86의 곱셈 뒤에는 ZF와 SF가 정해져 있지 않습니다. 이 모형은 이전 값을 유지합니다."}
            </p>
          )}
          {shift && (
            <details className="bit-steps" key={stepCount}>
              <summary>한 칸씩 비트와 CF 보기</summary>
              <ol>
                {shift.map(({ bits, value, carry }, i) => (
                  <li key={i}>
                    <span>{i === 0 ? "실행 전" : i + "칸"}</span>
                    <b>{bits.slice(0, 4)} {bits.slice(4)}</b><span>{value}</span><span>CF {carry}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      ) : (
        <p className="first-tip"><Icon name="bulb" size={18} />
          {stepCount === 0 ? "노란 줄을 보고 바뀔 값을 예상한 뒤 ‘한 단계’를 눌러 보세요." : "남아 있는 가장 오래된 기록입니다. 처음부터 보려면 ‘처음으로’를 누르세요."}
        </p>
      )}
      <p className="next-up">
        {line === null ? <><Icon name="check" size={16} />실행 완료</>
          : <><strong>다음 {line}행</strong> {getInstructionText(code, line)}</>}
      </p>
    </>
  );
}
