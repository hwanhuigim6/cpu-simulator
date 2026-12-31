import { memo, useState, type KeyboardEvent } from "react";
import type { CpuState, DataName } from "@/lib/cpu/types";
import { Icon } from "./Icon";

const SIDE = Array.from({ length: 16 }, (_, index) => index);

type Props = {
  memory: CpuState["memory"];
  sp: number;
  /** BYTE로 만든 데이터의 이름. 칸을 고르면 어느 데이터인지 함께 보여 준다. */
  data: readonly DataName[];
  changed: number | null;
  motionId: number;
};

/** 레지스터만 바뀐 단계에서는 256칸 전체를 다시 그리지 않는다. */
export const MemoryPanel = memo(function MemoryPanel({ memory, sp, data, changed, motionId }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const shown = selected ?? changed;
  const owner = data.find(({ address, length }) => shown !== null && shown >= address && shown < address + length);

  function navigate(event: KeyboardEvent<HTMLTableElement>) {
    const moves = new Map([["ArrowLeft", -1], ["ArrowRight", 1], ["ArrowUp", -16], ["ArrowDown", 16]]);
    const delta = moves.get(event.key);
    if (delta === undefined) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(memory.length - 1, (shown ?? 0) + delta));
    setSelected(next);
    event.currentTarget.querySelector(`[data-spot="memory-${next}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  return (
    <section className="memory" aria-labelledby="memory-title">
      <div className="section-title">
        <h2 id="memory-title"><Icon name="memory" size={18} />메모리</h2>
        <small>256 바이트</small>
      </div>
      <div className="memory-scroll">
        <table aria-labelledby="memory-title" aria-describedby="memory-readout" tabIndex={0}
          onKeyDown={navigate} onBlur={() => setSelected(null)}>
          <caption className="sr-only">왼쪽 행의 시작 주소와 위쪽 열 번호를 더하면 실제 주소가 됩니다.</caption>
          <thead>
            <tr>
              <td />
              {SIDE.map((column) => <th key={column} scope="col">{column}</th>)}
            </tr>
          </thead>
          <tbody>
            {SIDE.map((row) => (
              <tr key={row}>
                <th scope="row">{row * 16}</th>
                {SIDE.map((column) => {
                  const address = row * 16 + column;
                  const value = memory[address];
                  const isChanged = address === changed;
                  return (
                    <td key={isChanged ? `${column}-${motionId}` : column}
                      data-spot={`memory-${address}`} title={`${address}번 칸 · 값 ${value}`}
                      onMouseEnter={() => setSelected(address)} onMouseLeave={() => setSelected(null)}
                      onClick={() => setSelected(address)}
                      className={`${address >= sp ? "stack-cell" : ""} ${value ? "used" : ""} ${selected === address ? "selected" : ""}
                        ${isChanged ? "changed" : ""} ${isChanged && motionId > 0 ? "motion-safe:animate-flash" : ""}`}>
                      {value || <span className="sr-only">0</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p id="memory-readout" className="memory-note" aria-live={selected === null ? "off" : "polite"}>
        {shown === null ? "빈칸은 0입니다. 클릭하거나 방향키로 살펴보세요." :
          `주소 ${shown}${owner && shown !== null ? `(${owner.name}${shown > owner.address ? `+${shown - owner.address}` : ""})` : ""} · 값 ${memory[shown]} · ${memory[shown].toString(2).padStart(8, "0")}${shown >= sp ? " · 스택" : ""}`}
      </p>
    </section>
  );
});
