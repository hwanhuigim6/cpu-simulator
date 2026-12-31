import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // CPU 로직은 화면 없이 돌아가므로 브라우저 흉내가 필요 없다.
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
