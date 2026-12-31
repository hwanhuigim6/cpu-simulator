import { describe, expect, it } from "vitest";
import { changesBetween, loadSimulator, simulatorReducer } from "../../simulator";
import { explainStep } from "../../explain";
import { calculate, calculatePair, shiftBits } from "../alu";
import { JUMPS } from "../jumps";
import { parse } from "../parser";
import { createInitialState, signedByte } from "../state";
import { OP_NAMES } from "../syntax";

function run(code: string) {
  const start = loadSimulator(code);
  if (!start.parsed.ok) throw Error(JSON.stringify(start.parsed.errors));
  const end = simulatorReducer(simulatorReducer(start, { type: "run" }), { type: "tick", count: 1000, animate: false });
  if (end.running) throw Error("실행이 끝나지 않음");
  return end;
}

describe("플래그와 분기", () => {
  it("부호 없는 비교와 캐리 연산을 모든 바이트 조합에서 확인한다", () => {
    for (let a = 0; a < 256; a++) {
      for (let b = 0; b < 256; b++) {
        const flags = calculate("CMP", a, b, false);
        if (JUMPS.JBE.test(flags) !== (a <= b) || JUMPS.JA.test(flags) !== (a > b) ||
            JUMPS.JAE.test(flags) !== (a >= b) || JUMPS.JB.test(flags) !== (a < b)) {
          throw Error(`CMP ${a}, ${b}`);
        }
        for (const carry of [false, true]) {
          const sum = calculate("ADC", a, b, carry);
          const diff = calculate("SBB", a, b, carry);
          if (sum.value + 256 * Number(sum.carry) !== a + b + Number(carry) ||
              diff.value - 256 * Number(diff.carry) !== a - b - Number(carry) ||
              sum.zero !== (sum.value === 0) || diff.zero !== (diff.value === 0)) throw Error(`${a},${b},${carry}`);
        }
      }
    }
  });

  it.each([
    ["ADD R0, 255\nADD R0, 1\nMOV R2, 4\nADC R2, 5", 0, 10, false, false],
    ["SUB R0, 1\nSBB R2, 0", 255, 255, true, false],
    ["STC\nNOT R0\nPUSH 3\nPOP R2", 255, 3, true, false],
    ["MOV R0, 8\nSTC\nTEST R0, 1", 8, 0, false, true],
    ["MOV R0, 7\nAND R0, 5\nOR R0, 2\nXOR R0, 7", 0, 0, false, true],
    ["CLC\nJNC skip\nMOV R0, 1\nskip: CMP R2, 1\nJC end\nMOV R2, 1\nend: HLT", 0, 0, true, false],
    ["CMP R0, 0\nJZ end\nMOV R0, 1\nend: HLT", 0, 0, false, true],
  ] as const)("%s", (code, R0, R2, carry, zero) => {
    expect(run(code).cpu).toMatchObject({ registers: { R0, R2 }, carry, zero });
  });
});

describe("이동과 회전", () => {
  it.each([
    ["SHL R0, 1", 2, true, false], ["SHR R0, 2", 32, false, false], ["SAR R0, 2", 224, false, false],
    ["ROL R0, 2", 6, false, true], ["ROR R0, 2", 96, false, true], ["RCL R0, 2", 7, false, true],
    ["RCR R0, 2", 224, false, true], ["SHLD R0, R2, 4", 26, false, false],
    ["SHRD R0, R2, 4", 88, false, false], ["SHR R0, 0", 129, true, true],
  ] as const)("%s", (code, R0, carry, zero) => {
    const sim = run("CMP R1, 0\nSTC\nMOV R0, 129\nMOV R2, 165\n" + code);
    expect(sim.cpu).toMatchObject({ registers: { R0, R2: 165 }, carry, zero });
  });

  it("CF를 포함해 9비트 회전을 반대로 되돌린다", () => {
    for (const carry of [false, true]) {
      for (let n = 0; n < 256; n++) {
        for (let k = 0; k < 8; k++) {
          const left = shiftBits("RCL", n, k, { carry, zero: true, sign: false, overflow: false });
          const right = shiftBits("RCR", left.value, k, left);
          if (right.value !== n || right.carry !== carry || !right.zero) throw Error(`${n},${k}`);
        }
      }
    }
  });

  it("메모리도 이동할 수 있고 간접 주소는 유지된다", () => {
    const state = run("MOV R1, 6\nMOV [6], 128\nSHL [R1], 1").cpu;
    expect([state.memory[6], state.registers.R1, state.zero, state.carry]).toEqual([0, 6, true, true]);
  });
});

