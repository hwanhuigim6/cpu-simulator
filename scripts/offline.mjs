// Vitest와 함께 설치된 Vite로 동일한 React 컴포넌트를 한 파일에 담는다.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const index = await readFile(".next/server/app/index.html", "utf8");
const styles = [...new Set([...index.matchAll(/href="\/_next\/(static\/[^"]+?\.css)(?:\?[^"]*)?"/g)].map((m) => m[1]))];
if (!styles.length) throw Error("먼저 npm run build로 CSS를 생성하세요.");
const css = (await Promise.all(styles.map((file) => readFile(resolve(".next", file), "utf8")))).join("\n");
const result = await build({
  configFile: false,
  resolve: { alias: { "@": resolve("src") } },
  build: {
    write: false, target: "es2022", minify: true,
    rolldownOptions: {
      input: resolve("scripts/offline.tsx"),
      output: { format: "iife" },
      onLog(level, log, forward) {
        // 단일 HTML에서는 모든 모듈이 클라이언트에서 실행된다.
        if (log.code === "MODULE_LEVEL_DIRECTIVE" && log.message.includes("use client")) return;
        forward(level, log);
      },
    },
  },
});
const chunks = (Array.isArray(result) ? result : [result]).flatMap((item) => item.output);
if (chunks.length !== 1 || chunks[0].type !== "chunk") throw Error("단일 파일 번들을 만들지 못했습니다.");
const js = chunks[0].code.replace(/<\/script/gi, "<\\/script");
const licenses = await Promise.all(["react", "react-dom", "scheduler", "tailwindcss"].map(async (name) =>
  name + "\n" + await readFile(resolve("node_modules", name, "LICENSE"), "utf8")
));
const html = `<!doctype html>
<html lang="ko" class="antialiased">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>8비트 CPU 시뮬레이터</title>
<style>${css}</style>
</head>
<body class="min-h-dvh break-keep text-ink">
<div id="root"></div>
<noscript>브라우저에서 JavaScript를 켜 주세요.</noscript>
<!--
${licenses.join("\n")}
-->
<script>${js}</script>
</body>
</html>`;
await mkdir("out", { recursive: true });
await writeFile("out/cpu-simulator.html", html);
console.log("out/cpu-simulator.html", Buffer.byteLength(html), "bytes");
