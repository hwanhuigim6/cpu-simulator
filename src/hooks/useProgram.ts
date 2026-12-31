"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { decodeShare, encodeShare } from "@/lib/share";
import type { Notice } from "@/components/NoticeBar";

const subscribe = () => () => {};

/** 예제, 공유 주소, 직접 편집 사이를 전환할 때 아직 저장하지 않은 변경을 보호한다. */
export function useProgram(code: string, edit: (value: string) => void) {
  const [opened, setOpened] = useState(code);
  const [notice, setNotice] = useState<Notice | null>(null);
  const offline = useSyncExternalStore(subscribe, () => location.protocol === "file:", () => false);

  function openCode(nextCode: string): boolean {
    if (nextCode !== code && code !== opened && code.trim() && !window.confirm("지금 고친 코드가 지워집니다. 계속할까요?")) return false;
    edit(nextCode);
    setOpened(nextCode);
    setNotice(null);
    return true;
  }

  const openShared = useEffectEvent(() => {
    const shared = decodeShare(window.location.hash);
    if (!shared) return;
    if (!shared.ok) setNotice({ kind: "error", text: shared.message });
    else if (openCode(shared.value)) setNotice({ kind: "info", text: "공유 코드를 열었습니다. 한 단계씩 실행해 보세요." });
  });

  useEffect(() => {
    const onHashChange = () => openShared();
    onHashChange();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  async function share() {
    let text = code;
    if (!offline) {
      const shared = encodeShare(code);
      if (!shared.ok) {
        setNotice({ kind: "error", text: shared.message });
        return;
      }
      text = `${window.location.origin}${window.location.pathname}${shared.value}`;
    }
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ kind: "info", text: offline ? "코드를 복사했습니다." : "공유 주소를 복사했습니다. 주소에 코드가 그대로 들어 있습니다." });
    } catch {
      setNotice({ kind: "copy", url: text, isCode: offline });
    }
  }

  return { offline, notice, setNotice, share, openCode };
}
