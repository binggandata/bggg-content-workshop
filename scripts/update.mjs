// 更新到最新版：拉代码 → 装依赖 → 打包 → 重启（开了开机自启的会自动重启）。
// 写作库、账号、稿件、本机设置和凭证都不会动；内置 skill 整体换成新版本。
//   node scripts/update.mjs
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const run = (cmd, args, quiet = false) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", shell: win, stdio: quiet ? "pipe" : "inherit" });
const die = (msg) => { console.error(`\n${msg}`); process.exit(1); };

if (!fs.existsSync(path.join(root, ".git"))) die("不是用 git 装的，没法自动更新：用 git clone 重新装一份到别的文件夹，写作库和设置不受影响。");

const dirty = run("git", ["status", "--porcelain"], true).stdout.trim();
if (dirty) die(`程序目录里有本地改动，先处理掉再更新（写作库不在这里，不受影响）：\n${dirty}\n\n不需要这些改动的话：git stash`);

const before = run("git", ["rev-parse", "--short", "HEAD"], true).stdout.trim();
console.log("正在拉取最新版…");
if (run("git", ["pull", "--ff-only"]).status !== 0) die("拉取失败：检查网络，或者本地分支和远程分叉了（git status 看看）。");
const after = run("git", ["rev-parse", "--short", "HEAD"], true).stdout.trim();
if (before === after) { console.log("已经是最新版，不用更新。"); process.exit(0); }
console.log(`\n${before} → ${after}，这次更新：`);
run("git", ["log", "--oneline", `${before}..${after}`]);

console.log("\n正在安装依赖…");
if (run(win ? "npm.cmd" : "npm", ["install", "--no-audit", "--no-fund"]).status !== 0) die("装依赖失败，把上面的报错发给我。");
console.log("正在打包…");
if (run(process.execPath, [path.join(root, "scripts", "build.mjs")]).status !== 0) die("打包失败（测试没过），已停在旧版本的打包产物上，可以先继续用。把上面的报错发给我。");

// 重启
if (process.platform === "darwin" && fs.existsSync(path.join(os.homedir(), "Library/LaunchAgents/com.bggg-content-workshop.plist"))) {
  const r = spawnSync("launchctl", ["kickstart", "-k", `gui/${process.getuid()}/com.bggg-content-workshop`], { encoding: "utf8" });
  console.log(r.status === 0 ? "\n更新好了，后台服务已重启。刷新浏览器页面就是新版。" : `\n更新好了，但重启失败：${r.stderr}\n手动重启：node scripts/autostart.mjs on`);
} else if (win && fs.existsSync(path.join(process.env.APPDATA || "", "Microsoft/Windows/Start Menu/Programs/Startup/bggg-content-workshop.vbs"))) {
  // Windows 开机自启是隐藏窗口跑的：按端口找到旧进程结束掉，再用启动文件夹里的脚本拉起来
  let port = 4870;
  try { port = Number(JSON.parse(fs.readFileSync(path.join(os.homedir(), ".content-workbench", "local.json"), "utf8")).port) || 4870; } catch {}
  const ns = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).stdout || "";
  const pids = [...new Set(ns.split(/\r?\n/).filter((l) => l.includes(`127.0.0.1:${port} `) && /LISTENING/.test(l)).map((l) => l.trim().split(/\s+/).pop()))];
  for (const pid of pids) spawnSync("taskkill", ["/PID", pid, "/F"]);
  spawnSync("wscript", [path.join(process.env.APPDATA, "Microsoft/Windows/Start Menu/Programs/Startup/bggg-content-workshop.vbs")]);
  console.log("\n更新好了，后台服务已重启。刷新浏览器页面就是新版。");
} else {
  console.log(`\n更新好了。如果工作台正开着，关掉它的窗口${win ? "（或任务管理器里结束 node.exe）" : "（或在终端按 Ctrl+C）"}，再双击 ${win ? "start.bat" : "start.command"} 启动新版。`);
}
