// 环境检查：装之前、装之后、出问题时都可以跑。给人看是一张清单，给 Agent 看加 --json。
//   node scripts/doctor.mjs           人看
//   node scripts/doctor.mjs --json    机器读
//   node scripts/doctor.mjs --fetch   顺便查 GitHub 上有没有新版本（要联网）
import fs from "fs";
import os from "os";
import path from "path";
import net from "net";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const json = process.argv.includes("--json");
const fetchRemote = process.argv.includes("--fetch");

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 15000, windowsHide: true, ...opts });
  return { ok: r.status === 0, out: String(r.stdout || "").trim(), err: String(r.stderr || "").trim() };
}
function findCli(name) {
  const home = os.homedir();
  const extra = win ? [path.join(process.env.APPDATA || path.join(home, "AppData/Roaming"), "npm"), path.join(home, ".local/bin")]
    : [path.join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", path.join(home, ".npm-global/bin"), path.join(home, ".bun/bin")];
  for (const d of [...String(process.env.PATH || "").split(path.delimiter), ...extra].filter(Boolean))
    for (const e of win ? [".cmd", ".exe", ""] : [""]) { const f = path.join(d, name + e); try { if (fs.statSync(f).isFile()) return f; } catch {} }
  return "";
}
// Windows 上 npm 装的命令是 .cmd，要经过 cmd 才能跑；其余直接跑，不走 shell
const version = (bin, args = ["--version"]) => {
  if (!bin) return "";
  const r = win && /\.(cmd|bat)$/i.test(bin) ? sh("cmd", ["/d", "/s", "/c", `"${bin}" ${args.join(" ")}`], { shell: false }) : sh(bin, args, { shell: false });
  return r.out.split("\n")[0].slice(0, 80);
};
const portFree = (port) => new Promise((resolve) => { const s = net.createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true))).listen(port, "127.0.0.1"); });

const dataDir = path.join(os.homedir(), ".content-workbench");
let saved = {};
try { saved = JSON.parse(fs.readFileSync(path.join(dataDir, "local.json"), "utf8")); } catch {}
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const r = { app: { dir: root, version: pkg.version }, os: `${process.platform} ${os.release()}`, checks: [], problems: [] };
const add = (id, ok, detail, fix = "") => { r.checks.push({ id, ok, detail, fix }); if (!ok && fix) r.problems.push({ id, fix }); };

// Node
const major = Number(process.versions.node.split(".")[0]);
add("node", major >= 20, `Node.js ${process.versions.node}`, major >= 20 ? "" : "装 Node.js 20 或更新：https://nodejs.org");

// git
const gitBin = findCli("git");
add("git", !!gitBin, gitBin ? version(gitBin) : "没装", gitBin ? "" : win ? "装 Git for Windows：https://git-scm.com/download/win" : "装 git：xcode-select --install 或 brew install git");
const isRepo = gitBin && fs.existsSync(path.join(root, ".git"));
if (isRepo) {
  const head = sh("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).out;
  const dirty = sh("git", ["status", "--porcelain"], { cwd: root }).out;
  r.app.commit = head;
  r.app.localChanges = !!dirty;
  if (fetchRemote) {
    sh("git", ["fetch", "--quiet", "origin"], { cwd: root });
    const behind = Number(sh("git", ["rev-list", "--count", "HEAD..@{u}"], { cwd: root }).out || 0);
    r.app.behind = behind;
    add("update", behind === 0, behind ? `落后最新版 ${behind} 个提交` : "已是最新版", behind ? "运行 node scripts/update.mjs 更新" : "");
  }
} else add("repo", false, "不是用 git 装的，没法自动更新", "用 git clone 重新装一份（写作库和设置不受影响）");

// 依赖和打包
add("deps", fs.existsSync(path.join(root, "node_modules", ".package-lock.json")), "依赖", "运行 node scripts/start.mjs 会自动安装");
add("build", fs.existsSync(path.join(root, "dist", "server.cjs")), "打包产物 dist/server.cjs", "运行 node scripts/start.mjs 会自动打包");

// AI 命令行（至少一个）
const clis = [["claude", "Claude Code"], ["codex", "Codex"], ["agy", "Antigravity"]].map(([cmd, label]) => {
  const bin = (saved.cli && saved.cli[{ agy: "antigravity" }[cmd] || cmd]) || findCli(cmd);
  const found = !!bin && (fs.existsSync(bin) || !!findCli(cmd));
  return { cmd, label, bin: found ? bin : "", version: found ? version(bin) : "" };
});
r.clis = clis;
add("ai-cli", clis.some((c) => c.bin), clis.filter((c) => c.bin).map((c) => `${c.label} ${c.version}`).join("；") || "一个都没找到",
  "至少装一个并登录：Claude Code（npm install -g @anthropic-ai/claude-code，然后运行 claude 登录）、Codex（npm install -g @openai/codex，然后 codex login）或 Antigravity");

// Windows 上 skill 要 bash
if (win) { const bash = findCli("bash"); add("bash", !!bash, bash || "没找到 bash", "装 Git for Windows（自带 Git Bash）"); }

// 写作库和端口
r.vault = saved.vault || path.join(os.homedir(), "Documents", "内容工作台");
r.vaultExists = fs.existsSync(path.join(r.vault, "01_Accounts"));
const port = Number(saved.port || 4870);
r.port = port;
r.running = !(await portFree(port));

// 开机自启
r.autostart = process.platform === "darwin" ? fs.existsSync(path.join(os.homedir(), "Library/LaunchAgents/com.bggg-content-workshop.plist"))
  : win ? fs.existsSync(path.join(process.env.APPDATA || "", "Microsoft/Windows/Start Menu/Programs/Startup/bggg-content-workshop.vbs")) : false;

r.ok = r.problems.length === 0;
if (json) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
console.log(`bggg-content-workshop ${pkg.version}${r.app.commit ? ` (${r.app.commit})` : ""}  ${r.app.dir}`);
for (const c of r.checks) console.log(`${c.ok ? "  ✓" : "  ✗"} ${c.id.padEnd(7)} ${c.detail}${!c.ok && c.fix ? `\n            → ${c.fix}` : ""}`);
console.log(`  · 写作库  ${r.vault}${r.vaultExists ? "" : "（还没建，第一次启动会自动建）"}`);
console.log(`  · 服务    ${r.running ? `正在运行：http://127.0.0.1:${port}/` : "没在运行"}`);
console.log(`  · 开机自启 ${r.autostart ? "已开" : "没开"}`);
console.log(r.ok ? "\n环境没问题。" : `\n有 ${r.problems.length} 处要处理，见上面的 →`);
