import type { Example } from "@/examples/programs";
import type { CpuState } from "@/lib/cpu/types";
import { Icon } from "./Icon";

export function ConceptNotes({ example }: { example: Example }) {
  return (
    <details className="compare">
      <summary>
        <span><Icon name="book" size={16} />실제 x86과 비교</span>
        <Icon name="down" size={15} />
      </summary>
      <p>{example.bridge}</p>
      {example.compare && (
        <>
          <h3>{example.compare.title}</h3>
          <pre>{example.compare.code}</pre>
        </>
      )}
    </details>
  );
}

type Props = { example: Example; cpu: CpuState; changed: number | null };

/** 메모리 사본을 따로 유지하지 않고 현재 CPU에서 읽어 되돌리기와 항상 일치시킨다. */
export function LessonMemory({ example, cpu, changed }: Props) {
  if (example.id === "matrix") {
    const address = cpu.registers.R1 + cpu.registers.R2;
    return (
      <div className="live-data">
        <p><b>3행 5열 표</b> <span>주소 150~164 · 칸마다 1바이트</span></p>
        <table aria-label="메모리를 행과 열로 다시 배치한 표">
          <thead><tr><td />{[0, 1, 2, 3, 4].map((i) => <th key={i} scope="col">{i}열</th>)}</tr></thead>
          <tbody>
            {[0, 1, 2].map((row) => (
              <tr key={row}>
                <th scope="row">{row}행</th>
                {[0, 1, 2, 3, 4].map((col) => {
                  const cell = 150 + row * 5 + col;
                  return (
                    <td key={cell} className={cell === changed || cell === address ? "pointed" : ""}>
                      <small>{cell}</small>{cpu.memory[cell]}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p>R1 + R2 = {cpu.registers.R1} + {cpu.registers.R2} = {address}</p>
      </div>
    );
  }
  if (example.id !== "ascii" && example.id !== "display") return null;
  const buffer = cpu.memory.slice(32, example.id === "ascii" ? 35 : 40);
  return (
    <div className="live-data">
      <p><b>문자 버퍼</b> <span>주소 32~{31 + buffer.length} · ASCII</span></p>
      <div className="buffer">
        {buffer.map((value, index) => (
          <span key={index} className={changed === 32 + index ? "pointed" : ""}>
            <small>{value}</small>{value ? String.fromCharCode(value) : "·"}
          </span>
        ))}
      </div>
    </div>
  );
}
