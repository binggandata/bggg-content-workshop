// 技能库：扫描本机装了哪些 skill；从「awesome 内容创作」精选目录按需安装第三方 skill；检查更新、更新、卸载。
//
// 第三方 skill 不随程序分发：用户点安装时才从 GitHub 浅克隆到本机缓存（{数据目录}/skill-cache/），
// 把选中的 skill 目录复制到 {数据目录}/skills/{名字}/（由工作台管理），再链进写作库的 .claude/skills 和 .agents/skills。
// 每个装好的 skill 里有一份 .workshop-source.json，记着来自哪个仓库、哪个子目录、装的是哪一版（目录的 git tree 哈希），
// 检查更新就是比上游同一个子目录的 tree 哈希变没变。
import { spawn } from "child_process";
import { fs, path, os, exists, isDir, readText, writeText, splitFrontmatter } from "./util.js";
import { SKILL_LINK_DIRS } from "./vault.js";

export const SOURCE_FILE = ".workshop-source.json";
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/;
const SKIP_DIRS = new Set([".git", "node_modules", ".venv", "__pycache__", ".DS_Store"]);
// 更新时保留用户自己放进 skill 目录的东西：密钥、扩展配置、记忆
const KEEP_ON_UPDATE = [/^\.env/, /^EXTEND\.md$/i, /^memory$/, /^\.workshop-source\.json$/];

export const managedDir = (dataDir) => path.join(dataDir, "skills");
export const cacheDir = (dataDir) => path.join(dataDir, "skill-cache");
export const validRepo = (r) => REPO_RE.test(String(r || "")) && !String(r).includes("..");
export const validSkillName = (n) => NAME_RE.test(String(n || "")) && !String(n).includes("..");

// ---------- 读 SKILL.md ----------
export function parseSkillMd(text) {
  const { fm, body } = splitFrontmatter(String(text || ""));
  const desc = typeof fm.description === "string" ? fm.description : fm.description ? String(fm.description) : "";
  const firstLine = (body.split("\n").find((l) => l.trim() && !l.startsWith("#")) || "").trim();
  return { name: fm.name ? String(fm.name).trim() : "", description: (desc || firstLine).replace(/\s+/g, " ").trim().slice(0, 300) };
}

// ---------- 本机扫描 ----------
// 各家命令行从哪里找 skill（写作库里的是这个库专用，用户目录里的是全局）
export function scanRoots(base, home = os.homedir()) {
  return [
    { dir: path.join(base, ".claude/skills"), scope: "vault", label: "写作库 .claude/skills", visibleTo: ["claude"] },
    { dir: path.join(base, ".agents/skills"), scope: "vault", label: "写作库 .agents/skills", visibleTo: ["codex", "antigravity"] },
    { dir: path.join(home, ".claude/skills"), scope: "user", label: "~/.claude/skills", visibleTo: ["claude"] },
    { dir: path.join(home, ".agents/skills"), scope: "user", label: "~/.agents/skills", visibleTo: ["codex"] },
    { dir: path.join(home, ".codex/skills"), scope: "user", label: "~/.codex/skills", visibleTo: ["codex"] },
    { dir: path.join(home, ".gemini/config/skills"), scope: "user", label: "~/.gemini/config/skills", visibleTo: ["antigravity"] },
  ];
}

const realOr = (p) => { try { return fs.realpathSync(p); } catch { return null; } };
const under = (p, root) => !!p && !!root && (p === root || p.startsWith(root + path.sep));

function readSource(dir) { try { return JSON.parse(readText(path.join(dir, SOURCE_FILE)) || "null"); } catch { return null; } }

// 找 git 仓库根（skill 自己就是一个 clone 下来的仓库，或者是仓库里的子目录）：最多往上两层，不越过用户目录
function gitTop(dir, home = os.homedir()) {
  let d = dir;
  for (let i = 0; i < 3 && d && d !== home && d !== path.dirname(d); i++) {
    if (exists(path.join(d, ".git"))) return d;
    d = path.dirname(d);
  }
  return null;
}

