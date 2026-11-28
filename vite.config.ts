import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// A relative base, so the build runs from any sub-path (a project page, a plain file server).
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022" },
})
