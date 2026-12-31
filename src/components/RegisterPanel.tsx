import { REGISTER_NAMES, type CpuState } from "@/lib/cpu/types";
import { signedByte } from "@/lib/cpu/state";
import { Icon } from "./Icon";

const PLACE_VALUES = [128, 64, 32, 16, 8, 4, 2, 1];
type Props = { cpu: CpuState; before: CpuState | null; motionId: number };

export function RegisterPanel({ cpu, before, motionId }: Props) {
  return (
    <section className="panel registers" aria-labelledby="registers-title">
      <div className="section-title">
        <h2 id="registers-title"><Icon name="registers" size={20} />레지스터</h2>
        <div className="bit-legend"><i />1인 비트 <i />바뀐 값</div>
      </div>
      <div className="register-grid">
        <div aria-hidden className="register-row bit-labels">
          <span>이름</span>
          <span className="bits">
            {PLACE_VALUES.map((value) => <span key={value}>{value}</span>)}
          </span>
          <span>10진수</span>
        </div>
        {REGISTER_NAMES.map((name) => {
          const value = cpu.registers[name];
          const old = before?.registers[name] ?? value;
          return (
            <div key={name} className="register-row">
              <strong>{name}</strong>
              <div aria-hidden className="bits">
                {PLACE_VALUES.map((place) => (
                  <span key={place} className={`bit ${value & place ? "on" : ""} ${(value ^ old) & place ? "changed" : ""}`}>
                    {Number(Boolean(value & place))}
                  </span>
                ))}
              </div>
              <span className="sr-only">2진수 {value.toString(2).padStart(8, "0")}, 10진수 </span>
              <span className="decimal" title={`부호 있는 값 ${signedByte(value)}`}>
                {value !== old && <s><span className="sr-only">이전 값 </span>{old}</s>}
                <strong data-spot={`register-${name}`}>
                  {value !== old && <PenCircle key={motionId} isDrawn={motionId > 0} />}
                  {value}
                </strong>
              </span>
            </div>
          );
        })}
      </div>
      <dl className="specials">
        <Special name="PC" label="다음 명령" value={cpu.pc} old={before?.pc} />
        <Special name="SP" label="스택 위치" value={cpu.sp} old={before?.sp} />
        <Special name="Z" label="제로" value={Number(cpu.zero)} old={before && Number(before.zero)} />
        <Special name="CF" label="캐리" value={Number(cpu.carry)} old={before && Number(before.carry)} />
      </dl>
    </section>
  );
}

function PenCircle({ isDrawn }: { isDrawn: boolean }) {
  return (
    <svg viewBox="0 0 60 44" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full text-pen">
      <path pathLength={1} className={isDrawn ? "motion-safe:animate-draw" : ""}
        d="M41 4C22-1 4 8 4 22C4 36 20 42 33 41C48 40 57 31 56 20C55 9 42 3 25 5"
        fill="none" stroke="currentColor" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  );
}

type SpecialProps = { name: string; label: string; value: number; old?: number | null };

function Special({ name, label, value, old }: SpecialProps) {
  const changed = old != null && old !== value;
  return (
    <div>
      <dt>{name} <span>{label}</span></dt>
      <dd data-spot={name.toLowerCase()} className={changed ? "changed" : ""}>
        {changed && <small>{old} → </small>}{value}
      </dd>
    </div>
  );
}
