import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    root: ".",
    include: ["test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["dev/**", "dist/**", "test/**", "src/authorities/mock.ts"],
      reporter: ["text", "html"]
    }
  }
});
