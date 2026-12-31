import { describe, expect, it } from "vitest";
import { explainStep, noteStep } from "../explain";
import { getFlight } from "../flight";
import { getChanges, getLastStep, loadSimulator, simulatorReducer } from "../simulator";

/** 명령어 수만큼 실행하고 마지막 단계를 본다. */
function lastOf(code: string) {
  let simulator = loadSimulator(code);
  if (!simulator.parsed.ok) throw new Error(JSON.stringify(simulator.parsed.errors));
  const { program } = simulator.parsed;
  for (let i = 0; i < program.length; i += 1) simulator = simulatorReducer(simulator, { type: "step" });
  const last = getLastStep(simulator);
  if (!last) throw new Error("실행하지 않음");
  const { instruction, before } = last;
  return {
    text: explainStep(instruction, before, simulator.cpu, program),
    note: noteStep(instruction, before, simulator.cpu, getChanges(simulator), program),
    flight: getFlight(instruction, before, simulator.cpu),
  };
}

describe("설명 문장", () => {
  it.each([
    ["MOV R0, 0", "0을 R0에 넣었습니다."],
    ["MOV R1, 5\nMOV R0, R1", "R1의 값 5를 R0에 넣었습니다."],
    ["MOV [10], 42", "42를 10번 칸에 넣었습니다."],
    ["MOV R1, 10\nMOV [R1], 3", "3을 R1이 가리키는 10번 칸에 넣었습니다."],
    ["MOV [7], 9\nMOV R2, 7\nMOV R0, [R2]", "R2가 가리키는 7번 칸의 값 9를 R0에 넣었습니다."],
    // 주소로 쓴 레지스터를 덮어써도 실행하기 전의 주소로 설명한다.
    ["MOV [7], 9\nMOV R2, 7\nMOV R2, [R2]", "R2가 가리키는 7번 칸의 값 9를 R2에 넣었습니다."],
    ["MOV R1, 5\nSUB R1, 1", "R1에서 1을 빼서 5가 4가 되었고, ZF는 꺼져 있습니다."],
    ["MOV R1, 1\nSUB R1, 1", "R1에서 1을 빼서 1이 0이 되었고, 결과가 0이라 ZF가 켜졌습니다."],
    ["MOV R0, 255\nADD R0, 1", "R0에 1을 더하니 255를 넘어서 0이 되었고, 결과가 0이라 ZF가 켜졌습니다."],
    ["SUB R0, 1", "R0에서 1을 빼니 0보다 작아져서 255가 되었고, ZF는 꺼져 있습니다."],
    ["MOV R0, 5\nADD R0, 0", "R0에 0을 더했지만 값은 그대로 5이고, ZF는 꺼져 있습니다."],
    ["MOV R0, 5\nSUB R0, 0", "R0에서 0을 빼도 값은 그대로 5이고, ZF는 꺼져 있습니다."],
    ["MOV [3], 5\nADD [3], 5", "3번 칸에 5를 더해서 5가 10이 되었고, ZF는 꺼져 있습니다."],
    ["MOV R0, 5\nCMP R0, 3", "R0의 값 5와 3이 서로 달라서 ZF는 꺼져 있습니다."],
    ["CMP R0, R1", "R0의 값 0과 R1의 값 0이 서로 같아서 ZF가 켜졌습니다."],
    ["JMP end\nend: HLT\nHLT", "프로그램을 끝냈습니다."],
    ["PUSH 7", "7을 스택 맨 위인 255번 칸에 넣었습니다."],
    ["MOV R0, 4\nPUSH R0", "R0의 값 4를 스택 맨 위인 255번 칸에 넣었습니다."],
    ["PUSH 42\nPOP R1", "스택 맨 위인 255번 칸에서 42를 꺼내 R1에 넣었습니다."],
    ["MOV R0, 5\nINC R0", "R0에 1을 더해서 5가 6이 되었습니다. CF는 바꾸지 않습니다."],
    ["MOV R0, 5\nNEG R0", "0에서 R0의 값 5를 뺐습니다. 부호 있게 보면 5가 −5가 되었습니다."],
    ["MOV R0, 1\nMOV R1, 2\nXCHG R0, R1", "R0의 1과 R1의 2를 맞바꿨습니다."],
    ["MOV R1, 3\nLEA R0, [R1+4]", "R1(3) + 4로 찾은 7번 칸의 주소 7을 R0에 넣었습니다. 메모리의 값은 읽지 않았습니다."],
    ["nums BYTE 8, 9\nMOV R1, 1\nMOV R0, nums[R1]", "nums(0) + R1(1)로 찾은 1번 칸의 값 9를 R0에 넣었습니다."],
    ["nums BYTE 8, 9\nMOV R0, nums+1", "nums+1(1번 칸)의 값 9를 R0에 넣었습니다."],
    ["MOV R3, 1\na: LOOP a", "R3에서 1을 빼서 1이 0이 되었습니다. 0이 되어 반복을 끝냈습니다."],
    ["MOV R0, 7\nMOV R2, 9\nSTOSB", "R0의 값 7을 R2가 가리키는 9번 칸에 넣고, R2를 다음 칸으로 옮겼습니다."],
    ["STC\nPUSHF", "CF 1, ZF 0, SF 0, OF 0을 한 바이트 1로 묶어 스택 255번 칸에 넣었습니다."],
  ])("%s", (code, text) => {
    expect(lastOf(code).text).toBe(text);
  });

  it("이동은 이름표가 아니라 도착할 명령어의 행을 알려 준다", () => {
    const simulator = simulatorReducer(loadSimulator("JNZ end\nend:\nHLT"), { type: "step" });
    const last = getLastStep(simulator);
    if (!simulator.parsed.ok || !last) throw new Error("실행 실패");
    const { program } = simulator.parsed;
    expect(explainStep(last.instruction, last.before, simulator.cpu, program)).toBe(
      "ZF가 0이면 이동합니다. 조건에 맞아 3행(end)으로 이동했습니다.",
    );
    expect(noteStep(last.instruction, last.before, simulator.cpu, [], program)).toBe("3행으로");
  });
});