// 从 .git/config 读 origin 的地址，是 GitHub 的就换成 owner/name
export function githubRepoOf(top) {
  const t = readText(path.join(top, ".git", "config")) || "";
  const m = t.match(/\[remote "origin"\][^[]*?url\s*=\s*(\S+)/);
  const u = m ? m[1] : "";
  const r = u.match(/github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);
  return r ? r[1] : "";
}

// 返回按名字合并的列表：同一个 skill 可能同时出现在好几个目录（软链接），合在一起看「谁能用」
export function scanLocal({ base, appSkills, managed, catalog, home = os.homedir() }) {
  const appReal = realOr(appSkills), manReal = realOr(managed);
  const byName = new Map();
  for (const root of scanRoots(base, home)) {
    let ents = [];
    try { ents = fs.readdirSync(root.dir, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (e.name.startsWith(".")) continue;
      const dir = path.join(root.dir, e.name);
      const md = path.join(dir, "SKILL.md");
      if (!exists(md)) continue;
      const real = realOr(dir) || dir;
      const meta = parseSkillMd(readText(md));
      const name = meta.name || e.name;
      let s = byName.get(name);
      if (!s) {
        let origin = "local", source = null, git = null;
        if (under(real, appReal)) origin = "bundled";
        else if (under(real, manReal)) { origin = "catalog"; source = readSource(real); }
        else { const top = gitTop(real, home); if (top) { origin = "git"; git = { top, repo: githubRepoOf(top) }; } }
        s = { name, folder: e.name, description: meta.description, real, origin, source, git, scopes: new Set(), visibleTo: new Set(), places: [] };
        byName.set(name, s);
      }
      s.scopes.add(root.scope);
      for (const v of root.visibleTo) s.visibleTo.add(v);
      s.places.push(root.label);
    }
  }
  return [...byName.values()].map((s) => {
    const item = s.source?.repo ? (catalog?.items || []).find((i) => i.repo === s.source.repo) : matchCatalog(s.name, catalog);
    return { ...s, scopes: [...s.scopes], visibleTo: [...s.visibleTo], catalogRepo: s.source?.repo || item?.repo || s.git?.repo || "" };
  }).sort((a, b) => ORDER[a.origin] - ORDER[b.origin] || a.name.localeCompare(b.name));
}
const ORDER = { catalog: 0, git: 1, local: 2, bundled: 3 };

// 用目录里的 namePatterns 认出本机 skill 来自哪个仓库（前缀或全名）
export function matchCatalog(name, catalog) {
  const n = String(name || "").toLowerCase();
  let best = null, len = 0;
  for (const it of catalog?.items || []) {
    for (const p of it.namePatterns || []) {
      const k = String(p).toLowerCase();
      if (!k) continue;
      const hit = k.endsWith("-") || k.endsWith("*") ? n.startsWith(k.replace(/\*$/, "")) : n === k;
      if (hit && k.length > len) { best = it; len = k.length; }
    }
  }
  return best;
}

// ---------- 目录 ----------
// 程序自带一份；「刷新目录」会从 GitHub 拉最新的存到数据目录，两份里取 updated 新的那份
export function loadCatalog(appRoot, dataDir) {
  const read = (p) => { try { return JSON.parse(readText(p) || "null"); } catch { return null; } };
  const a = read(path.join(appRoot, "catalog", "awesome-content-skills.json"));
  const b = read(path.join(dataDir, "catalog-cache.json"));
  const pick = !a ? b : !b ? a : String(b.updated || "") > String(a.updated || "") ? b : a;
  return pick || { version: 1, updated: "", categories: {}, licenseKinds: {}, items: [] };
}

export const CATALOG_URL = "https://raw.githubusercontent.com/binggandata/bggg-content-workshop/main/catalog/awesome-content-skills.json";

export async function refreshCatalog(dataDir, url = CATALOG_URL) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`拉取目录失败：HTTP ${res.status}`);
  const j = await res.json();
  if (!Array.isArray(j?.items)) throw new Error("目录格式不对");
  fs.mkdirSync(dataDir, { recursive: true });
  writeText(path.join(dataDir, "catalog-cache.json"), JSON.stringify(j));
  return j;
}

