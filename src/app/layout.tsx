import type { Metadata } from "next";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "8비트 CPU 시뮬레이터",
  description: "어셈블리를 한 줄씩 실행하며 레지스터, 메모리, 스택의 변화를 보는 학습 도구",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      // THEME_SCRIPT가 React보다 먼저 data-theme을 넣으므로 서버가 만든 HTML과 달라질 수 있다.
      suppressHydrationWarning
      className="antialiased"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh break-keep text-ink">{children}</body>
    </html>
  );
}
