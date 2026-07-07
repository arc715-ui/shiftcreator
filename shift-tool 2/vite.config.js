import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pagesで使う場合は base: "/リポジトリ名/" に変更
export default defineConfig({
  plugins: [react()],
  base: "./",
});
