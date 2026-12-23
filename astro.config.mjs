import { defineConfig } from "astro/config";
import studio from "./site/astro.config.mjs";

export default defineConfig({
  ...studio,
  srcDir: "./site/src",
  publicDir: "./site/public",
});
