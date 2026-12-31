import { describe, expect, it } from "vitest";
import { loadSimulator, simulatorReducer } from "../../simulator";
import { JUMP_NAMES, JUMPS } from "../jumps";
import { parse } from "../parser";
import { packFlags, signedByte, unpackFlags } from "../state";
import { calculate } from "../alu";

function run(code: string) {
  const start = loadSimulator(code);
  if (!start.parsed.ok) throw Error(JSON.stringify(start.parsed.errors));
  const end = simulatorReducer(simulatorReducer(start, { type: "run" }), { type: "tick", count: 1000, animate: false });
  if (end.running) throw Error("실행이 끝나지 않음");
  return end;
}

const errorsOf = (code: string) => {
  const result = parse(code);
  return result.ok ? [] : result.errors.map(({ line, message }) => `${line}: ${message}`);
};

describe("부호 있는 비교", () => {
  it("모든 두 바이트에서 부호 있는 크기 비교와 일치한다", () => {
    for (let a = 0; a < 256; a += 1) {
      for (let b = 0; b < 256; b += 1) {
        const flags = calculate("CMP", a, b, false);
        const [x, y] = [signedByte(a), signedByte(b)];
        if (JUMPS.JL.test(flags) !== x < y || JUMPS.JGE.test(flags) !== x >= y ||
            JUMPS.JG.test(flags) !== x > y || JUMPS.JLE.test(flags) !== x <= y) throw Error(`${a}, ${b}`);
      }
    }
  });

  it("이름이 다른 명령도 모두 읽고, 반대 조건은 늘 반대로 움직인다", () => {
    expect(errorsOf(JUMP_NAMES.map((name) => `${name} end`).join("\n") + "\nend: HLT")).toEqual([]);
    for (let byte = 0; byte < 256; byte += 1) {
      const flags = unpackFlags(byte);
      for (const [yes, no] of [["JE", "JNE"], ["JB", "JAE"], ["JA", "JBE"], ["JL", "JGE"], ["JG", "JLE"], ["JS", "JNS"], ["JO", "JNO"]] as const) {
        expect(JUMPS[yes].test(flags)).toBe(!JUMPS[no].test(flags));
      }
    }
  });
});

