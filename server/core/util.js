// 通用工具：文件系统、frontmatter、时间
import YAML from "yaml";
const parseYaml = (t) => YAML.parse(t);
const stringifyYaml = (o) => YAML.stringify(o, { lineWidth: 0 });
import fs from "fs";
import path from "path";
import os from "os";
import { spawn } from "child_process";

export { fs, path, os };

export function expandHome(p) {
  if (!p) return p;
  return p.startsWith("~") ? path.join(os.homedir(), p.slice(1)) : p;
}

// 在 PATH 和常见安装位置里找命令行程序（launchd、开机自启拿到的 PATH 很短，所以要补几处）。
// Windows 上 npm 装的是 .cmd，自带安装器的是 .exe。找不到返回空字符串。
export function findCli(name) {
  const win = process.platform === "win32";
  const home = os.homedir();
  const extra = win
    ? [path.join(process.env.APPDATA || path.join(home, "AppData/Roaming"), "npm"), path.join(home, ".local/bin"), path.join(process.env.LOCALAPPDATA || path.join(home, "AppData/Local"), "Programs", name)]
    : [path.join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", path.join(home, ".npm-global/bin"), path.join(home, ".bun/bin")];
  const dirs = [...String(process.env.PATH || "").split(path.delimiter), ...extra].filter(Boolean);
  const exts = win ? [".cmd", ".exe", ".bat", ""] : [""];
  for (const d of dirs) for (const e of exts) {
    const f = path.join(d, name + e);
    try { if (fs.statSync(f).isFile()) return f; } catch {}
  }
  return "";
}

// 起命令行用的 PATH：补上常见安装位置（开机自启拿到的 PATH 很短），分隔符按系统来
export function cliPath() {
  const home = os.homedir();
  const extra = process.platform === "win32"
    ? [path.join(process.env.APPDATA || path.join(home, "AppData/Roaming"), "npm"), path.join(home, ".local/bin")]
    : [path.join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"];
  return [...extra, process.env.PATH || ""].filter(Boolean).join(path.delimiter);
}

// 启动命令行程序，Mac 和 Windows 通用。
// Windows 上 npm 装的命令是 .cmd 外壳：Node 不让直接起 .cmd，用 shell 又会把带空格、换行的提示词拆坏，
// 所以从 .cmd 里找出真正的 .js 入口，用当前的 node 直接跑；找不到才退回 shell（参数加引号）。
export function spawnCli(bin, args = [], opts = {}) {
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(bin)) {
    const entry = cmdShimEntry(bin);
    if (entry) return spawn(process.execPath, [entry, ...args], { ...opts, windowsHide: true });
    const q = (a) => `"${String(a).replace(/"/g, '""')}"`;
    return spawn(q(bin), args.map(q), { ...opts, shell: true, windowsHide: true });
  }
  return spawn(bin, args, { ...opts, windowsHide: true });
}

export function cmdShimEntry(cmdPath) {
  let t = "";
  try { t = fs.readFileSync(cmdPath, "utf8"); } catch { return ""; }
  const m = t.match(/"%~?dp0%?\\?([^"]+?\.(?:c|m)?js)"/i);
  if (!m) return "";
  const f = path.join(path.dirname(cmdPath), m[1].replace(/\\/g, path.sep));
  return exists(f) ? f : "";
}

// 用系统默认程序打开网址或文件；reveal = 在访达 / 资源管理器里选中它
export function openExternal(target, { reveal = false } = {}) {
  const o = { detached: true, stdio: "ignore", windowsHide: true };
  if (process.platform === "darwin") return spawn("open", reveal ? ["-R", target] : [target], o).unref();
  if (process.platform === "win32") return reveal ? spawn("explorer.exe", [`/select,${target}`], o).unref() : spawn("cmd", ["/c", "start", "", target], o).unref();
  return spawn("xdg-open", [reveal ? path.dirname(target) : target], o).unref();
}

export function exists(p) {
  try { fs.accessSync(p); return true; } catch { return false; }
}

export function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

export function listDir(p) {
  try {
    return fs.readdirSync(p, { withFileTypes: true }).filter((d) => !d.name.startsWith(".") && d.name !== "node_modules");
  } catch { return []; }
}

export function readText(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return null; }
}

export function writeText(p, text) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, "utf8");
}

export function mtime(p) {
  try { return fs.statSync(p).mtimeMs; } catch { return 0; }
}

// 递归取最新修改时间和文件数（有上限，防止扫太大的目录）
export function walkStats(root, { maxDepth = 4, maxEntries = 4000, skip = [] } = {}) {
  let latest = 0, earliest = 0, files = 0, seen = 0;
  const stack = [[root, 0]];
  while (stack.length && seen < maxEntries) {
    const [dir, depth] = stack.pop();
    for (const d of listDir(dir)) {
      seen++;
      if (skip.includes(d.name)) continue;
      const full = path.join(dir, d.name);
      if (d.isDirectory()) {
        if (depth < maxDepth) stack.push([full, depth + 1]);
      } else {
        files++;
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs > latest) latest = st.mtimeMs;
          const b = st.birthtimeMs || st.mtimeMs;
          if (!earliest || b < earliest) earliest = b;
        } catch {}
      }
    }
  }
  return { latest, earliest, files, truncated: seen >= maxEntries };
}

export function splitFrontmatter(text) {
  if (!text) return { fm: {}, body: "" };
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: text };
  let fm = {};
  try { fm = parseYaml(m[1]) || {}; } catch { fm = {}; }
  return { fm, body: m[2] };
}

export function joinFrontmatter(fm, body) {
  const y = stringifyYaml(fm).trimEnd();
  return `---\n${y}\n---\n${body || ""}`;
}

export function readFm(p) {
  return splitFrontmatter(readText(p)).fm;
}

// 改 frontmatter 的若干字段，保留正文
export function updateFm(p, patch) {
  const text = readText(p);
  const { fm, body } = splitFrontmatter(text || "");
  const next = { ...fm, ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  writeText(p, joinFrontmatter(next, body));
  return next;
}

export function asList(v) {
  if (v == null || v === "") return [];
  return Array.isArray(v) ? v.filter((x) => x != null && x !== "") : [v];
}

export function fmtTime(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function nowStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function today() {
  return nowStamp().slice(0, 10);
}

export function safeName(s) {
  return String(s || "").replace(/[\\/:*?"<>|#^\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function slugify(s) {
  const ascii = String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return ascii || "";
}

export function firstHeading(text) {
  if (!text) return null;
  const { body } = splitFrontmatter(text);
  const m = body.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : null;
}

export function el(parent, tag, cls, text) {
  const e = parent.createEl(tag, { cls });
  if (text != null) e.setText(String(text));
  return e;
}

// 粗略的标题相似度：去掉标点空格后的公共子串比例
export function titleKey(s) {
  return String(s || "").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}