describe("빨간 메모", () => {
  it.each([
    ["MOV R1, 5\nSUB R1, 1", "5 → 4"],
    ["MOV [10], 42", "10번 칸 0 → 42"],
    ["CMP R0, 0", "ZF 켜짐"],
    ["CMP R0, 1", "ZF 꺼짐"],
    ["MOV R0, 0", ""],
    ["CMP R0, 0\nJNZ end\nend: HLT", ""],
    ["MOV R0, 1\nMOV R1, 2\nXCHG R0, R1", "1 ↔ 2"],
    ["MOV R3, 2\na: LOOP a", "R3 2 → 1"],
    ["MOV R0, 7\nSTOSB", "0번 칸 0 → 7"],
  ])("%s", (code, note) => {
    expect(lastOf(code).note).toBe(note);
  });
});

describe("값이 움직이는 길", () => {
  it.each([
    ["MOV R0, 5", { from: "line-1", to: "register-R0", value: 5 }],
    ["MOV R1, 10\nMOV [R1], 3", { from: "line-2", to: "memory-10", value: 3 }],
    ["MOV [7], 9\nMOV R2, 7\nMOV R2, [R2]", { from: "memory-7", to: "register-R2", value: 9 }],
    ["PUSH 7", { from: "line-1", to: "stack-255", value: 7 }],
    ["PUSH 42\nPOP R1", { from: "stack", to: "register-R1", value: 42 }],
    ["ADD R0, 1", null],
    ["MOV [4], 6\nMOV R1, 4\nLODSB", { from: "memory-4", to: "register-R0", value: 6 }],
    ["REP STOSB", null],
    ["PUSH 3\nPOP [9]", { from: "stack", to: "memory-9", value: 3 }],
  ])("%s", (code, flight) => {
    expect(lastOf(code).flight).toEqual(flight);
  });
});