// ---------- git ----------
function git(args, cwd, timeout = 120000) {
  return new Promise((resolve) => {
    let out = "", err = "", p;
    try { p = spawn("git", args, { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }); }
    catch (e) { return resolve({ code: -1, out: "", err: e.message }); }
    const t = setTimeout(() => { try { p.kill(); } catch {} }, timeout);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(t); resolve({ code: -1, out, err: e.message }); });
    p.on("close", (code) => { clearTimeout(t); resolve({ code, out: out.trim(), err: err.trim() }); });
  });
}
const must = async (args, cwd, what) => { const r = await git(args, cwd); if (r.code !== 0) throw new Error(`${what}失败：${(r.err || r.out).split("\n").slice(-2).join(" ")}`); return r.out; };

// 浅克隆到缓存（已有就拉最新），返回缓存目录。只取 2MB 以下的文件，大文件用到时再取
export async function syncRepo(dataDir, repo, { url } = {}) {
  if (!validRepo(repo)) throw new Error("仓库要写成 owner/name");
  const dir = path.join(cacheDir(dataDir), repo.replace("/", "__"));
  const remote = url || `https://github.com/${repo}.git`;
  if (!isDir(path.join(dir, ".git"))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.rmSync(dir, { recursive: true, force: true });
    await must(["clone", "--depth", "1", "--filter=blob:limit=2m", "--quiet", remote, dir], undefined, "下载仓库");
  } else {
    await must(["fetch", "--depth", "1", "--quiet", "origin", "HEAD"], dir, "拉取更新");
    await must(["reset", "--hard", "--quiet", "FETCH_HEAD"], dir, "切到最新版");
  }
  return dir;
}

