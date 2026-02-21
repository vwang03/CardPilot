import { build, context } from "esbuild"
import { cp, mkdir } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const watch = process.argv.includes("--watch")
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, "..")
const outdir = path.join(root, "dist")

await mkdir(outdir, { recursive: true })

const config = {
  entryPoints: {
    content: path.join(root, "src/content.ts"),
    background: path.join(root, "src/background.ts"),
    popup: path.join(root, "src/popup.ts")
  },
  outdir,
  bundle: true,
  format: "esm",
  target: "es2021",
  sourcemap: true,
  logLevel: "info"
}

if (watch) {
  const ctx = await context(config)
  await ctx.watch()
  await cp(path.join(root, "public/manifest.json"), path.join(outdir, "manifest.json"))
  await cp(path.join(root, "public/popup.html"), path.join(outdir, "popup.html"))
  console.log("Watching extension files...")
} else {
  await build(config)
  await cp(path.join(root, "public/manifest.json"), path.join(outdir, "manifest.json"))
  await cp(path.join(root, "public/popup.html"), path.join(outdir, "popup.html"))
}
