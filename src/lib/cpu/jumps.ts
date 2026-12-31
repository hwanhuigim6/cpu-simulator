import type { Flags } from "./types";

type Condition = {
  /** 이동하는 조건. "…이면"으로 끝난다. */
  when: string;
  /** CMP 바로 뒤에 썼을 때의 뜻. 왼쪽은 CMP의 첫 번째 값이다. */
  means: string;
  test: (flags: Flags) => boolean;
};

const EQUAL: Condition = { when: "ZF가 1이면", means: "두 값이 같으면", test: (f) => f.zero };
const NOT_EQUAL: Condition = { when: "ZF가 0이면", means: "두 값이 다르면", test: (f) => !f.zero };
const BELOW: Condition = { when: "CF가 1이면", means: "부호 없이 보아 왼쪽이 작으면", test: (f) => f.carry };
const ABOVE_EQUAL: Condition = { when: "CF가 0이면", means: "부호 없이 보아 왼쪽이 크거나 같으면", test: (f) => !f.carry };
const ABOVE: Condition = {
  when: "CF와 ZF가 모두 0이면", means: "부호 없이 보아 왼쪽이 크면", test: (f) => !f.carry && !f.zero,
};
const BELOW_EQUAL: Condition = {
  when: "CF나 ZF가 1이면", means: "부호 없이 보아 왼쪽이 작거나 같으면", test: (f) => f.carry || f.zero,
};
// 부호 있는 뺄셈에서 OF가 1이면 SF가 거꾸로 나온다. 그래서 SF 하나가 아니라 SF와 OF를 견준다.
const LESS: Condition = { when: "SF와 OF가 다르면", means: "부호 있게 보아 왼쪽이 작으면", test: (f) => f.sign !== f.overflow };
const GREATER_EQUAL: Condition = {
  when: "SF와 OF가 같으면", means: "부호 있게 보아 왼쪽이 크거나 같으면", test: (f) => f.sign === f.overflow,
};
const GREATER: Condition = {
  when: "ZF가 0이고 SF와 OF가 같으면", means: "부호 있게 보아 왼쪽이 크면", test: (f) => !f.zero && f.sign === f.overflow,
};
const LESS_EQUAL: Condition = {
  when: "ZF가 1이거나 SF와 OF가 다르면", means: "부호 있게 보아 왼쪽이 작거나 같으면", test: (f) => f.zero || f.sign !== f.overflow,
};

/** 조건 점프는 모두 이 표에 있다. 이름만 다르고 조건이 같은 명령은 같은 조건을 가리킨다. */
export const JUMPS = {
  JE: EQUAL, JZ: EQUAL,
  JNE: NOT_EQUAL, JNZ: NOT_EQUAL,
  JB: BELOW, JC: BELOW, JNAE: BELOW,
  JAE: ABOVE_EQUAL, JNC: ABOVE_EQUAL, JNB: ABOVE_EQUAL,
  JA: ABOVE, JNBE: ABOVE,
  JBE: BELOW_EQUAL, JNA: BELOW_EQUAL,
  JL: LESS, JNGE: LESS,
  JGE: GREATER_EQUAL, JNL: GREATER_EQUAL,
  JG: GREATER, JNLE: GREATER,
  JLE: LESS_EQUAL, JNG: LESS_EQUAL,
  JS: { when: "SF가 1이면", means: "뺀 결과의 맨 앞 비트가 1이면", test: (f) => f.sign },
  JNS: { when: "SF가 0이면", means: "뺀 결과의 맨 앞 비트가 0이면", test: (f) => !f.sign },
  JO: { when: "OF가 1이면", means: "부호 있는 뺄셈의 결과가 −128~127을 벗어나면", test: (f) => f.overflow },
  JNO: { when: "OF가 0이면", means: "부호 있는 뺄셈의 결과가 −128~127 안이면", test: (f) => !f.overflow },
} satisfies Record<string, Condition>;

export type Jump = keyof typeof JUMPS;
export const JUMP_NAMES = Object.keys(JUMPS) as Jump[];

export function isJump(op: string): op is Jump {
  return Object.hasOwn(JUMPS, op);
}
