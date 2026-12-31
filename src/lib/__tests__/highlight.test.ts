import { describe, expect, it } from "vitest";
import { highlightLine } from "../highlight";

function kindsOf(line: string): string[] {
  return highlightLine(line)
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
    expect(kindsOf("loop: JNZ loop")).toEqual(["label:loop:", "op:JNZ", "label:loop"]);
    expect(highlightLine("MOV [R1], 5").filter((token) => token.kind !== "plain")).toEqual([
      { kind: "op", text: "MOV" },
      { kind: "register", text: "R1" },
      { kind: "number", text: "5" },
    ]);
  });

  it("이름표로 쓸 수 없는 이름은 색칠하지 않는다", () => {
    expect(kindsOf("R0: HLT")).toEqual(["plain:R0:", "op:HLT"]);
    expect(kindsOf("JMP 3")).toEqual(["op:JMP", "plain:3"]);
  });

  it("쓸 수 없는 명령어와 값은 색칠하지 않는다", () => {
    expect(kindsOf("MOVE RO, 0x10")).toEqual(["plain:MOVE", "plain:RO", "plain:0x10"]);
    expect(kindsOf("MOV R0, 256")).toEqual(["op:MOV", "register:R0", "plain:256"]);
    expect(kindsOf("JNC done")).toEqual(["op:JNC", "label:done"]);
    expect(kindsOf("R0 MOV")).toEqual(["plain:R0", "plain:MOV"]);
  });

  it.each(["", "   ", "  MOV\tR0 ,, 5  ", "HLT;끝", ";", "ADD R0, R1 ; 가 ; 나", " a : b: MOV [ R1 ],[2]"])(
    "조각을 이으면 원래 글자와 같다: %j",
    (line) => {
      expect(highlightLine(line).map((token) => token.text).join("")).toBe(line);
    },
  );
});
