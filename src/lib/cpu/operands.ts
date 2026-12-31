import type { CpuState, MemoryOperand, Operand, Place, ShiftInstruction } from "./types";

/** 간접 주소는 명령 직전의 레지스터로 결정한다. MOV R2, [R2]도 마찬가지다. */
export function addressOf(place: MemoryOperand, state: CpuState): number {
  if (place.kind === "stack") return state.sp + place.offset;
  if (place.kind === "direct") return place.address;
  return state.registers[place.name] + (place.index ? state.registers[place.index] : 0) + (place.offset ?? 0);
}

export function read(operand: Operand, state: CpuState, addressState = state): number {
  switch (operand.kind) {
    case "number": return operand.value;
    case "register": return state.registers[operand.name];
    default: return state.memory[addressOf(operand, addressState)];
  }
}

/** x86처럼 아래 다섯 비트만 본다. 그래서 32칸은 0칸과 같다. */
export function shiftCount({ count }: ShiftInstruction, state: CpuState): number {
  return read(count, state) & 31;
}

export function write(state: CpuState, place: Place, value: number, addressState = state): CpuState {
  if (place.kind === "register") {
    if (state.registers[place.name] === value) return state;
    return { ...state, registers: { ...state.registers, [place.name]: value } };
  }
  const address = addressOf(place, addressState);
  if (state.memory[address] === value) return state;
  // 이전 상태도 같은 배열을 보고 있으므로 복사한 뒤에 고친다.
  const memory = state.memory.slice();
  memory[address] = value;
  return { ...state, memory };
}
