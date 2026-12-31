import { SPEEDS, type Speed } from "@/hooks/useSimulator";
import { Icon } from "./Icon";

type Props = {
  canStep: boolean;
  canUndo: boolean;
  running: boolean;
  speed: Speed;
  setSpeed: (value: Speed) => void;
  onStep: () => void;
  onUndo: () => void;
  onRun: () => void;
  onStop: () => void;
  onReset: () => void;
};

export function ControlBar(props: Props) {
  const { canStep, canUndo, running, onStep, onUndo, onRun, onStop, onReset } = props;
  return (
    <div className="controls" role="group" aria-label="실행 제어">
      <label className="speed">
        <Icon name="speed" />
        <select aria-label="실행 속도" value={props.speed} onChange={(e) => props.setSpeed(e.target.value as Speed)}>
          {Object.entries(SPEEDS).map(([key, { label }]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <Icon name="down" size={15} />
      </label>
      <div className="button-group">
        <button type="button" onClick={onReset} className="btn btn-plain" title="처음으로" aria-label="처음으로">
          <Icon name="reset" /><span className="control-name">처음으로</span>
        </button>
        <button type="button" onClick={onUndo} aria-disabled={!canUndo} className="btn btn-plain" title="되돌리기" aria-label="되돌리기">
          <Icon name="undo" /><span className="control-name">되돌리기</span>
        </button>
      </div>
      <button type="button" onClick={running ? onStop : onRun}
        aria-disabled={!running && !canStep} className="btn btn-plain run-button">
        <Icon name={running ? "pause" : "play"} size={16} />{running ? "멈춤" : "실행"}
      </button>
      <button type="button" onClick={onStep} aria-disabled={!canStep} className="btn btn-main">
        <Icon name="step" size={17} />한 단계
      </button>
    </div>
  );
}