describe("R1:R0 연산과 스택", () => {
  it.each([
    ["MUL", 200, 2, 1, 144, true], ["IMUL", 255, 2, 255, 254, false], ["IMUL", 127, 2, 0, 254, true],
    ["IMUL", 128, 255, 0, 128, true], ["IMUL", 128, 1, 255, 128, false],
  ] as const)("%s %i × %i", (op, a, b, R1, R0, carry) => {
    const end = run(`MOV R0, ${a}\nMOV [7], ${b}\n${op} [7]`);
    expect(end.cpu).toMatchObject({ registers: { R0, R1 }, carry });
  });

  it("부호 있는 곱셈과 나눗셈이 역연산이고 몫은 0 쪽으로 버린다", () => {
    const state = createInitialState();
    for (let a = 0; a < 256; a++) {
      for (let b = 1; b < 256; b++) {
        const product = calculatePair("IMUL", { ...state, registers: { ...state.registers, R0: a } }, b);
        if (!product.ok) throw Error("곱셈 실패");
        const { low, high } = product;
        const quotient = calculatePair("IDIV", { ...state, registers: { ...state.registers, R0: low, R1: high } }, b);
        if (!quotient.ok || quotient.low !== a || quotient.high !== 0 ||
          product.carry !== (signedByte(low) !== signedByte(a) * signedByte(b))) throw Error(`${a}, ${b}`);
      }
    }
    expect(run("MOV R1, 255\nMOV R0, 249\nMOV R2, 3\nIDIV R2").cpu.registers).toMatchObject({ R0: 254, R1: 255 });
  });

  it("두 레지스터의 변화와 기록 복귀가 일치한다", () => {
    const end = run("MOV R0, 200\nMOV R2, 3\nMUL R2\nDIV R2\nHLT");
    expect(end.cpu.registers).toMatchObject({ R0: 200, R1: 0 });
    expect(changesBetween(end.history[2], end.history[3])).toEqual([
      { kind: "register", name: "R0", before: 200, after: 88 },
      { kind: "register", name: "R1", before: 0, after: 2 },
    ]);
    const prior = simulatorReducer(end, { type: "restore", stepCount: 3 });
    expect(prior.cpu).toEqual(end.history[3]);
    expect(prior.history).toEqual(end.history.slice(0, 3));
    expect(simulatorReducer(prior, { type: "restore", stepCount: 4 })).toBe(prior);
  });

  it.each([
    ["DIV R2", 0], ["MOV R1, 1\nMOV R2, 1\nDIV R2", 2],
    ["MOV R0, 128\nMOV R2, 1\nIDIV R2", 2], ["RET", 0], ["PUSH 255\nRET", 1],
    ["JMP callsite\n" + "HLT\n".repeat(254) + "callsite: CALL callsite", 1],
  ] as const)("%# 오류에서 상태와 기록을 그대로 둔다", (code, steps) => {
    const sim = run(code);
    expect(sim.runtimeError).not.toBeNull();
    expect(sim.stepCount).toBe(steps);
    expect(sim.history).toHaveLength(steps);
    let before = loadSimulator(code);
    for (let i = 0; i < steps; i++) before = simulatorReducer(before, { type: "step" });
    expect(sim.cpu).toEqual(before.cpu);
  });

  it("중첩 호출은 주석과 이름표를 제외한 PC로 복귀한다", () => {
    const sim = run("CALL first\n; 복귀\nHLT\nfirst: PUSH 5\nCALL second\nPOP R2\nRET\nsecond: ADD R0, 1\nRET");
    expect(sim.cpu).toMatchObject({ sp: 256, pc: 2, registers: { R0: 1, R2: 5 } });
    expect(sim.cpu.memory.slice(-3)).toEqual([4, 5, 1]);
  });
});

