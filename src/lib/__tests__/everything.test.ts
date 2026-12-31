import { describe, expect, it } from "vitest";
import { STRING_OPS } from "../cpu/types";
import { JUMP_NAMES } from "../cpu/jumps";
import { explainStep, noteStep } from "../explain";
import { explainFlags, FLAGS } from "../flags";
import { getFlight } from "../flight";
import { getChanges, getLastStep, loadSimulator, simulatorReducer } from "../simulator";

/** 시드가 같으면 늘 같은 순서가 나와서, 실패했을 때 다시 확인할 수 있다. */
function randomFrom(seed: number) {
  let state = seed;
  const next = (limit: number) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) % limit;
  };
  return { next, pick: <T>(list: readonly T[]) => list[next(list.length)] };
}

function randomProgram(seed: number) {
  const { next, pick } = randomFrom(seed);
  const register = () => pick(["R0", "R1", "R2", "R3"]);
  const memory = () => pick([`[${next(256)}]`, `[${register()}]`, `[${register()}+${next(9)}]`, "nums", "nums+1", `nums[${register()}]`, `[nums+${register()}-1]`]);
  const place = () => pick([register(), register(), memory()]);
  const value = () => pick([String(next(256)), `-${next(129)}`, `0${next(16).toString(16)}h`, "'a'", "SIZE*2", "OFFSET nums", register(), memory()]);
  const lines = Array.from({ length: 24 }, () => {
    const label = pick(["a", "b", "c"]);
    // 한쪽이 메모리면 다른 쪽은 레지스터나 숫자여야 한다.
    const target = place();
    const source = /^(\[|nums)/.test(target) ? pick([register(), String(next(256))]) : value();
    return pick([
      `${pick(["MOV", "ADD", "SUB", "CMP", "ADC", "SBB", "AND", "OR", "XOR", "TEST"])} ${target}, ${source}`,
      `${pick(["INC", "DEC", "NEG", "NOT"])} ${place()}`,
      `${pick(["SHL", "SAL", "SHR", "SAR", "ROL", "ROR", "RCL", "RCR"])} ${place()}, ${pick(["1", "3", "R3"])}`,
      `${pick(["MUL", "IMUL", "DIV", "IDIV"])} ${register()}`,
      `XCHG ${register()}, ${place()}`, `LEA ${register()}, ${memory()}`,
      `${pick(JUMP_NAMES)} ${label}`, `${pick(["LOOP", "LOOPE", "LOOPNZ"])} ${label}`,
      `PUSH ${value()}`, `POP ${register()}`, pick(["PUSHF", "POPF", "CLC", "STC", "CMC", "NOP"]),
      pick(STRING_OPS), `REP ${pick(["MOVSB", "STOSB"])}`, `${pick(["REPE", "REPNE"])} ${pick(["CMPSB", "SCASB"])}`,
    ]);
  });
  return `SIZE = 5\nnums BYTE 3, 200, 'x', 0\na:\n${lines.slice(0, 8).join("\n")}\nb:\n${lines.slice(8, 16).join("\n")}\nc:\n${lines.slice(16).join("\n")}\nHLT`;
}

describe("아무렇게나 만든 프로그램", () => {
  it("모든 단계의 값, 설명, 플래그 이유가 서로 맞는다", () => {
    let steps = 0;
    const used = new Set<string>();
    for (let seed = 1; seed <= 400; seed += 1) {
      const code = randomProgram(seed);
      let simulator = loadSimulator(code);
      if (!simulator.parsed.ok) throw new Error(`${code}\n${JSON.stringify(simulator.parsed.errors)}`);
      const { program } = simulator.parsed;
      for (let i = 0; i < 120 && !simulator.cpu.halted && !simulator.runtimeError; i += 1) {
        simulator = simulatorReducer(simulator, { type: "step" });
        if (simulator.runtimeError) break;
        const last = getLastStep(simulator);
        if (!last) throw new Error("실행한 명령이 없습니다.");
        const { instruction, before } = last;
        const { cpu } = simulator;
        const changes = getChanges(simulator);
        const report = explainFlags(instruction, before);
        const flight = getFlight(instruction, before, cpu);
        const texts = [
          explainStep(instruction, before, cpu, program), noteStep(instruction, before, cpu, changes, program), JSON.stringify(report),
        ].join("\n");
        if (/undefined|NaN|\[object|null/.test(texts) || texts.startsWith("\n")) throw new Error(`${code}\n${texts}`);
        const bytes = [...Object.values(cpu.registers), ...cpu.memory, ...(flight ? [flight.value] : [])];
        if (bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)) throw new Error(code);
        if ("reasons" in report) {
          for (const { name, key } of FLAGS) {
            const said = /([01])(?:입니다|으로 만듭니다)\.$/.exec(report.reasons[name])?.[1];
            if ((said === undefined ? before[key] : said === "1") !== cpu[key]) throw new Error(`${code}\n${name}: ${report.reasons[name]}`);
          }
        }
        used.add(instruction.op);
        steps += 1;
      }
    }
    expect(steps).toBeGreaterThan(5000);
    expect(used.size).toBeGreaterThan(60);
  });
});
