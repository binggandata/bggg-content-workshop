// 打包：服务端打成一个 dist/server.cjs（不依赖 node_modules 就能跑），页面打成 dist/web/app.js + app.css
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// --out <目录>：打到别处（改代码时用，不覆盖正在常驻运行的 dist/）
const outArg = process.argv.indexOf("--out");
const out = outArg >= 0 ? path.resolve(process.argv[outArg + 1]) : path.join(root, "dist");

// 先跑纯函数测试，不过就不打包
if (!process.argv.includes("--skip-tests")) {
  const { spawnSync } = await import("child_process");
  const tests = fs.readdirSync(path.join(root, "test")).filter((f) => f.endsWith(".test.mjs")).map((f) => path.join(root, "test", f));
  const r = spawnSync(process.execPath, ["--test", ...tests], { encoding: "utf8" });
  if (r.status !== 0) { console.error(r.stdout.split("\n").filter((l) => /✖|not ok|Error|expected|actual/.test(l)).slice(0, 30).join("\n")); console.error("测试没过，没有打包"); process.exit(1); }
}
fs.mkdirSync(path.join(out, "web"), { recursive: true });

await build({
  entryPoints: [path.join(root, "server/index.js")],
  bundle: true, platform: "node", format: "cjs", target: "node20",
  outfile: path.join(out, "server.cjs"), logLevel: "warning",
  banner: { js: "// 内容工作台本机服务（打包产物，源码在 server/）" },
});

// Antigravity 的 MCP 转接（全局登记一次，见 server/mcp-bridge.js）
await build({
  entryPoints: [path.join(root, "server/mcp-bridge.js")],
  bundle: true, platform: "node", format: "cjs", target: "node20",
  outfile: path.join(out, "mcp-bridge.cjs"), logLevel: "warning",
});

await build({
  entryPoints: [path.join(root, "web/src/main.jsx")],
  bundle: true, platform: "browser", format: "esm", target: "es2020",
  jsx: "automatic", jsxImportSource: "preact",
  outfile: path.join(out, "web/app.js"), logLevel: "warning", minify: process.argv.includes("--min"),
  loader: { ".css": "css" },
});

fs.copyFileSync(path.join(root, "web/index.html"), path.join(out, "web/index.html"));
console.log(`built -> ${path.relative(root, out) || "."}/`);