describe("새 명령어", () => {
  it.each([
    ["MOV R0, 255\nSTC\nINC R0", { R0: 0 }, { carry: true, zero: true, overflow: false }],
    ["MOV R0, 127\nINC R0", { R0: 128 }, { carry: false, sign: true, overflow: true }],
    ["MOV R0, 128\nDEC R0", { R0: 127 }, { sign: false, overflow: true }],
    ["MOV R0, 5\nNEG R0", { R0: 251 }, { carry: true, sign: true, overflow: false }],
    ["MOV R0, 128\nNEG R0", { R0: 128 }, { carry: true, overflow: true }],
    ["NEG R0", { R0: 0 }, { carry: false, zero: true }],
    ["CMC", {}, { carry: true }],
    ["MOV R0, 3\nMOV [9], 7\nXCHG R0, [9]\nMOV R1, [9]", { R0: 7, R1: 3 }, {}],
    ["MOV R1, 9\nMOV [9], 4\nXCHG R1, [R1]\nMOV R0, [9]", { R0: 9, R1: 4 }, {}],
    ["MOV R1, 200\nLEA R0, [R1+50]", { R0: 250 }, {}],
    ["MOV R3, 3\na: INC R0\nLOOP a", { R0: 3, R3: 0 }, {}],
    ["a: INC R0\nLOOP a", { R0: 0, R3: 0 }, {}],
    ["MOV R3, 9\na: INC R0\nCMP R0, 4\nLOOPNE a", { R0: 4, R3: 5 }, { zero: true }],
    ["CMP R0, 0\nPUSHF\nADD R1, 1\nPOPF", { R1: 1 }, { zero: true, carry: false }],
  ])("%j", (code, registers, flags) => expect(run(code).cpu).toMatchObject({ registers, ...flags }));

  it.each([
    ["MOV R0, 1\nMOV R3, 3\nSHL R0, R3", { R0: 8, R3: 3 }, { carry: false }],
    ["MOV R0, 255\nMOV R3, 8\nSHR R0, R3", { R0: 0 }, { carry: true, zero: true }],
    ["MOV R0, 129\nMOV R3, 200\nSAR R0, R3", { R0: 255 }, { carry: true, sign: true }],
    // 32칸은 아래 다섯 비트가 0이라 아무것도 하지 않는다.
    ["STC\nMOV R0, 5\nMOV R3, 32\nSHL R0, R3", { R0: 5 }, { carry: true, zero: false }],
    ["MOV R0, 1\nMOV R1, 128\nMOV R3, 1\nSHLD R0, R1, R3", { R0: 3 }, { carry: false }],
  ])("R3에 든 횟수만큼 옮긴다: %j", (code, registers, flags) => expect(run(code).cpu).toMatchObject({ registers, ...flags }));

  it("이동 횟수로 쓸 수 없는 레지스터와 큰 횟수를 막는다", () => {
    expect(errorsOf("SHL R0, R1")[0]).toContain("R3뿐입니다");
    const end = simulatorReducer(simulatorReducer(loadSimulator("MOV R3, 9\nSHLD R0, R1, R3"), { type: "step" }), { type: "step" });
    expect(end.runtimeError?.message).toContain("0부터 7까지만");
    expect(end.stepCount).toBe(1);
  });

  it("플래그를 한 바이트로 묶었다가 그대로 되돌린다", () => {
    for (const byte of [0, 1, 8, 64, 128, 201]) expect(packFlags(unpackFlags(byte))).toBe(byte);
  });

  it("REP는 한 단계에 한 번씩 실행하고 R3이 0이면 건너뛴다", () => {
    const copied = run('a BYTE "abc"\nb BYTE 3 DUP(?)\nMOV R2, OFFSET b\nMOV R3, 3\nREP MOVSB\nHLT');
    expect(copied.cpu.memory.slice(0, 6)).toEqual([97, 98, 99, 97, 98, 99]);
    expect(copied.cpu.registers).toMatchObject({ R1: 3, R2: 6, R3: 0 });
    expect(copied.stepCount).toBe(6);
    expect(run("REP STOSB\nHLT").stepCount).toBe(2);
  });

  it("REPE는 달라질 때, REPNE는 같아질 때 멈춘다", () => {
    expect(run('a BYTE "abcd", "abxd"\nMOV R2, 4\nMOV R3, 4\nREPE CMPSB').cpu).toMatchObject({ registers: { R1: 3, R2: 7, R3: 1 }, zero: false });
    expect(run("a BYTE 5, 6, 7\nMOV R0, 7\nMOV R3, 3\nREPNE SCASB").cpu).toMatchObject({ registers: { R2: 3, R3: 0 }, zero: true });
  });
});

describe("숫자와 이름", () => {
  it.each([
    ["0C8h", 200], ["11001000b", 200], ["-1", 255], ["-128", 128], ["'A'", 65], ['"z"', 122], ["';'", 59], ["2+3*4", 14],
    ["(2+3)*4", 20], ["N-1", 9], ["OFFSET nums+1", 3], ["LENGTHOF nums", 3], ["SIZEOF nums*2", 6], ["LEN", 3], ["TYPE nums", 1],
  ])("MOV R0, %s → %i", (text, value) => {
    expect(run(`N EQU 10\nfirst BYTE 1, 2\nnums BYTE 7, 8, 9\nLEN = $ - nums\nMOV R0, ${text}`).cpu.registers.R0).toBe(value);
  });

  it.each([
    ["nums", 7], ["nums+1", 8], ["[nums+2]", 9], ["nums[R1]", 8], ["[nums+R1]", 8], ["[R1+nums+1]", 9], ["nums[R1+1]", 9], ["BYTE PTR [R1]", 2],
  ])("MOV R0, %s는 메모리에서 %i을 읽는다", (text, value) => {
    expect(run(`first BYTE 1, 2\nnums BYTE 7, 8, 9\nMOV R1, 1\nMOV R0, ${text}`).cpu.registers.R0).toBe(value);
  });

  it("데이터를 순서대로 놓고, 이름은 쓰는 곳보다 뒤에 있어도 된다", () => {
    const { cpu } = run('MOV R0, last\nHLT\na DB 1, ?, 0FFh\n  BYTE "Hi", 2 DUP(5, 6)\nlast SBYTE -2');
    expect(cpu.memory.slice(0, 10)).toEqual([1, 0, 255, 72, 105, 5, 6, 5, 6, 254]);
    expect(cpu.registers.R0).toBe(254);
  });

  it("처음으로를 눌러도 데이터가 다시 들어간다", () => {
    const end = run("a BYTE 3\nMOV a, 9");
    expect(end.cpu.memory[0]).toBe(9);
    expect(simulatorReducer(end, { type: "reset" }).cpu.memory[0]).toBe(3);
  });
});

