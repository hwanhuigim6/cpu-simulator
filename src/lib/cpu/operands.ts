import type { CpuState, Operand, Place } from "./types";

/** 간접 주소는 명령 직전의 레지스터로 결정한다. MOV R2, [R2]도 마찬가지다. */
export function addressOf(place: Exclude<Place, { kind: "register" }>, state: CpuState) {
  if (place.kind === "stack") return state.sp + place.offset;
  if (place.kind === "direct") return place.address;
  return state.registers[place.name] + (place.index ? state.registers[place.index] : 0);
}

export function read(operand: Operand, state: CpuState, addressState = state): number {
  switch (operand.kind) {
    case "number": return operand.value;
    case "register": return state.registers[operand.name];
    default: return state.memory[addressOf(operand, addressState)];
  }
}

export function write(state: CpuState, place: Place, value: number): CpuState {
  if (place.kind === "register") {
    if (state.registers[place.name] === value) return state;
    return { ...state, registers: { ...state.registers, [place.name]: value } };
  }
  const address = addressOf(place, state);
  if (state.memory[address] === value) return state;
  // 이전 상태도 같은 배열을 보고 있으므로 복사한 뒤에 고친다.
  const memory = state.memory.slice();
  memory[address] = value;
  return { ...state, memory };
}
