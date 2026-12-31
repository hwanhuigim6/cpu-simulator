import { viewCalls, type Spot } from "@/lib/calls";
import type { CpuState, Program } from "@/lib/cpu/types";
import { getInstructionText } from "@/lib/simulator";
import { Icon } from "./Icon";

type Props = { code: string; program: Program; cpu: CpuState };

/** CALL이 있는 코드에서 실행 주소와 복귀 주소가 어떻게 이어지는지 보여 준다. */
export function CallPanel({ code, program, cpu }: Props) {
  const { current, back, jump, message, isMismatch, frames } = viewCalls(program, cpu);
  const textOf = (spot: Spot) =>
    spot.line === null ? "프로그램 끝" : `${spot.line}행 ${getInstructionText(code, spot.line)}`;

  return (
    <section className="panel calls" aria-labelledby="calls-title">
      <div className="section-title">
        <h2 id="calls-title"><Icon name="call" size={18} />호출 흐름</h2>
        <small>쌓인 호출 {frames.length}개</small>
      </div>
      <dl className="call-spots">
        {([["실행 주소", current], ["복귀 주소", back], ["이동할 주소", jump]] as const).map(([name, spot]) => (
          <div key={name} className={name === "복귀 주소" ? "back" : ""}>
            <dt>{name}</dt>
            <dd>
              <strong>{spot?.address ?? "–"}</strong>
              <span>{spot ? textOf(spot) : "없음"}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className={`call-message ${isMismatch ? "problem" : ""}`}>{message}</p>
      {/* 호출이 쌓여도 아래의 메모리와 스택이 밀리지 않게 높이를 정해 두고 안에서 스크롤한다. */}
      <div className="call-frames">
        {frames.length === 0 ? <p>아직 돌아오지 않은 호출이 여기에 쌓입니다.</p> : (
          <ol aria-label="최근에 부른 것부터">
            {frames.map(({ slot, label, callLine, back: target }) => (
              <li key={slot}>
                <strong>{label}</strong>
                <span>{callLine}행에서 부름</span>
                <span>복귀 주소 <b>{target.address}</b></span>
                <span>스택 {slot}번</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="call-legend">
        행 번호 옆의 <b>굵은 번호</b>가 명령의 주소입니다. 여기서는 1씩, 실제 x86에서는 명령의 길이만큼 늘어납니다.
      </p>
    </section>
  );
}
