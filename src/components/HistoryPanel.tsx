import type { Simulator } from "@/lib/simulator";
import { recentSteps } from "@/lib/trace";
import { Icon } from "./Icon";

type Props = { simulator: Simulator; onRestore: (count: number) => void };

export function HistoryPanel({ simulator, onRestore }: Props) {
  const steps = recentSteps(simulator, 8);
  return (
    <section className="panel history" aria-labelledby="history-title">
      <div className="section-title">
        <h2 id="history-title"><Icon name="history" size={19} />실행 기록</h2>
        <small>최근 8단계</small>
      </div>
      {!steps.length ? (
        <p>한 단계씩 실행하면 명령과 바뀐 값이 여기에 쌓입니다.</p>
      ) : (
        <>
          <ol>
            {steps.map(({ step, line, op, summary }) => (
              <li key={step}>
                <span>{step}단계</span>
                <span>{line}행</span>
                <strong>{op}</strong>
                <span>{summary}</span>
                <button type="button" className="icon-button" title={`${step}단계 실행 직전으로 되돌리기`}
                  aria-label={`${step}단계 실행 직전으로 되돌리기`} onClick={() => onRestore(step - 1)}>
                  <Icon name="undo" size={16} />
                </button>
              </li>
            ))}
          </ol>
          <p>화살표를 누르면 해당 명령을 실행하기 직전으로 돌아갑니다.</p>
        </>
      )}
    </section>
  );
}
