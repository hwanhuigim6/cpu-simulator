const paths = {
  cpu: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM9 9h6v6H9zM8 1v3m8-3v3M8 20v3m8-3v3M1 8h3m-3 8h3m16-8h3m-3 8h3",
  share: "M10 14 14 10M8 10l-2 2a4.25 4.25 0 1 0 6 6l2-2m-4-8 2-2a4.25 4.25 0 1 1 6 6l-2 2",
  moon: "M20.9 13.2A9 9 0 0 1 10.8 3.1 9 9 0 1 0 20.9 13.2Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14",
  down: "m6 9 6 6 6-6",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  step: "m4 5 10 7-10 7V5Zm15 0v14",
  play: "M6 4.75a.75.75 0 0 1 1.14-.64l12 7.25a.75.75 0 0 1 0 1.28l-12 7.25A.75.75 0 0 1 6 19.25Z",
  pause: "M7 5h3v14H7zM15 5h3v14h-3z",
  undo: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
  reset: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  speed: "M3 18a10 10 0 1 1 18 0H3Zm9-4 4-5M6 12h1m10 0h1",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  memory: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18m6-18v18",
  stack: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  registers: "M3 4h18v6H3zM3 14h18v6H3zM6.5 7H7m-.5 10H7M11 7h6m-6 10h6",
  history: "M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l4 2",
  bulb: "M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 4h4",
  check: "m4 12 5 5L20 6",
  close: "M6 6l12 12M18 6 6 18",
  target: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  calculator: "M5 2h14v20H5zM8 6h8v4H8zM8.5 14h.01M12 14h.01M15.5 14h.01M8.5 18h.01M12 18h.01M15.5 18h.01",
  call: "M4 4v9a4 4 0 0 0 4 4h11m-4-4 4 4-4 4M9 4h11M9 9h7",
  copy: "M9 8h11v13H9zM5 16H3V3h12v2",
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={name === "play" || name === "pause" || name === "step" ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
