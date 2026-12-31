import { describe, expect, it } from "vitest";
import { parse } from "../parser";
import type { CpuError, Program } from "../types";

function programOf(code: string): Program {
  const result = parse(code);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.program;
}

function errorsOf(code: string): CpuError[] {
  const result = parse(code);
  return result.ok ? [] : result.errors;
}

describe("parse: 올바른 코드", () => {
  it("명령어와 피연산자를 구분한다", () => {
    expect(programOf("MOV R0, 5\nADD R0, R1\nHLT")).toEqual([
      {
        op: "MOV",
        target: { kind: "register", name: "R0" },
        source: { kind: "number", value: 5 },
        line: 1,
      },
      {
        op: "ADD",
        target: { kind: "register", name: "R0" },
        source: { kind: "register", name: "R1" },
        line: 2,
      },
      { op: "HLT", line: 3 },
    ]);
  });

  it("빈 줄과 주석은 건너뛰되 원본 행 번호는 지킨다", () => {
    const program = programOf("; 설명\n\nMOV R0, 1 ; 첫 명령\n   \nHLT");
    expect(program.map((instruction) => instruction.line)).toEqual([3, 5]);
  });

  it("대소문자와 띄어쓰기가 달라도 같은 명령어로 읽는다", () => {
    expect(programOf("  mov\tr0 ,  5  ")).toEqual(programOf("MOV R0,5"));
  });

  it("Windows 줄바꿈도 한 줄로 센다", () => {
    expect(programOf("MOV R0, 1\r\nHLT").map((instruction) => instruction.line)).toEqual([1, 2]);
  });

  it("0과 255는 받는다", () => {
    expect(errorsOf("MOV R0, 0\nMOV R1, 255")).toEqual([]);
  });

  it("빈 코드는 명령어가 없는 프로그램이다", () => {
    expect(programOf("\n ; 주석만\n")).toEqual([]);
  });
});

describe("parse: 잘못된 코드", () => {
  it.each([
    ["없는 명령어", "MOVE R0, 1", "MOVE"],
    ["첫 번째 자리의 숫자", "MOV 5, R0", "첫 번째 자리"],
    ["쉼표가 없음", "MOV R0 5", "쉼표"],
    ["값이 하나뿐", "ADD R0", "쉼표"],
    ["값이 세 개", "ADD R0, 1, 2", "쉼표"],
    ["쉼표 뒤가 비어 있음", "SUB R0,", "쉼표"],
    ["없는 레지스터", "MOV R4, 1", "R4"],
    ["256", "MOV R0, 256", "−128부터 255까지"],
    ["너무 작은 수", "MOV R0, -129", "−128부터 255까지"],
    ["다른 언어의 16진수", "MOV R0, 0x10", "10h"],
    ["소수", "MOV R0, 1.5", ".5"],
    ["HLT 뒤의 값", "HLT 1", "HLT"],
  ])("%s: 행 번호와 이유를 알려 준다", (_name, code, reason) => {
    const errors = errorsOf(`HLT\n${code}`);
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(2);
    expect(errors[0].message).toContain(reason);
  });

  it("오류가 여러 개면 모두 알려 준다", () => {
    const errors = errorsOf("FOO\nMOV R0, 1\nADD 1, R0");
    expect(errors.map((error) => error.line)).toEqual([1, 3]);
  });
});

