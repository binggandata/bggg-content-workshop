// 写作库：新建（从模板复制）、把内置 skill 链进库里、维护根目录 CLAUDE.md / AGENTS.md 里的账号地图。
// Mac 用软链接，Windows 用目录联接（junction，不需要管理员权限）。
import { fs, path, os, exists, isDir, readText, writeText } from "./util.js";

export const VAULT_DIRS = ["00_Topics", "01_Accounts", "02_Research", "03_Resources", "Templates", "00_Dashboard/_workbench"];
export const SKILL_LINK_DIRS = [".claude/skills", ".agents/skills"];
const MAP_START = /<!--\s*accounts:start[^>]*-->/;
const MAP_END = /<!--\s*accounts:end\s*-->/;

export function defaultVaultPath() { return path.join(os.homedir(), "Documents", "内容工作台"); }

// 有 01_Accounts 就当它已经是写作库
export function isVault(dir) { return isDir(path.join(dir, "01_Accounts")); }

// 从模板复制缺的文件，已有的一律不动；返回新建的文件（库内相对路径）
export function initVault(dir, templateDir) {
  const created = [];
  fs.mkdirSync(dir, { recursive: true });
  const walk = (rel) => {
    const src = path.join(templateDir, rel);
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === ".DS_Store") continue;
      if (e.isDirectory()) { fs.mkdirSync(path.join(dir, r), { recursive: true }); walk(r); }
      else if (!exists(path.join(dir, r))) { fs.copyFileSync(path.join(templateDir, r), path.join(dir, r)); created.push(r); }
    }
  };
  if (isDir(templateDir)) walk("");
  for (const d of VAULT_DIRS) fs.mkdirSync(path.join(dir, d), { recursive: true });
  return created;
}

function realOrNull(p) { try { return fs.realpathSync(p); } catch { return null; } }

// 把 skillsDir 下每个 skill 链进库里的 .claude/skills 和 .agents/skills（Claude Code、Codex、agy 各自从这里找）。
// 同名的已经存在：是我们链的（指向内置目录，或者链接断了）就更新，用户自己的 skill 不动。
export function linkSkills(base, skillsDir) {
  const out = { linked: [], kept: [] };
  if (!isDir(skillsDir)) return out;
  const root = realOrNull(skillsDir);
  const names = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && exists(path.join(skillsDir, e.name, "SKILL.md"))).map((e) => e.name);
  for (const d of SKILL_LINK_DIRS) {
    const dir = path.join(base, d);
    fs.mkdirSync(dir, { recursive: true });
    for (const name of names) {
      const link = path.join(dir, name), target = path.join(skillsDir, name);
      let st = null;
      try { st = fs.lstatSync(link); } catch {}
      if (st) {
        const real = realOrNull(link);
        const ours = st.isSymbolicLink() && (!real || (root && real.startsWith(root + path.sep)));
        if (!ours) { out.kept.push(`${d}/${name}`); continue; }
        if (real === realOrNull(target)) continue;
        fs.rmSync(link, { recursive: false, force: true });
      }
      fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
      out.linked.push(`${d}/${name}`);
    }
  }
  return out;
}

export function renderAccountMap(accounts) {
  if (!accounts.length) return "还没有账号。在工作台「设置 → 账号 → 新建账号」里建第一个。";
  const esc = (s) => String(s || "").replace(/\|/g, "／").replace(/\n/g, " ");
  return ["| 账号 | 目录 | 定位 | 受众 |", "|------|------|------|------|",
    ...accounts.map((a) => `| ${esc(a.name)} | 01_Accounts/${a.id}/ | ${esc(a.positioning)} | ${esc(a.audience)} |`)].join("\n");
}

// 只改标记之间的内容；没有标记（老库、用户自己写的）就不动
export function replaceAccountMap(text, accounts) {
  const s = String(text || "");
  const a = s.match(MAP_START), b = s.match(MAP_END);
  if (!a || !b || b.index < a.index) return null;
  return `${s.slice(0, a.index + a[0].length)}\n${renderAccountMap(accounts)}\n${s.slice(b.index)}`;
}

export function updateAccountMap(base, accounts) {
  const changed = [];
  for (const f of ["CLAUDE.md", "AGENTS.md"]) {
    const p = path.join(base, f);
    const next = replaceAccountMap(readText(p), accounts);
    if (next != null && next !== readText(p)) { writeText(p, next); changed.push(f); }
  }
  return changed;
}
