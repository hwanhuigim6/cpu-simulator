"use client";

import { useEffect } from "react";
import type { Flight } from "@/lib/flight";

const DURATION = 420;

/**
 * 옮겨진 값이 출발지에서 도착지로 날아가는 모습을 보여 준다.
 * 값은 이미 바뀐 뒤이고 여기서는 그림만 움직인다. 그래서 중간에 끊겨도 결과는 틀리지 않는다.
 */
export function useFlight(motionId: number, flight: Flight | null) {
  const from = flight?.from;
  const to = flight?.to;
  const value = flight?.value;

  useEffect(() => {
    if (motionId === 0 || from === undefined || to === undefined) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = document.querySelector(`[data-spot="${from}"]`)?.getBoundingClientRect();
    const end = document.querySelector(`[data-spot="${to}"]`)?.getBoundingClientRect();
    if (!start || !end) return;

    const chip = document.createElement("span");
    chip.textContent = String(value);
    chip.setAttribute("aria-hidden", "true");
    chip.className =
      "pointer-events-none fixed left-0 top-0 z-30 rounded-full bg-pen px-2.5 py-0.5 text-lg font-bold tabular-nums text-paper";
    document.body.append(chip);

    const { width, height } = chip.getBoundingClientRect();
    const at = (rect: DOMRect) =>
      `translate(${rect.left + (rect.width - width) / 2}px, ${rect.top + (rect.height - height) / 2}px)`;
    const animation = chip.animate(
      [
        { transform: at(start), opacity: 1 },
        { transform: at(end), opacity: 1, offset: 0.8 },
        { transform: at(end), opacity: 0 },
      ],
      { duration: DURATION, easing: "ease-in-out" },
    );
    animation.onfinish = () => chip.remove();

    // 다음 단계, 되돌리기, 처음으로를 누르면 날아가던 값을 바로 치운다.
    return () => {
      animation.cancel();
      chip.remove();
    };
  }, [motionId, from, to, value]);
}