describe("스택 인수, 주소 계산, 부호 확장", () => {
  it("복귀 주소 바로 뒤의 인수 2개를 읽고 RET 2로 정리한다", () => {
    const sim = run("PUSH 6\nPUSH 5\nCALL two\nHLT\ntwo: MOV R0, [sp + 1]\nADD R0, [SP+2]\nRET 2");
    expect(sim.cpu).toMatchObject({ registers: { R0: 11 }, sp: 256, halted: true });
    expect(sim.cpu.memory.slice(-3)).toEqual([3, 5, 6]);
  });

  it("주소 합은 레지스터를 바꾸기 전에 계산한다", () => {
    const sim = run("MOV R1, 155\nMOV R2, 2\nMOV [R1+R2], 128\nMOV R1, [R1 + R2]");
    expect(sim.cpu.registers.R1).toBe(128);
    expect(sim.cpu.memory[157]).toBe(128);
  });

  it.each(["PUSH 1\nRET 1", "MOV R1, [SP]", "MOV [SP+1], 9", "MOV R1, 128\nADD [R1+R1], 5"])(
    "잘못된 스택 정리와 범위 밖 접근을 막는다 %s", (code) => {
      const sim = run(code);
      expect(sim.runtimeError).not.toBeNull();
      expect(sim.cpu.memory.length).toBe(256);
      expect(sim.cpu.sp).toEqual(code.startsWith("PUSH") ? 255 : 256);
    }
  );

  it.each([0, 1, 127, 128, 155, 208, 255])("CBW는 %i의 부호와 플래그를 보존한다", (byte) => {
    expect(run(`MOV R1, 8\nMOV R0, ${byte}\nSTC\nCBW`).cpu).toMatchObject({
      registers: { R0: byte, R1: byte < 128 ? 0 : 255 }, carry: true,
    });
  });
});

describe("문법과 한 단계 설명", () => {
  it.each(["SHL R0, 8", "RCL R1, -1", "SHRD R0, 5, 2", "SAR R0, R1", "SHLD R0, R1",
    "SHR 1, 3", "MOV R0, 0x10", "CALL", "JBE missing", "MUL 5", "NOT 3", "RET R0", "INC 5", "XCHG R0, 1",
    "LEA R0, R1", "REP CMPSB", "REPE MOVSB", "REP", "LOOP", "POP 3", "CLC 1",
    "SHL R0,", "CMP [2], [3]", "JZ R0"])("%s은 거부한다", (code) => {
    expect(parse(code).ok).toBe(false);
  });

  it("모든 명령을 실행하고 한국어 설명을 만든다", () => {
    for (const op of OP_NAMES) {
      const inputs = ["", " R0", " R0, 1", " R0, R2", " R0, [R2]", " R0, R2, 1", " done", " MOVSB", " SCASB"];
      const command = inputs.map((args) => `${op}${args}\ndone: HLT`).find((code) => parse(code).ok);
      if (!command) throw Error(op);
      const code = `MOV R0, 1\nPUSH 3\n${command}`;
      const sim = run(code);
      if (!sim.parsed.ok || sim.runtimeError) throw Error(op);
      const text = explainStep(sim.parsed.program[2], sim.history[2], sim.history[3] ?? sim.cpu, sim.parsed.program);
      expect(text, op).toMatch(/[가-힣]/);
      expect(text, op).not.toMatch(/undefined|NaN/);
    }
  });
});
