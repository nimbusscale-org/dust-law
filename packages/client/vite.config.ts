import react from "@vitejs/plugin-react";
import { defineConfig, type UserConfig } from "vite";

const DEMO_CONFIG: UserConfig = {
  base: "./",
  build: {
    outDir: "dist/demo",
    rolldownOptions: { input: "demo.html" },
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  ...(mode === "demo" ? DEMO_CONFIG : {}),
}));
