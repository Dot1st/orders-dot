import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await Promise.all([
  build({
    entryPoints: ["src/vault.js"],
    bundle: true,
    format: "esm",
    minify: true,
    platform: "browser",
    outfile: "tgcloud/lib/vault.js",
  }),
  build({
    entryPoints: ["web/app.js"],
    bundle: true,
    format: "iife",
    minify: true,
    platform: "browser",
    outfile: "dist/app.js",
  }),
  copyFile(
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    "dist/inter.woff2",
  ),
  ...["index.html", "mark.svg"].map((f) => copyFile("web/" + f, "dist/" + f)),
]);
