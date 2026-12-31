import { useRef, useState } from "react";
import { CONCEPTS, EXAMPLES, type Example } from "@/examples/programs";
import { ConceptNotes } from "./ConceptNotes";
import { Icon } from "./Icon";

type Props = {
  example?: Example;
  onChoose: (code: string) => boolean;
  onPause: () => void;
};

export function Lessons({ example, onChoose, onPause }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const index = example ? EXAMPLES.indexOf(example) : -1;
  function select(next: Example) {
    if (next === example || onChoose(next.code)) dialog.current?.close();
  }
  function open() {
    onPause();
    dialog.current?.showModal();
    dialog.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className="lesson-switch">
      {/* 제목은 실습마다 길이가 다르다. 버튼을 제목 앞에 두어야 연달아 눌러도 자리가 움직이지 않는다. */}
      <div className="lesson-nav">
        <button type="button" aria-label="이전 예제" title="이전 예제" disabled={index <= 0}
          onClick={() => select(EXAMPLES[index - 1])}><Icon name="left" size={17} /></button>
        <button type="button" aria-label="다음 예제" title="다음 예제" disabled={index >= EXAMPLES.length - 1}
          onClick={() => select(EXAMPLES[index + 1])}><Icon name="right" size={17} /></button>
      </div>
      <button type="button" className="lesson-title" aria-haspopup="dialog" aria-label="예제 선택" onClick={open}>
        <span className="concept"><Icon name="book" size={17} />{example?.concept ?? "자유 실습"}</span>
        <span className="lesson-name">{example?.name ?? "직접 쓴 코드"}</span>
        <Icon name="down" size={19} />
      </button>
      <dialog className="catalog" aria-labelledby="catalog-title" ref={dialog}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="catalog-head">
          <div>
            <h2 id="catalog-title">예제 선택 <span>{EXAMPLES.length}</span></h2>
            <p>개념별로 묶었습니다. 처음이라면 위에서부터 차례로 풀어 보세요.</p>
          </div>
          <button type="button" className="btn icon-button" aria-label="닫기" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="catalog-body">
          {CONCEPTS.map((concept) => (
            <section key={concept}>
              <h3>{concept}</h3>
              {EXAMPLES.filter((item) => item.concept === concept).map((item) => (
                <button type="button" key={item.id} aria-current={item === example} onClick={() => select(item)}>
                  <span>{item.name}</span>
                  {item === example && <Icon name="check" />}
                </button>
              ))}
            </section>
          ))}
        </div>
      </dialog>
    </div>
  );
}

/** 문제를 바꾸면 부모가 key로 폼을 새로 만든다. 오답에는 정답 대신 관찰할 지점을 준다. */
export function Prediction({ example }: { example: Example }) {
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState<"hint" | "right" | "wrong" | null>(null);
  const { goal, answer, why, hint } = example;
  const max = goal === "CF" || goal === "Z" ? 1 : goal === "SP" ? 256 : 255;

  return (
    <section className="panel prediction" aria-labelledby="prediction-title">
      <div className="section-title">
        <h2 id="prediction-title"><Icon name="target" size={19} />결과 예측</h2>
        <button type="button" className="hint-button" aria-expanded={feedback === "hint"}
          onClick={() => setFeedback(feedback === "hint" ? null : "hint")}>
          <Icon name="bulb" size={16} />{feedback === "hint" ? "힌트 닫기" : "힌트 보기"}
        </button>
      </div>
      <form onSubmit={(event) => {
        event.preventDefault();
        setFeedback(Number(value) === answer ? "right" : "wrong");
      }}>
        <label htmlFor="prediction-input">실행이 끝나면 <strong>{goal}</strong>의 값은 얼마일까요?</label>
        <div>
          <input id="prediction-input" inputMode="numeric" type="number" min={0} max={max} required
            value={value} placeholder={`0~${max}`}
            onChange={(e) => { setValue(e.target.value); if (feedback !== "hint") setFeedback(null); }} />
          <button type="submit" className="btn btn-soft">확인</button>
        </div>
      </form>
      <div aria-live="polite">
        {feedback && <p className="feedback">
          {feedback === "right" && <><strong>맞았어요! </strong>{why}</>}
          {feedback === "wrong" && <strong>다시 생각해 보세요. </strong>}
          {feedback !== "right" && hint}
        </p>}
      </div>
      <ConceptNotes example={example} />
    </section>
  );
}
