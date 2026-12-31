export const REGISTER_NAMES = ["R0", "R1", "R2", "R3"] as const;
export type RegisterName = (typeof REGISTER_NAMES)[number];

// 분류를 한곳에 두면 파서와 편집기가 같은 문법을 쓸 수 있다.
export const BRANCHES = ["JMP", "JZ", "JNZ", "JC", "JNC", "JA", "JAE", "JB", "JBE", "CALL"] as const;
export const BINARY_OPS = ["MOV", "ADD", "ADC", "SUB", "SBB", "CMP", "AND", "OR", "XOR", "TEST"] as const;
export const SHIFTS = ["SHL", "SHR", "SAR", "ROL", "ROR", "RCL", "RCR"] as const;
export const PAIR_OPS = ["MUL", "IMUL", "DIV", "IDIV"] as const;
export const NO_ARGS = ["CLC", "STC", "HLT", "CBW"] as const;
export const OP_NAMES = [
  ...BINARY_OPS, ...BRANCHES, ...SHIFTS, ...PAIR_OPS, ...NO_ARGS, "NOT", "PUSH", "POP", "RET", "SHLD", "SHRD",
] as const;

export type OpName = (typeof OP_NAMES)[number];
export type Branch = (typeof BRANCHES)[number];
export type Shift = (typeof SHIFTS)[number] | "SHLD" | "SHRD";
export type PairOp = (typeof PAIR_OPS)[number];
export type BinaryOp = (typeof BINARY_OPS)[number];

export type RegisterOperand = { kind: "register"; name: RegisterName };
export type NumberOperand = { kind: "number"; value: number };
export type DirectOperand = { kind: "direct"; address: number };
export type IndirectOperand = { kind: "indirect"; name: RegisterName; index?: RegisterName };
export type StackOperand = { kind: "stack"; offset: number };
export type Place = RegisterOperand | DirectOperand | IndirectOperand | StackOperand;
export type Operand = Place | NumberOperand;

export type ShiftInstruction =
  | { op: (typeof SHIFTS)[number]; target: Place; count: number }
  | { op: "SHLD" | "SHRD"; target: Place; source: RegisterOperand; count: number };

/** line은 1부터 세는 원본 행 번호, destination은 0부터 세는 PC다. */
export type Instruction = { line: number } & (
  | { op: BinaryOp; target: Place; source: Operand }
  | { op: Exclude<Branch, "CALL">; label: string; destination: number }
  | { op: "CALL"; label: string; destination: number }
  | { op: PairOp; source: Place }
  | ShiftInstruction
  | { op: "NOT"; target: Place }
  | { op: "PUSH"; source: RegisterOperand | NumberOperand }
  | { op: "POP"; target: RegisterOperand }
  | { op: "RET"; bytes?: number }
  | { op: (typeof NO_ARGS)[number] }
);

export type Program = readonly Instruction[];

/** CALL 한 번의 기록. 복귀 주소 자체는 스택의 slot번 칸에 있다. */
export type CallFrame = { slot: number; from: number; to: number };

export type CpuState = {
  readonly registers: Readonly<Record<RegisterName, number>>;
  readonly memory: readonly number[];
  readonly pc: number;
  /** 256이면 스택이 비어 있다. */
  readonly sp: number;
  readonly zero: boolean;
  readonly carry: boolean;
  readonly halted: boolean;
  /**
   * 아직 돌아오지 않은 CALL. 맨 뒤가 가장 최근이다.
   * 실제 CPU는 스택의 값이 복귀 주소인지 PUSH한 값인지 구분하지 못한다. 화면에서 알려 주려고 따로 적어 둔다.
   */
  readonly calls: readonly CallFrame[];
};

export type CpuError = { line: number | null; message: string };
export type ParseResult = { ok: true; program: Program } | { ok: false; errors: CpuError[] };
export type StepResult = { ok: true; state: CpuState } | { ok: false; error: CpuError };
