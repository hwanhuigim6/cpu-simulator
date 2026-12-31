"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { findNames, highlightLine, type TokenKind } from "@/lib/highlight";
import { splitLines } from "@/lib/simulator";

const MIN_LINES = 8;

const TOKEN_COLORS: Record<TokenKind, string> = {
  op: "text-code-op",
  register: "text-code-register",
  number: "text-code-number",
  label: "text-code-label",
  comment: "text-code-comment",
  plain: "",
};

type Props = {
  code: string;
  nextLine: number | null;
  lastLine: number | null;
  /** 방금 실행한 행 옆에 적을 말. 예: 5 → 4 */
  lastNote: string;
  errorLines: number[];
  describedBy: string;
  /** 행 번호로 찾는 명령의 주소. null이면 주소 열을 그리지 않는다. */
  addresses: ReadonlyMap<number, number> | null;
  /** 아직 돌아오지 않은 CALL이 돌아올 행 */
  returnLines: readonly number[];
  onChange: (code: string) => void;
};

/**
 * textarea는 글자마다 색을 다르게 할 수 없다.
 * 그래서 색칠한 글자와 형광펜은 뒤의 층에 그리고, 앞의 textarea는 글자를 투명하게 해서 입력만 받는다.
 * 두 층의 글자 위치가 같아야 하므로, 앞뒤 글자에 따라 간격이 달라지는 커닝과 합자를 끈다.
 */
export function CodeEditor(props: Props) {
  const { code, nextLine, lastLine, lastNote, errorLines, describedBy, addresses, returnLines, onChange } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const errors = new Set(errorLines);
  // 실행 중에는 코드가 그대로이므로 같은 Set을 넘겨서 모든 행을 다시 그리지 않게 한다.
  const names = useMemo(() => findNames(code), [code]);
  const lines = splitLines(code);
  while (lines.length < MIN_LINES) lines.push("");

  useEffect(() => {
    const box = boxRef.current;
    // 글을 쓰는 중에 화면이 다음 행으로 튀지 않게, 편집 중에는 움직이지 않는다.
    if (!box || nextLine === null || document.activeElement === inputRef.current) return;
    const row = box.querySelector<HTMLElement>("[data-row]");
    if (!row) return;
    const height = row.getBoundingClientRect().height;
    const padding = parseFloat(getComputedStyle(box).paddingTop);
    const top = padding + (nextLine - 1) * height;
    const bottom = top + height;
    if (top < box.scrollTop + padding) box.scrollTop = top - padding;
    else if (bottom + padding > box.scrollTop + box.clientHeight) box.scrollTop = bottom + padding - box.clientHeight;
  }, [nextLine]);

  return (
    <div ref={boxRef} className="editor">
      <div className="flex min-w-full w-max">
        <div aria-hidden className={`gutter ${addresses ? "with-address" : ""}`}>
          {lines.map((_, index) => (
            <div key={index} className={index + 1 === nextLine ? "active" : ""}>
              {index + 1}
              {addresses && <span>{addresses.get(index + 1)}</span>}
            </div>
          ))}
        </div>

        <div className="relative grow">
          <div aria-hidden className="select-none">
            {lines.map((text, index) => {
              const line = index + 1;
              const isError = errors.has(line);
              return (
                <Line
                  key={index}
                  line={line}
                  text={text}
                  names={names}
                  isNext={line === nextLine}
                  isError={isError}
                  isReturn={returnLines.includes(line)}
                  note={isError ? "오류" : line === lastLine ? lastNote : ""}
                />
              );
            })}
          </div>

          <textarea
            ref={inputRef}
            aria-label="어셈블리 코드"
            aria-invalid={errorLines.length > 0}
            aria-describedby={describedBy}
            value={code}
            onChange={(event) => onChange(event.target.value)}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="code-input"
          />
        </div>
      </div>
    </div>
  );
}

type LineProps = {
  line: number; text: string; names: ReadonlySet<string>; isNext: boolean; isError: boolean; isReturn: boolean; note: string;
};

/** 자동 실행 중에는 1초에 여러 번 다시 그린다. 달라진 행만 그리도록 memo로 감싼다. */
const Line = memo(function Line({ line, text, names, isNext, isError, isReturn, note }: LineProps) {
  return (
    <div data-row={line} className={`code-line ${isNext ? "active" : ""}`}>
      <span
        data-spot={`line-${line}`}
        className={`source-text ${isError ? "underline decoration-pen decoration-wavy decoration-2 underline-offset-4" : ""}`}
      >
        {highlightLine(text, names).map((token, index) => (
          <span key={index} className={TOKEN_COLORS[token.kind]}>
            {token.text}
          </span>
        ))}
      </span>
      {isReturn && <span className="return-tag">돌아올 곳</span>}
      {/* REP처럼 같은 줄을 다시 실행할 때는 메모만 쓴다. 다음 줄인 것은 형광펜으로 알 수 있다. */}
      {isNext && note === "" && <span className="next-tag">다음 줄</span>}
      {note !== "" && (
        // 코드가 길어 가로로 밀어 보는 중에도 메모는 오른쪽 끝에 남는다.
        <span className="line-note">
          {note}
        </span>
      )}
    </div>
  );
});
