/**
 * 공유할 수 있는 코드의 최대 크기(UTF-8 바이트).
 * 글자 수가 아니라 바이트로 센다. 한글은 한 글자가 3바이트라서 주소가 그만큼 길어지기 때문이다.
 * 4,000바이트면 주소가 5,400자쯤 되어 대부분의 브라우저와 메신저에서 열린다.
 */
export const SHARE_LIMIT = 4_000;

const PREFIX = "#code=";
/** base64는 3바이트를 4글자로 바꾼다. */
const MAX_ENCODED_LENGTH = Math.ceil((SHARE_LIMIT * 4) / 3);

type Shared<T> = { ok: true; value: T } | { ok: false; message: string };

/** 코드를 주소의 # 뒤에 붙일 글자로 바꾼다. # 뒤는 서버로 보내지지 않는다. */
export function encodeShare(code: string): Shared<string> {
  if (code.trim() === "") return { ok: false, message: "공유할 코드가 없습니다. 코드를 먼저 써 주세요." };

  if (/[^\P{Cc}\n\r\t]/u.test(code)) {
    return { ok: false, message: "제어 문자를 지운 뒤 공유해 주세요." };
  }
  const bytes = new TextEncoder().encode(code);
  if (bytes.length > SHARE_LIMIT) {
    return {
      ok: false,
      message: `코드가 너무 길어서 주소로 만들 수 없습니다. 지금 ${bytes.length.toLocaleString("ko-KR")}바이트이고, ${SHARE_LIMIT.toLocaleString("ko-KR")}바이트까지 됩니다. 한글 주석을 줄여 보세요.`,
    };
  }

  const base64 = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
  // +, /, =는 주소에서 다른 뜻으로 쓰이거나 메신저가 바꿀 수 있어서 안전한 글자로 바꾼다.
  const safe = base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  return { ok: true, value: PREFIX + safe };
}

/** 주소의 # 부분에서 코드를 꺼낸다. 공유 주소가 아니면 null */
export function decodeShare(hash: string): Shared<string> | null {
  if (!hash.startsWith(PREFIX)) return null;
  const broken = {
    ok: false,
    message: "공유 주소가 잘못되어 코드를 불러오지 못했습니다. 주소가 중간에 잘리지 않았는지 확인해 주세요.",
  } as const;

  const encoded = hash.slice(PREFIX.length);
  if (encoded.length > MAX_ENCODED_LENGTH) {
    return { ok: false, message: "공유 주소가 너무 길어서 코드를 불러오지 않았습니다." };
  }
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return broken;

  try {
    const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (letter) => letter.charCodeAt(0));
    const code = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    // 줄바꿈과 탭이 아닌 제어 문자는 코드에 들어갈 일이 없다.
    if (code.trim() === "" || /[^\P{Cc}\n\r\t]/u.test(code)) return broken;
    return { ok: true, value: code.replace(/\r\n?/g, "\n") };
  } catch {
    return broken;
  }
}
