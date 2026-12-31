import type { Jump } from "./jumps";

export const REGISTER_NAMES = ["R0", "R1", "R2", "R3"] as const;
export type RegisterName = (typeof REGISTER_NAMES)[number];

/*
 * 명령어를 피연산자의 모양에 따라 나눈 표다. 같은 묶음은 파서가 똑같이 읽는다.
 * 파서와 편집기가 이 표를 함께 쓰므로, 새 명령어는 여기에 이름을 넣는 것부터 시작한다.
 */
/** D, S */
export const BINARY_OPS = ["MOV", "ADD", "ADC", "SUB", "SBB", "CMP", "AND", "OR", "XOR", "TEST"] as const;
/** D */
export const UNARY_OPS = ["INC", "DEC", "NEG", "NOT"] as const;
/** D, 횟수. SAL은 SHL의 다른 이름이다. */
export const SHIFTS = ["SHL", "SAL", "SHR", "SAR", "ROL", "ROR", "RCL", "RCR"] as const;
/** D, R, 횟수 */
export const DOUBLE_SHIFTS = ["SHLD", "SHRD"] as const;
/** 곱하거나 나눌 값 하나. 나머지 피연산자와 결과는 R1:R0이다. */
export const PAIR_OPS = ["MUL", "IMUL", "DIV", "IDIV"] as const;
/** 이름표. R3을 횟수로 쓴다. */
export const LOOPS = ["LOOP", "LOOPE", "LOOPZ", "LOOPNE", "LOOPNZ"] as const;
/** 피연산자가 없다. R1에서 읽고 R2에 쓴다. */
export const STRING_OPS = ["MOVSB", "LODSB", "STOSB", "CMPSB", "SCASB"] as const;
/** 문자열 명령 앞에 붙여 R3번 되풀이한다. */
export const REPEATS = ["REP", "REPE", "REPZ", "REPNE", "REPNZ"] as const;
/** 피연산자가 없다. */
export const NO_ARGS = ["CLC", "STC", "CMC", "CBW", "PUSHF", "POPF", "NOP", "HLT"] as const;

export type BinaryOp = (typeof BINARY_OPS)[number];
export type UnaryOp = (typeof UNARY_OPS)[number];
export type Shift = (typeof SHIFTS)[number] | (typeof DOUBLE_SHIFTS)[number];
export type PairOp = (typeof PAIR_OPS)[number];
export type Loop = (typeof LOOPS)[number];
export type StringOp = (typeof STRING_OPS)[number];
export type Repeat = (typeof REPEATS)[number];

/** BYTE로 만든 데이터의 이름과 위치 */
export type DataName = { name: string; address: number; length: number };

export type RegisterOperand = { kind: "register"; name: RegisterName };
export type NumberOperand = { kind: "number"; value: number };
/** name은 데이터 이름으로 썼을 때 그 글자다. 예: nums+1 */
export type DirectOperand = { kind: "direct"; address: number; name?: string };
export type IndirectOperand = {
  kind: "indirect";
  name: RegisterName;
  index?: RegisterName;
  /** 레지스터에 더할 수. 데이터 이름을 썼으면 그 주소도 들어 있다. */
  offset?: number;
  data?: DataName;
};
export type StackOperand = { kind: "stack"; offset: number };
export type MemoryOperand = DirectOperand | IndirectOperand | StackOperand;
export type Place = RegisterOperand | MemoryOperand;
export type Operand = Place | NumberOperand;

/** 몇 칸 옮길지. 레지스터는 R3만 쓸 수 있다(x86의 CL). */
type ShiftCount = NumberOperand | { kind: "register"; name: "R3" };
export type ShiftInstruction =
  | { op: (typeof SHIFTS)[number]; target: Place; count: ShiftCount }
  | { op: (typeof DOUBLE_SHIFTS)[number]; target: Place; source: RegisterOperand; count: ShiftCount };

/** 모양이 같은 명령어들을 하나씩 나눈다. 묶어 두면 op를 확인해도 타입스크립트가 어느 명령인지 좁히지 못한다. */
type Each<Op extends string, Shape = object> = { [Name in Op]: { op: Name } & Shape }[Op];

/** line은 1부터 세는 원본 행 번호, destination은 0부터 세는 PC다. */
export type Instruction = { line: number } & (
  | Each<BinaryOp, { target: Place; source: Operand }>
  | { op: "XCHG"; target: Place; source: Place }
  | { op: "LEA"; target: RegisterOperand; source: MemoryOperand }
  | Each<UnaryOp, { target: Place }>
  | Each<Jump | "JMP" | "CALL" | Loop, { label: string; destination: number }>
  | Each<PairOp, { source: Place }>
  | ShiftInstruction
  | { op: "PUSH"; source: Operand }
  | { op: "POP"; target: Place }
  | { op: "RET"; bytes?: number }
  | Each<StringOp, { repeat?: Repeat }>
  | Each<(typeof NO_ARGS)[number]>
);

export type Program = readonly Instruction[];

/** CALL 한 번의 기록. 복귀 주소 자체는 스택의 slot번 칸에 있다. */
export type CallFrame = { slot: number; from: number; to: number };

export type Flags = {
  readonly carry: boolean;
  readonly zero: boolean;
  readonly sign: boolean;
  readonly overflow: boolean;
};

export type CpuState = Flags & {
  readonly registers: Readonly<Record<RegisterName, number>>;
  readonly memory: readonly number[];
  readonly pc: number;
  /** 256이면 스택이 비어 있다. */
  readonly sp: number;
  readonly halted: boolean;
  /**
   * 아직 돌아오지 않은 CALL. 맨 뒤가 가장 최근이다.
   * 실제 CPU는 스택의 값이 복귀 주소인지 PUSH한 값인지 구분하지 못한다. 화면에서 알려 주려고 따로 적어 둔다.
   */
  readonly calls: readonly CallFrame[];
};

export type CpuError = { line: number | null; message: string };
export type ParseResult =
  | {
      ok: true;
      program: Program;
      /** 실행하기 전에 0번 칸부터 넣어 둘 데이터 */
      bytes: readonly number[];
      data: readonly DataName[];
      /** 처음 실행할 명령의 PC. END 뒤에 이름을 쓰면 그 위치다. */
      entry: number;
    }
  | { ok: false; errors: CpuError[] };
export type StepResult = { ok: true; state: CpuState } | { ok: false; error: CpuError };
