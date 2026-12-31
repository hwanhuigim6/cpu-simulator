/**
 * 숫자를 소리 내어 읽었을 때 받침으로 끝나는지에 따라 조사를 고른다.
 * 0(영, 십, 백), 1(일), 3(삼), 6(육), 7(칠), 8(팔)이 받침으로 끝난다.
 * 레지스터 이름도 숫자로 끝나므로 같은 방법으로 읽는다.
 */
export function pick(value: number | string, withFinal: string, withoutFinal: string): string {
  return value + (/[013678]$/.test(String(value)) ? withFinal : withoutFinal);
}

export const subject = (value: number | string) => pick(value, "이", "가");
export const object = (value: number | string) => pick(value, "을", "를");
export const topic = (value: number | string) => pick(value, "은", "는");
export const and = (value: number | string) => pick(value, "과", "와");
/** 1, 7, 8은 'ㄹ' 받침이라 '으로'가 아니라 '로'가 붙는다. */
export const toward = (value: number | string) => value + (/[036]$/.test(String(value)) ? "으로" : "로");

/** 빼기 기호와 음수 부호가 같은 모양으로 보이게 한다. */
export const withMinus = (value: number) => (value < 0 ? `−${-value}` : String(value));
