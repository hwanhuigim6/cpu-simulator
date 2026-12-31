import { describe, expect, it } from "vitest";
import { decodeShare, encodeShare, SHARE_LIMIT } from "../share";

function encode(code: string): string {
  const result = encodeShare(code);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

describe("공유 주소", () => {
  it.each([
    ["영문 코드", "MOV R0, 0\nHLT"],
    ["한글 주석과 빈 줄", "; 다섯부터 더하기 😀\n\nMOV R0, 5 ; 다섯\n\tHLT\n"],
    ["base64에서 +와 /가 나오는 글자", "; ~~~???>>>~~~ ÿÿÿ"],
  ])("%s: 주소로 바꿨다가 되돌리면 같다", (_name, code) => {
    const hash = encode(code);
    expect(hash).toMatch(/^#code=[A-Za-z0-9_-]+$/);
    expect(decodeShare(hash)).toEqual({ ok: true, value: code });
  });

  it("Windows 줄바꿈은 하나로 맞춘다", () => {
    expect(decodeShare(encode("MOV R0, 1\r\nHLT"))).toEqual({ ok: true, value: "MOV R0, 1\nHLT" });
  });

  it("제한 바로 아래와 같은 길이는 되고, 넘으면 안 된다", () => {
    for (const length of [SHARE_LIMIT - 1, SHARE_LIMIT]) {
      const code = ";".repeat(length);
      expect(decodeShare(encode(code))).toEqual({ ok: true, value: code });
    }
    expect(encodeShare(";".repeat(SHARE_LIMIT + 1)).ok).toBe(false);
    // 한글은 한 글자가 3바이트다.
    expect(encodeShare("가".repeat(Math.floor(SHARE_LIMIT / 3))).ok).toBe(true);
    expect(encodeShare("가".repeat(Math.floor(SHARE_LIMIT / 3) + 1)).ok).toBe(false);
  });

  it("빈 코드는 공유하지 않는다", () => {
    expect(encodeShare(" \n ").ok).toBe(false);
  });

  it("다시 열 수 없는 제어 문자 코드는 공유하지 않는다", () => {
    expect(encodeShare("HLT\u0000").ok).toBe(false);
  });

  it("공유 주소가 아니면 null이다", () => {
    expect(decodeShare("")).toBeNull();
    expect(decodeShare("#section")).toBeNull();
  });

  it.each([
    ["비어 있음", "#code="],
    ["쓸 수 없는 글자", "#code=%%%"],
    ["중간에 잘린 한글", encode("가나다").slice(0, -1)],
    ["base64로 읽을 수 없는 길이", "#code=AAAAA"],
    ["글자가 아닌 바이트", "#code=__79"],
    ["공백뿐인 코드", "#code=ICAg"],
    ["제어 문자", "#code=AAEC"],
    ["너무 긴 주소", `#code=${"A".repeat(6000)}`],
  ])("%s: 멈추지 않고 이유를 알려 준다", (_name, hash) => {
    const result = decodeShare(hash);
    expect(result?.ok).toBe(false);
  });
});
