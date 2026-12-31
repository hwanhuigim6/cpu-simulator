import { describe, expect, it } from "vitest";
import { findNames, highlightLine } from "../highlight";

/** 그 줄에서 만든 이름과 done을 아는 상태로 색칠한다. */
const namesOf = (line: string) => findNames(`${line}\ndone:`);

function kindsOf(line: string): string[] {
  return highlightLine(line, namesOf(line))
    .filter((token) => token.text.trim() !== "" && token.text.trim() !== ",")
    .map((token) => `${token.kind}:${token.text}`);
}

describe("highlightLine", () => {
  it("명령어, 레지스터, 숫자, 주석을 구분한다", () => {
    expect(kindsOf("mov r0, 255 ; R1과 5는 주석")).toEqual([
      "op:mov",
      "register:r0",
      "number:255",
      "comment:; R1과 5는 주석",
    ]);
  });

  it("이름표와 메모리 주소를 구분한다", () => {
    expect(kindsOf("again: JNZ again")).toEqual(["label:again:", "op:JNZ", "label:again"]);
    expect(highlightLine("MOV [R1], 5", new Set()).filter((token) => token.kind !== "plain")).toEqual([
      { kind: "op", text: "MOV" },
      { kind: "register", text: "R1" },
      { kind: "number", text: "5" },
    ]);
  });

  it("이름표로 쓸 수 없는 이름은 색칠하지 않는다", () => {
    expect(kindsOf("R0: HLT")).toEqual(["plain:R0: ", "op:HLT"]);
    expect(kindsOf("JMP missing")).toEqual(["op:JMP", "plain: missing"]);
  });

  it("쓸 수 없는 명령어와 값은 색칠하지 않는다", () => {
    expect(kindsOf("MOVE RO, 0x10")).toEqual(["plain:MOVE RO, 0x10"]);
    expect(kindsOf("MOV R0, 0C8")).toEqual(["op:MOV", "register:R0", "plain:, 0C8"]);
    expect(kindsOf("JNC done")).toEqual(["op:JNC", "label:done"]);
    expect(kindsOf("R0 MOV")).toEqual(["plain:R0 MOV"]);
  });

  it("데이터와 상수의 이름, 여러 가지 숫자와 글자를 색칠한다", () => {
    expect(kindsOf("nums BYTE 0Ah, 101b, 'a;b' ; 끝")).toEqual([
      "label:nums", "op:BYTE", "number:0Ah", "number:101b", "number:'a;b'", "comment:; 끝",
    ]);
    expect(kindsOf("COUNT = 5")).toEqual(["label:COUNT", "plain: = ", "number:5"]);
    expect(kindsOf("REPNE SCASB")).toEqual(["op:REPNE", "op:SCASB"]);
    expect(kindsOf("main PROC")).toEqual(["label:main", "op:PROC"]);
    expect(kindsOf(".data")).toEqual(["op:.data"]);
  });

  it.each(["", "   ", "  MOV\tR0 ,, 5  ", "HLT;끝", ";", "ADD R0, R1 ; 가 ; 나", " a : b: MOV [ R1 ],[2]",
    "s BYTE \"가;나\", 'x", "MOV R0, nums[R1]+2 ;;", ".data", "한글 = 5"])(
    "조각을 이으면 원래 글자와 같다: %j",
    (line) => {
      expect(highlightLine(line, namesOf(line)).map((token) => token.text).join("")).toBe(line);
    },
  );
});