describe("parse: 이름표", () => {
  const destinationsOf = (code: string) =>
    programOf(code).flatMap((instruction) =>
      instruction.op === "JMP" || instruction.op === "JNZ" ? [instruction.destination] : [],
    );

  it("이름표는 명령어 순서를 차지하지 않고 다음 명령어를 가리킨다", () => {
    const program = programOf("MOV R0, 0\nMOV R1, 5\nagain:\nADD R0, R1\nSUB R1, 1\nJNZ again\nHLT");
    expect(program).toHaveLength(6);
    expect(program[4]).toEqual({ op: "JNZ", label: "again", destination: 2, line: 6 });
    expect(program[2].line).toBe(4);
  });

  it("같은 행의 명령어, 뒤에 나오는 이름표, 대소문자 차이를 모두 받는다", () => {
    expect(destinationsOf("again: JMP again")).toEqual([0]);
    expect(destinationsOf("JMP end\nMOV R0, 1\nend: HLT")).toEqual([2]);
    expect(destinationsOf("Again:\nHLT\njmp AGAIN")).toEqual([0]);
  });

  it("이름표 여러 개가 같은 명령어를 가리킬 수 있다", () => {
    expect(destinationsOf("a:\n; 설명\nb:\nHLT\nJMP a\nJMP b")).toEqual([0, 0]);
  });

  it.each([
    ["없는 이름표", "HLT\nJMP missing", 2, "missing"],
    ["두 번 쓴 이름표", "again: HLT\nAGAIN: HLT", 2, "1행"],
    ["레지스터 이름", "R0: HLT", 1, "R0"],
    ["명령어 이름", "mov: HLT", 1, "mov"],
    ["숫자로 시작", "1st: HLT", 1, "1st"],
    ["한글 이름표", "반복: HLT", 1, "반복"],
    ["이름이 없음", ": HLT", 1, "쌍점"],
    ["뒤에 명령어가 없음", "JMP end\nend:", 1, "HLT"],
    ["이동할 곳이 없음", "JMP", 1, "이름표"],
    ["이동할 곳이 숫자", "JNZ 3", 1, "이름표"],
    ["이동할 곳이 레지스터", "JMP R1", 1, "이름표"],
  ])("%s: 행 번호와 이유를 알려 준다", (_name, code, line, reason) => {
    const errors = errorsOf(code);
    expect(errors).toHaveLength(1);
    expect(errors[0].line).toBe(line);
    expect(errors[0].message).toContain(reason);
  });

  it("다른 행이 틀려도 멀쩡한 이름표까지 틀렸다고 하지 않는다", () => {
    expect(errorsOf("JMP end\nend:\nFOO").map((error) => error.line)).toEqual([3]);
  });

  it("오류를 행 순서대로 알려 준다", () => {
    expect(errorsOf("JMP a\nFOO\nJMP b\nBAR").map((error) => error.line)).toEqual([1, 2, 3, 4]);
  });
});

describe("parse: 메모리와 스택", () => {
  it("직접 주소와 간접 주소를 구분한다", () => {
    const [direct, indirect] = programOf("MOV [10], 42\nMOV R2, [ r1 ]");
    expect(direct).toMatchObject({ target: { kind: "direct", address: 10 } });
    expect(indirect).toMatchObject({ source: { kind: "indirect", name: "R1" } });
  });

  it("PUSH는 모든 값을, POP은 레지스터와 메모리를 받는다", () => {
    expect(errorsOf("PUSH R0\nPUSH 255\nPUSH [1]\nPUSH [SP+1]\nPOP R3\nPOP [R1]")).toEqual([]);
  });

  it.each([
    ["메모리끼리 계산", "ADD [0], [1]", "메모리"],
    ["메모리끼리 비교", "CMP [R0], [1]", "메모리"],
    ["CMP의 첫 번째 숫자", "CMP 1, R1", "첫 번째 자리"],
    ["없는 주소", "MOV [256], 1", "0부터 255까지"],
    ["음수 주소", "MOV [-1], 1", "0부터 255까지"],
    ["닫지 않은 괄호", "MOV [10, 1", "[10]"],
    ["빈 괄호", "MOV [], 1", "[10]"],
    ["레지스터를 빼는 주소", "MOV R0, [1-R1]", "더하기만"],
    ["레지스터 세 개", "MOV R0, [R1+R2+R3]", "두 개까지"],
    ["괄호 없는 주소 계산", "MOV R0, R1+1", "대괄호"],
    ["PUSH에 값 두 개", "PUSH R0, R1", "값 하나"],
    ["POP에 숫자", "POP 7", "레지스터"],
    ["POP에 SP 주소", "POP [SP]", "레지스터로 꺼내세요"],
    ["POP에 값이 없음", "POP", "값 하나"],
  ])("%s: 이유를 알려 준다", (_name, code, reason) => {
    const errors = errorsOf(code);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain(reason);
  });
});
