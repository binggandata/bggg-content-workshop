// 开机自启：node scripts/autostart.mjs on [--vault 路径] [--port 端口]  /  off  /  status
// Mac：~/Library/LaunchAgents 里放一个 launchd 配置，挂了几秒内自动拉起；日志在 ~/.content-workbench/server.log
// Windows：在「启动」文件夹放一个隐藏窗口的启动脚本，登录后自动运行
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [cmd = "status", ...rest] = process.argv.slice(2);
const extra = rest.length ? rest : ["--no-open"];
if (!extra.includes("--no-open")) extra.push("--no-open");
const LABEL = "com.bggg-content-workshop";
const logDir = path.join(os.homedir(), ".content-workbench");
const server = path.join(root, "dist", "server.cjs");

function mac() {
  const plist = path.join(os.homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
  const uid = process.getuid();
  const lc = (...a) => spawnSync("launchctl", a, { encoding: "utf8" });
  if (cmd === "status") return console.log(fs.existsSync(plist) ? `已开启（${plist}）` : "没开启");
  lc("bootout", `gui/${uid}/${LABEL}`);
  if (cmd === "off") { fs.rmSync(plist, { force: true }); return console.log("已关闭开机自启"); }
  if (!fs.existsSync(server)) { console.log("还没打包：先双击 start.command 跑一次"); process.exit(1); }
  fs.mkdirSync(logDir, { recursive: true });
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const args = [process.execPath, server, ...extra].map((a) => `    <string>${esc(a)}</string>`).join("\n");
  fs.mkdirSync(path.dirname(plist), { recursive: true });
  fs.writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>WorkingDirectory</key><string>${esc(root)}</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${esc(path.join(logDir, "server.log"))}</string>
  <key>StandardErrorPath</key><string>${esc(path.join(logDir, "server.log"))}</string>
</dict>
</plist>
`);
  const r = lc("bootstrap", `gui/${uid}`, plist);
  console.log(r.status === 0 ? "已开启开机自启，现在就在后台跑了" : `开启失败：${r.stderr}`);
}

function windows() {
  const dir = path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
  const vbs = path.join(dir, "bggg-content-workshop.vbs");
  if (cmd === "status") return console.log(fs.existsSync(vbs) ? `已开启（${vbs}）` : "没开启");
  if (cmd === "off") { fs.rmSync(vbs, { force: true }); return console.log("已关闭开机自启"); }
  if (!fs.existsSync(server)) { console.log("还没打包：先双击 start.bat 跑一次"); process.exit(1); }
  fs.mkdirSync(logDir, { recursive: true });
  // 真正的启动命令写进一个 .cmd，启动文件夹里的 .vbs 只负责隐藏窗口去跑它（引号少，不容易出错）
  const cmdFile = path.join(logDir, "autostart.cmd");
  const q = (x) => `"${String(x).replace(/"/g, "")}"`;
  fs.writeFileSync(cmdFile, `@echo off\r\ncd /d ${q(root)}\r\n${[process.execPath, server, ...extra].map(q).join(" ")} >> ${q(path.join(logDir, "server.log"))} 2>&1\r\n`);
  fs.writeFileSync(vbs, `CreateObject("WScript.Shell").Run """${cmdFile}""", 0, False\r\n`);
  console.log(`已开启开机自启（${vbs}）。下次登录 Windows 时自动启动；现在要用就双击 start.bat。`);
}

if (!["on", "off", "status"].includes(cmd)) { console.log("用法：node scripts/autostart.mjs on|off|status [--vault 路径]"); process.exit(1); }
process.platform === "darwin" ? mac() : process.platform === "win32" ? windows() : console.log("Linux 请自己配 systemd 用户服务：ExecStart=node dist/server.cjs --no-open");