describe("PROC와 END", () => {
  const PROGRAM = ".code\ntwice PROC\nADD R0, R0\nRET\ntwice ENDP\n\nmain PROC\nMOV R0, 4\nCALL twice\nHLT\nmain ENDP\nEND main";

  it("END에 쓴 이름부터 실행한다", () => {
    const parsed = parse(PROGRAM);
    expect(parsed).toMatchObject({ ok: true, entry: 2 });
    expect(run(PROGRAM).cpu).toMatchObject({ registers: { R0: 8 }, sp: 256 });
  });

  it("end는 이름표로도 쓸 수 있다", () => {
    expect(run("JMP end\nMOV R0, 1\nend: HLT").cpu.registers.R0).toBe(0);
  });

  it.each([
    ["f PROC\nRET", "1: 프로시저를 끝내는 f ENDP"],
    ["RET\nf ENDP", "2: 짝이 맞는 PROC"],
    ["f PROC USES R1\nRET\nf ENDP", "1: PROC 뒤에는"],
    ["f PROC\ng PROC\nRET\ng ENDP", "2: 1행의 f PROC"],
    ["HLT\nEND\nMOV R0, 1", "3: END 뒤에는"],
    ["HLT\nEND main", "2: 이름표를 찾을 수 없습니다: main"],
  ])("%j", (code, message) => expect(errorsOf(code)[0]).toContain(message));
});

describe("틀린 데이터와 식", () => {
  it.each([
    ["a BYTE", "값이 빠졌습니다"],
    ["a BYTE 1,,2", "값이 빠졌습니다"],
    ["a BYTE 300", "−128부터 255까지"],
    ['a BYTE "한글"', "영문자, 숫자, 기호만"],
    ["a BYTE 300 DUP(1)", "DUP의 횟수"],
    ["a BYTE 200 DUP(1, 2)", "메모리는 256칸"],
    ["a BYTE 200 DUP(1)\nb BYTE 100 DUP(1)", "메모리는 256칸"],
    ["a WORD 5", "BYTE만"],
    ["loop BYTE 1", "loop"],
    ["a BYTE 1\na = 5", "1행"],
    ["a = b", "알 수 없는 이름입니다: b"],
    ["MOV R0, OFFSET 5", "OFFSET 뒤에는"],
    ["MOV R0, 'ab'", "한 글자"],
    ["MOV R0, (1+2", "괄호를 닫지"],
    ["MOV R0, 1 2", "2 앞을"],
    ["MOV R0, 1+", "값이 빠졌습니다"],
    ["MOV R0, 0xC8", "0C8h"],
    ["MOV R0, C8h", "0C8h"],
    ["SHL R0, 8", "이동 횟수의 범위는 0부터 7까지"],
    ["MOV R0, $", "$는"],
    [".if R0", ".data와 .code만"],
    ["JMP R9", "R9"],
  ])("%j", (code, message) => {
    const errors = errorsOf(`${code}\nHLT`);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join("\n")).toContain(message);
  });
});
