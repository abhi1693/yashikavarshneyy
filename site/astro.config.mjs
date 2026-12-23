import { defineConfig } from "astro/config";
const site = process.env.SITE_URL || undefined;
export default defineConfig({
  site,
  base: site ? new URL(site).pathname : "/",
  trailingSlash: "always",
  output: "static",
});
