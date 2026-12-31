import { MEMORY_SIZE } from "@/lib/cpu/state";
import type { CpuState } from "@/lib/cpu/types";
import { Icon } from "./Icon";

export function StackPanel({ cpu, isPushed }: { cpu: CpuState; isPushed: boolean }) {
  // 스택이 길어져도 SP가 가리키는 칸부터 표시한다.
  const values = cpu.memory.slice(cpu.sp);
  const returns = new Set(cpu.calls.map(({ slot }) => slot));
  return (
    <section className="stack" aria-labelledby="stack-title">
      <div className="section-title">
        <h2 id="stack-title"><Icon name="stack" size={18} />스택</h2>
        <small>{MEMORY_SIZE - cpu.sp}개</small>
      </div>
      <div data-spot="stack" className="stack-body">
        {!values.length ? (
          <div className="stack-empty">
            <Icon name="stack" size={30} />
            <span>비어 있음</span>
          </div>
        ) : (
          <ol key={cpu.sp} aria-label="스택 맨 위부터">
            {values.map((value, index) => (
              <li key={cpu.sp + index} data-spot={`stack-${cpu.sp + index}`}
                className={isPushed && index === 0 ? "motion-safe:animate-drop" : ""}>
                <span>
                  {index === 0 && <b>SP</b>} {cpu.sp + index}
                  {returns.has(cpu.sp + index) && <em>복귀 주소</em>}
                </span>
                <strong>{value}</strong>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
