"use client";

import { useEffect, useReducer, useState } from "react";
import {
  canStep,
  getChanges,
  getLastStep,
  getNextLine,
  loadSimulator,
  simulatorReducer,
} from "@/lib/simulator";

/**
 * delay는 한 박자의 길이(밀리초), count는 한 박자에 실행할 단계 수다.
 * '최대'도 한꺼번에 끝내지 않고 200단계씩 나눈다. 그 사이에 브라우저가 [멈춤] 클릭을 처리할 수 있다.
 */
export const SPEEDS = {
  "1": { label: "초당 1줄", delay: 1000, count: 1, animate: true },
  "2": { label: "초당 2줄", delay: 500, count: 1, animate: true },
  "10": { label: "초당 10줄", delay: 100, count: 1, animate: false },
  max: { label: "최대 속도", delay: 16, count: 200, animate: false },
} as const;

export type Speed = keyof typeof SPEEDS;

export function useSimulator(initialCode: string) {
  const [simulator, dispatch] = useReducer(simulatorReducer, initialCode, loadSimulator);
  const [speed, setSpeed] = useState<Speed>("2");
  const { running } = simulator;

  useEffect(() => {
    if (!running) return;
    const { delay, count, animate } = SPEEDS[speed];
    const timer = setInterval(() => dispatch({ type: "tick", count, animate }), delay);
    // 멈추거나, 속도를 바꾸거나, 화면을 떠나면 남은 예약을 없앤다.
    return () => clearInterval(timer);
  }, [running, speed]);

  return {
    simulator,
    canStep: canStep(simulator),
    nextLine: getNextLine(simulator),
    lastStep: getLastStep(simulator),
    changes: getChanges(simulator),
    speed,
    setSpeed,
    edit: (code: string) => dispatch({ type: "edit", code }),
    step: () => dispatch({ type: "step" }),
    restore: (stepCount: number) => dispatch({ type: "restore", stepCount }),
    undo: () => dispatch({ type: "undo" }),
    reset: () => dispatch({ type: "reset" }),
    stop: () => dispatch({ type: "stop" }),
    run: () => {
      const { count, animate } = SPEEDS[speed];
      dispatch({ type: "run" });
      // 첫 단계는 기다리지 않고 바로 실행한다. 느린 속도에서 눌러도 반응이 없는 것처럼 보이지 않는다.
      dispatch({ type: "tick", count, animate });
    },
  };
}