// 仓库里有哪些 skill（找 SKILL.md，最多往下 5 层）
export function findSkills(repoDir) {
  const out = [];
  const walk = (rel, depth) => {
    const abs = path.join(repoDir, rel);
    let ents = [];
    try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch { return; }
    if (ents.some((e) => e.isFile() && e.name === "SKILL.md")) {
      const meta = parseSkillMd(readText(path.join(abs, "SKILL.md")));
      out.push({ path: rel.split(path.sep).join("/"), name: meta.name || path.basename(rel || repoDir), description: meta.description });
      return; // skill 里面不再找
    }
    if (depth >= 5) return;
    for (const e of ents) if (e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) walk(rel ? path.join(rel, e.name) : e.name, depth + 1);
  };
  walk("", 0);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export async function inspectRepo(dataDir, repo, opts) {
  const dir = await syncRepo(dataDir, repo, opts);
  const commit = await must(["rev-parse", "HEAD"], dir, "读版本");
  return { repo, commit, skills: findSkills(dir) };
}

async function treeOf(dir, rev, sub) { const r = await git(["rev-parse", `${rev}:${sub || "."}`.replace(/:\.$/, ":")], dir); return r.code === 0 ? r.out : ""; }

function copySkill(src, dest, keepFrom) {
  const keep = [];
  if (keepFrom && isDir(keepFrom)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cw-keep-"));
    for (const e of fs.readdirSync(keepFrom)) if (KEEP_ON_UPDATE.some((re) => re.test(e))) { fs.cpSync(path.join(keepFrom, e), path.join(tmp, e), { recursive: true }); keep.push(e); }
    fs.rmSync(keepFrom, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true, filter: (p) => !SKIP_DIRS.has(path.basename(p)) });
    for (const e of keep) fs.cpSync(path.join(tmp, e), path.join(dest, e), { recursive: true, force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  } else fs.cpSync(src, dest, { recursive: true, filter: (p) => !SKIP_DIRS.has(path.basename(p)) });
  return keep;
}

// 把一个 skill 目录链进写作库；同名的已经有了而且不是我们管的，就报错不覆盖
export function linkInto(base, target, name, ownRoot) {
  const ownReal = realOr(ownRoot);
  for (const d of SKILL_LINK_DIRS) {
    const link = path.join(base, d, name);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    let st = null;
    try { st = fs.lstatSync(link); } catch {}
    if (st) {
      const real = realOr(link);
      if (!(st.isSymbolicLink() && (!real || under(real, ownReal)))) throw new Error(`写作库 ${d}/${name} 已经有一个同名的 skill（内置的或你自己的），没有覆盖`);
      if (real === realOr(target)) continue;
      fs.rmSync(link, { force: true });
    }
    fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  }
}

export function unlinkFrom(base, name, ownRoot) {
  const ownReal = realOr(ownRoot);
  for (const d of SKILL_LINK_DIRS) {
    const link = path.join(base, d, name);
    let st = null;
    try { st = fs.lstatSync(link); } catch { continue; }
    const real = realOr(link);
    if (st.isSymbolicLink() && (!real || under(real, ownReal))) fs.rmSync(link, { force: true });
  }
}

// 安装：paths 是仓库里 skill 的子目录（inspectRepo 返回的 path）
export async function installSkills({ dataDir, base, repo, paths, reserved = () => false }) {
  const dir = path.join(cacheDir(dataDir), repo.replace("/", "__"));
  if (!isDir(path.join(dir, ".git"))) await syncRepo(dataDir, repo);
  const commit = await must(["rev-parse", "HEAD"], dir, "读版本");
  const all = findSkills(dir);
  const done = [];
  for (const p of paths) {
    const sk = all.find((s) => s.path === p);
    if (!sk) throw new Error(`仓库里没有 ${p}`);
    const name = validSkillName(sk.name) ? sk.name : path.basename(p);
    if (!validSkillName(name)) throw new Error(`skill 名字不合规：${sk.name}`);
    if (reserved(name)) throw new Error(`${name} 和内置 skill 同名，没有安装`);
    const dest = path.join(managedDir(dataDir), name);
    const old = readSource(dest);
    if (old && old.repo !== repo) throw new Error(`${name} 已经从 ${old.repo} 装过了，同名的不能再装`);
    if (!old && exists(dest)) throw new Error(`${dest} 已经存在`);
    fs.mkdirSync(managedDir(dataDir), { recursive: true });
    copySkill(path.join(dir, p), dest, old ? dest : null);
    const src = { repo, path: p, commit, tree: await treeOf(dir, "HEAD", p), installedAt: new Date().toISOString() };
    writeText(path.join(dest, SOURCE_FILE), JSON.stringify(src, null, 2));
    linkInto(base, dest, name, managedDir(dataDir));
    done.push({ name, ...src });
  }
  return done;
}

// 装过的（工作台管的）skill 列表
export function listManaged(dataDir) {
  const root = managedDir(dataDir);
  let ents = [];
  try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { return []; }
  return ents.filter((e) => e.isDirectory()).map((e) => ({ name: e.name, dir: path.join(root, e.name), source: readSource(path.join(root, e.name)) })).filter((s) => s.source?.repo);
}

// 检查更新：同一个仓库只拉一次，比 skill 子目录的 tree 哈希
export async function checkUpdates(dataDir, names) {
  const list = listManaged(dataDir).filter((s) => !names?.length || names.includes(s.name));
  const byRepo = new Map();
  for (const s of list) { if (!byRepo.has(s.source.repo)) byRepo.set(s.source.repo, []); byRepo.get(s.source.repo).push(s); }
  const out = [];
  for (const [repo, skills] of byRepo) {
    const dir = path.join(cacheDir(dataDir), repo.replace("/", "__"));
    try {
      if (!isDir(path.join(dir, ".git"))) await must(["clone", "--depth", "1", "--filter=blob:limit=2m", "--quiet", `https://github.com/${repo}.git`, dir], undefined, "下载仓库");
      else await must(["fetch", "--depth", "1", "--quiet", "origin", "HEAD"], dir, "拉取更新");
      const rev = isDir(path.join(dir, ".git")) && (await git(["rev-parse", "FETCH_HEAD"], dir)).code === 0 ? "FETCH_HEAD" : "HEAD";
      const latestCommit = (await git(["rev-parse", rev], dir)).out;
      for (const s of skills) {
        const latest = await treeOf(dir, rev, s.source.path);
        out.push({ name: s.name, repo, path: s.source.path, current: s.source.tree, latest, latestCommit, updatable: !!latest && latest !== s.source.tree, gone: !latest });
      }
    } catch (e) {
      for (const s of skills) out.push({ name: s.name, repo, error: e.message });
    }
  }
  return out;
}

export async function updateSkill({ dataDir, base, name }) {
  const s = listManaged(dataDir).find((x) => x.name === name);
  if (!s) throw new Error(`${name} 不是从技能库装的`);
  await syncRepo(dataDir, s.source.repo);
  const [r] = await installSkills({ dataDir, base, repo: s.source.repo, paths: [s.source.path] });
  return r;
}

// 卸载：断开写作库里的链接，目录挪到数据目录的 trash/（不真删）
export function removeSkill({ dataDir, base, name }) {
  if (!validSkillName(name)) throw new Error("名字不对");
  const dir = path.join(managedDir(dataDir), name);
  if (!readSource(dir)) throw new Error(`${name} 不是从技能库装的，工作台不动它`);
  unlinkFrom(base, name, managedDir(dataDir));
  const trash = path.join(dataDir, "trash", `${name}-${Date.now()}`);
  fs.mkdirSync(path.dirname(trash), { recursive: true });
  fs.renameSync(dir, trash);
  return { trash };
}

// 本机的 skill（不是从技能库装的）和上游同名 skill 对比：逐个文件比 git blob 哈希
export async function compareWithUpstream({ dataDir, localDir, repo, name }) {
  const info = await inspectRepo(dataDir, repo);
  const sk = info.skills.find((s) => s.name === name) || info.skills.find((s) => path.basename(s.path) === path.basename(localDir));
  if (!sk) return { found: false, repo };
  const dir = path.join(cacheDir(dataDir), repo.replace("/", "__"));
  const prefix = sk.path ? sk.path + "/" : "";
  const remote = new Map();
  for (const line of (await must(["ls-tree", "-r", "HEAD", "--", sk.path || "."], dir, "列文件")).split("\n")) {
    const m = line.match(/^\d+ blob ([0-9a-f]+)\t(.+)$/);
    if (m) remote.set(m[2].slice(prefix.length), m[1]);
  }
  const local = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(localDir, rel), { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r); else if (e.isFile()) local.push(r);
    }
  };
  walk("");
  const hashes = local.length ? (await gitStdin(["hash-object", "--no-filters", "--stdin-paths"], local.map((f) => path.join(localDir, f)).join("\n"))).split("\n") : [];
  const changed = [], extra = [];
  local.forEach((f, i) => { const h = remote.get(f); if (!h) extra.push(f); else if (h !== hashes[i]) changed.push(f); });
  const missing = [...remote.keys()].filter((f) => !local.includes(f) && !f.startsWith("."));
  return { found: true, repo, path: sk.path, commit: info.commit, same: !changed.length && !missing.length, changed, missing, extra };
}

function gitStdin(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn("git", args, { windowsHide: true });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("error", reject);
    p.on("close", () => resolve(out.trim()));
    p.stdin.end(input);
  });
}
