import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { signedByte } from "@/lib/cpu/state";
import { withMinus } from "@/lib/flags";
import {
  calculateFlags, divideByTwo, formatByte, parseBase, parseByte, toBinary, toHex, type Base,
} from "@/lib/number";
import { Icon } from "./Icon";

const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];

export type CalculatorHandle = {
  /** 값을 주면 그 값의 진수 변환을 바로 보여 준다. */
  open: (value?: number) => void;
};

export function Calculator({ ref }: { ref: Ref<CalculatorHandle> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<"base" | "flags">("base");
  const [value, setValue] = useState(156);

  useImperativeHandle(ref, () => ({
    open(next) {
      if (next !== undefined) {
        setValue(next);
        setTab("base");
      }
      dialog.current?.showModal();
    },
  }), []);

  return (
    <dialog className="catalog calculator" aria-labelledby="calculator-title" ref={dialog}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="catalog-head">
        <h2 id="calculator-title">계산기</h2>
        <div className="tabs" role="group" aria-label="계산기 종류">
          <button type="button" aria-pressed={tab === "base"} onClick={() => setTab("base")}>진수 변환</button>
          <button type="button" aria-pressed={tab === "flags"} onClick={() => setTab("flags")}>플래그 계산</button>
        </div>
        <button type="button" className="btn icon-button" aria-label="닫기" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      <div className="catalog-body">
        {/* 탭을 오가도 적어 둔 값이 남도록 지우지 않고 숨긴다. */}
        <div hidden={tab !== "base"}><BaseConverter value={value} onChange={setValue} /></div>
        <div hidden={tab !== "flags"}><FlagCalculator /></div>
      </div>
    </dialog>
  );
}

const FIELDS: { base: Base; label: string; range: string }[] = [
  { base: "unsigned", label: "10진수", range: "0~255로 적어 주세요." },
  { base: "signed", label: "부호 있는 10진수", range: "−128~127로 적어 주세요." },
  { base: "binary", label: "2진수", range: "0과 1을 여덟 자리까지 적어 주세요." },
  { base: "hex", label: "16진수", range: "00~FF로 적어 주세요." },
];

export function BaseConverter({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  // 적는 중인 칸은 사용자가 쓴 글자를 그대로 두고, 나머지 칸만 새 값으로 바꾼다.
  const [draft, setDraft] = useState<{ base: Base; text: string } | null>(null);
  const invalid = draft && parseBase(draft.text, draft.base) === null
    ? FIELDS.find(({ base }) => base === draft.base) : undefined;

  function flip(place: number) {
    setDraft(null);
    onChange(value ^ place);
  }

  return (
    <>
      <div className="base-fields">
        {FIELDS.map(({ base, label }) => (
          <label key={base}>
            <span>{label}</span>
            <input
              value={draft?.base === base ? draft.text : formatByte(value, base)}
              inputMode={base === "unsigned" ? "numeric" : "text"}
              autoComplete="off" autoCapitalize="off" spellCheck={false}
              aria-invalid={invalid?.base === base}
              aria-describedby="base-error"
              onFocus={(event) => event.target.select()}
              onBlur={() => setDraft(null)}
              onChange={(event) => {
                const text = event.target.value;
                setDraft({ base, text });
                const next = parseBase(text, base);
                if (next !== null) onChange(next);
              }}
            />
          </label>
        ))}
      </div>
      <p id="base-error" className="tool-tip" aria-live="polite">
        {invalid ? <span className="problem">{invalid.label}는 {invalid.range}</span>
          : "아무 칸이나 고치거나 비트를 누르면 나머지가 함께 바뀝니다."}
      </p>

      <div className="nibbles">
        {[PLACES.slice(0, 4), PLACES.slice(4)].map((places, index) => {
          const nibble = index === 0 ? value >>> 4 : value & 15;
          return (
            <div key={index} className="nibble">
              <div>
                {places.map((place) => (
                  <button type="button" key={place} aria-pressed={Boolean(value & place)}
                    aria-label={`${place}의 자리`} onClick={() => flip(place)}>
                    <small>{place}</small>
                    <span className={`bit ${value & place ? "on" : ""}`}>{Number(Boolean(value & place))}</span>
                  </button>
                ))}
              </div>
              <p>16진수 <strong>{nibble.toString(16).toUpperCase()}</strong></p>
            </div>
          );
        })}
      </div>

      <Conversions value={value} />
    </>
  );
}

function Conversions({ value }: { value: number }) {
  const binary = toBinary(value);
  const steps = divideByTwo(value);
  const digits = steps.map(({ remainder }) => remainder).reverse().join("");
  const places = PLACES.filter((place) => value & place);
  const hex = toHex(value);
  const inverted = value ^ 0xff;

  return (
    <div className="flows">
      <section>
        <h3>10진수 → 2진수</h3>
        <p>2로 계속 나누고 나머지를 <b>아래에서 위로</b> 읽습니다.</p>
        <ol className="division">
          {steps.map((step) => (
            <li key={step.value}>
              <span>{step.value} ÷ 2 = {step.quotient}</span>
              <span>나머지 <b>{step.remainder}</b></span>
            </li>
          ))}
        </ol>
        <p className="answer">{digits}{digits !== binary && <> → 앞을 0으로 채워 {binary}</>}</p>
      </section>
      <div>
        <section>
          <h3>2진수 → 10진수</h3>
          <p>1이 있는 자리의 값을 더합니다.</p>
          <p className="answer">{places.length ? `${places.join(" + ")}${places.length > 1 ? ` = ${value}` : ""}` : "1이 없어서 0"}</p>
        </section>
        <section>
          <h3>2진수 → 16진수</h3>
          <p>네 자리씩 끊어 읽습니다. 10~15는 A~F로 씁니다.</p>
          <p className="answer">
            {[value >>> 4, value & 15].map((nibble, index) => (
              <span key={index}>{nibble.toString(2).padStart(4, "0")} = {nibble}{nibble > 9 && ` → ${nibble.toString(16).toUpperCase()}`}</span>
            ))}
          </p>
          <p>어셈블리 코드에는 {/^[A-F]/.test(hex) ? <><b>0{hex}h</b>로 씁니다. 글자로 시작하면 이름과 헷갈려서 앞에 0을 붙입니다.</> : <><b>{hex}h</b>로 씁니다.</>}</p>
        </section>
        <section>
          <h3>부호 있는 값(2의 보수)</h3>
          {value < 128 ? <p>맨 앞 비트가 0이라 그대로 <b>{value}</b>입니다.</p> : (
            <>
              <p>맨 앞 비트가 1이라 음수입니다. 비트를 뒤집고 1을 더하면 크기가 나옵니다.</p>
              <p className="answer">
                <span>뒤집기 {toBinary(inverted)}</span>
                <span>1 더하기 {toBinary(inverted + 1)} = {inverted + 1}</span>
                <span>부호 붙이기 {withMinus(signedByte(value))}</span>
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const WRONG_BYTE = "−128~255의 10진수, 0C8h 같은 16진수, 11001000b 같은 2진수로 적어 주세요.";

export function FlagCalculator() {
  const [op, setOp] = useState<"ADD" | "SUB">("ADD");
  const [texts, setTexts] = useState({ a: "200", b: "100" });
  const a = parseByte(texts.a);
  const b = parseByte(texts.b);
  const isAdd = op === "ADD";

  return (
    <>
      <div className="flag-form">
        <label>
          <span>A</span>
          <input value={texts.a} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={a === null} aria-describedby="flag-error"
            onFocus={(event) => event.target.select()} onChange={(event) => setTexts({ ...texts, a: event.target.value })} />
        </label>
        <div className="tabs" role="group" aria-label="연산">
          <button type="button" aria-pressed={isAdd} onClick={() => setOp("ADD")}>+ 더하기</button>
          <button type="button" aria-pressed={!isAdd} onClick={() => setOp("SUB")}>− 빼기</button>
        </div>
        <label>
          <span>B</span>
          <input value={texts.b} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={b === null} aria-describedby="flag-error"
            onFocus={(event) => event.target.select()} onChange={(event) => setTexts({ ...texts, b: event.target.value })} />
        </label>
      </div>
      <p id="flag-error" className="tool-tip" aria-live="polite">
        {a === null || b === null ? <span className="problem">{WRONG_BYTE}</span>
          : isAdd ? "ADD를 실행했을 때의 플래그입니다."
          : "SUB를 실행했을 때의 플래그입니다. CMP도 플래그는 똑같이 바뀝니다."}
      </p>
      {a !== null && b !== null && <FlagResult op={op} a={a} b={b} />}
    </>
  );
}

function FlagResult({ op, a, b }: { op: "ADD" | "SUB"; a: number; b: number }) {
  const { result, carries, flags } = calculateFlags(op, a, b);
  const isAdd = op === "ADD";
  return (
    <>
      <div className="column-scroll">
        <table className="column-math">
          <thead>
            <tr>
              <td />
              <th scope="col">CF</th>
              {PLACES.map((place) => <th key={place} scope="col">{place}</th>)}
              <th scope="col">부호 없음</th>
              <th scope="col">부호 있음</th>
            </tr>
          </thead>
          <tbody>
            <tr className="carries">
              <th scope="row">{isAdd ? "올림" : "빌림"}</th>
              {[...carries].reverse().map((carry, index) => (
                <td key={index} className={carry ? (index === 0 ? "out on" : "on") : index === 0 ? "out" : ""}>{carry}</td>
              ))}
              <td /><td /><td />
            </tr>
            {([["A", a], [`${isAdd ? "+" : "−"} B`, b], ["결과", result]] as const).map(([name, value]) => (
              <tr key={name} className={name === "결과" ? "total" : ""}>
                <th scope="row">{name}</th>
                <td />
                {PLACES.map((place) => <td key={place}>{Number(Boolean(value & place))}</td>)}
                <td>{value}</td>
                <td>{withMinus(signedByte(value))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="flag-list">
        {flags.map(({ name, value, reason }) => (
          <div key={name} className={value ? "on" : ""}>
            <dt>{name} <strong>{value}</strong></dt>
            <dd>{reason}</dd>
          </div>
        ))}
      </dl>
      <p className="tool-note">
        ZF와 CF는 시뮬레이터의 Z, CF와 같습니다. SF와 OF는 실제 x86에 있는 플래그이고, 이 시뮬레이터의 CPU에는 없습니다.
      </p>
    </>
  );
}
