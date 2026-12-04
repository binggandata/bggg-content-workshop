// 一键启动（Mac 的 start.command、Windows 的 start.bat 都调这个）：
// 检查 Node 版本 → 第一次装依赖 → 代码比打包产物新就重新打包 → 启动服务并打开浏览器。
// 后面的参数原样传给服务，比如 --vault 路径、--port 端口。
import fs from "fs";
import path from "path";
import { spawnSync, spawn } from "child_process";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const say = (s) => console.log(s);

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) { say(`Node.js 版本太老（现在是 ${process.versions.node}），要 20 或更新：https://nodejs.org`); process.exit(1); }

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: win });
  if (r.status !== 0) { say(`\n出错了：${cmd} ${args.join(" ")}`); process.exit(r.status || 1); }
};

// 依赖：没装过，或者 package.json 比装的时候新
const lock = path.join(root, "node_modules", ".package-lock.json");
const mt = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
if (!mt(lock) || mt(path.join(root, "package.json")) > mt(lock)) {
  say("第一次运行，正在安装依赖（一两分钟）…");
  run(win ? "npm.cmd" : "npm", ["install", "--no-audit", "--no-fund"]);
}

// 打包：server/、web/ 里有文件比 dist/server.cjs 新就重打（拉了新版本以后会自动走这里）
const newest = (dir) => {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(p) : mt(p));
  }
  return t;
};
const out = path.join(root, "dist", "server.cjs");
if (!mt(out) || Math.max(newest(path.join(root, "server")), newest(path.join(root, "web"))) > mt(out)) {
  say("正在打包…");
  run(process.execPath, [path.join(root, "scripts", "build.mjs"), "--skip-tests"]);
}

const child = spawn(process.execPath, [out, ...process.argv.slice(2)], { cwd: root, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
