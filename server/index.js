// 内容工作台本机服务：读写写作库、调用本机命令行模型、给浏览器页面提供接口。只监听 127.0.0.1。
import http from "http";
import { fs, path, os, exists, isDir, listDir, readText, writeText, splitFrontmatter, joinFrontmatter, updateFm, readFm, asList, mtime, nowStamp, today, safeName, expandHome, spawnCli, openExternal, cliPath } from "./core/util";
import { Host } from "./host";
import { STAGES, STATUSES } from "./core/flow";
import { WB_DIR, LAYOUT_SKILLS, DEFAULT_MODULES, RESEARCH_DIR } from "./core/config";
import { loadAi, saveAi, allModels, PERMISSIONS, EFFORT_LABEL, resolveAi } from "./core/ai";
import { buildPrompt, resolveSkill, runStamp, runsDir } from "./core/runner";
import { isGlobalKey } from "./core/chat";
import { parseLinks, linkLine, existingUrls, insertLinks } from "./core/links";
import { deniedPath } from "./core/deny";
import { routeIntent, classifyPrompt, parseClassify, titlePrompt, parseTitle, guessTitle, matchProject, PAGES } from "./core/route";
import { countDoc, calibrate, RULES as WORD_RULES } from "./core/wordcount";
import { defaultVaultPath, isVault, initVault, linkSkills, updateAccountMap } from "./core/vault";
import { createAccount, updateAccount, referenceCount, materialCounts, saveMaterials, stylePrompt, validAccountId, extractLinks, materialDir, saveLinkQueue, linkPrompt } from "./core/accounts";
import * as hub from "./core/skillhub";

// ---------- 启动参数 ----------
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const dataDir = expandHome(process.env.CW_DATA || arg("data") || "~/.content-workbench");
let saved = {};
try { saved = JSON.parse(readText(path.join(dataDir, "local.json")) || "{}"); } catch {}
// 程序目录：dist/ 的上一级，里面有 skills/（内置技能）和 vault-template/（新写作库的模板）
const APP = path.resolve(expandHome(arg("app") || process.env.CW_APP_ROOT || path.join(__dirname, "..")));
// 写作库：--vault 指定 > 上次用的 > 默认的「文稿/内容工作台」；文件夹不存在或还不是写作库，就按模板建一个
const base = path.resolve(expandHome(arg("vault") || process.env.CW_VAULT || saved.vault || defaultVaultPath()));
if (!isVault(base)) {
  try { const made = initVault(base, path.join(APP, "vault-template")); console.log(`新建了写作库：${base}（${made.length} 个文件）`); }
  catch (e) { console.error(`建写作库失败：${base}\n${e.message}\n用 --vault 换一个文件夹`); process.exit(1); }
}
try { const l = linkSkills(base, path.join(APP, "skills")); if (l.linked.length) console.log(`内置技能已链进写作库：${l.linked.length} 个`); }
catch (e) { console.error(`内置技能没链上（不影响启动）：${e.message}`); }
// 从技能库装的第三方 skill（在数据目录里），换了写作库也要链过去
try { linkSkills(base, hub.managedDir(dataDir)); } catch (e) { console.error(`技能库的 skill 没链上：${e.message}`); }
// 公众号等凭证放在本机数据目录，skill 脚本从 CW_SECRETS_DIR 读
process.env.CW_SECRETS_DIR = process.env.CW_SECRETS_DIR || path.join(dataDir, "secrets");
const host = new Host({ base, dataDir });
if (host.settings.vault !== base) { host.settings.vault = base; host.saveSettings(); }
const WEB = path.join(__dirname, "web");

// ---------- 工具 ----------
class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const need = (cond, msg, code = 400) => { if (!cond) throw new HttpError(code, msg); };
const me = () => { const m = host.me(); need(m, "先选「我是谁」", 401); return m; };
const leader = () => { const m = me(); need(m.role === "leader", "只有负责人能做这件事", 403); return m; };
const DENY = { test: deniedPath };
function safeRel(rel) {
  const r = String(rel || "").replace(/^\/+/, "");
  const abs = path.resolve(base, r);
  need(abs.startsWith(base + path.sep) || abs === base, "路径不在写作库里", 403);
  const clean = path.relative(base, abs).split(path.sep).join("/");
  need(!DENY.test(clean), "这个文件不能通过工作台访问", 403);
  return { rel: clean, abs };
}
const TYPES = { ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".mov": "video/quicktime", ".pdf": "application/pdf", ".csv": "text/csv; charset=utf-8" };

// 谁能写这个文件：稿件里的看稿件权限；选题和资料谁都能加；其余（配置、账号、规范）只有负责人
function canWrite(rel, m) {
  const p = host.store.projects.find((x) => rel.startsWith(x.dir + "/"));
  if (p) return host.articles.canEdit(p, m);
  if (rel.startsWith("00_Topics/") || rel.startsWith("02_Research/")) return true;
  return m.role === "leader";
}

// ---------- 对话序列化 ----------
function chatKey(k) {
  const m = host.me();
  if (k === "@global" || !k) return `@global:${m?.id || "me"}`;
  return String(k);
}
function msgView(x) {
  return { quotes: x.quotes || [], pastes: x.pastes || [], live: x.live ? { tool: x.live.tool, path: x.live.path, text: x.live.text } : null, role: x.role, text: x.text || "", at: x.at || "", dur: x.dur || null, files: x.files || [], attach: x.attach || [], changes: x.changes || [], undo: x.undo || null, undone: !!x.undone, tools: (x.tools || []).slice(-80), model: x.model || "", startedAt: x.startedAt || null };
}
function chatView(key, viaFile) {
  const c = host.chat;
  const s = (viaFile && [...c.globalRuns].find((x) => x.file === viaFile)) || c.session(key);
  const { r, p, proj } = c.resolved(key);
  const ai = c.ai;
  const d0 = resolveAi(ai, proj, {});
  return {
    key, title: s.title || "", file: s.file, running: !!s.running, queued: s.queued ? { text: s.queued.text, attach: s.queued.attach } : null,
    pending: s.pending ? { tool: s.pending.tool, input: JSON.stringify(s.pending.input || {}).slice(0, 400) } : null,
    usage: s.usage || null, messages: s.messages.map(msgView),
    history: c.history(key).slice(0, 30).map((name) => { const fm = readFm(path.join(base, c.chatDir(key), name)); return { name, title: fm.title || name.replace(/\.md$/, ""), updated: fm.updated ? String(fm.updated) : "" }; }),
    model: { key: r.model.value, label: `${r.info.providerLabel} · ${r.info.name}`, from: r.model.from, provider: r.info.provider, effort: r.effort.value, effortFrom: r.effort.from, efforts: r.info.efforts, permission: r.permission.value, permissionFrom: r.permission.from, defaultLabel: `${d0.info.providerLabel} · ${d0.info.name}`, defaultFrom: d0.model.from },
    defaultAttach: p ? c.defaultAttach(p, c.resolved(key).proj) : [],
    readOnly: r.permission.from === "只读",
    // 稿件还没有自己的对话：首页里有提到这篇的对话，可以一键接过来
    suggestFrom: p && !s.messages.length && !c.history(key).length && !host.linkedRunFor(p.dir) ? host.suggestChat(p) : null,
    // 首页的 Agent 正在写这篇：稿件页直接看那段对话的实时进度
    linked: p && !s.messages.length ? (() => { const r = host.linkedRunFor(p.dir); return r ? { key: r.projectDir, file: r.file } : null; })() : null,
    // 首页对话正在写哪篇（给首页和右侧对话框显示「正在写《…》」）
    writing: !p && s._handoffDir ? { dir: s._handoffDir, title: host.store.projects.find((x) => x.dir === s._handoffDir)?.title || s._handoffDir.split("/").pop() } : null,
  };
}
function chatLive(key) {
  const s = host.chat.sessions.get(key);
  if (!s) return { key };
  const last = s.messages[s.messages.length - 1];
  return { key, n: s.messages.length, last: last ? msgView(last) : null, running: !!s.running, queued: s.queued ? { text: s.queued.text, attach: s.queued.attach } : null, pending: s.pending ? { tool: s.pending.tool, input: JSON.stringify(s.pending.input || {}).slice(0, 400) } : null, usage: s.usage || null };
}

// ---------- 事件推送（SSE） ----------
const clients = new Set();
function broadcast(event, data) { const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`; for (const res of clients) { try { res.write(line); } catch {} } }
host.on("changed", () => broadcast("changed", { at: Date.now() }));
host.on("toast", (d) => broadcast("toast", d));
host.on("models", () => broadcast("models", { at: Date.now() }));
host.on("open-article", (d) => broadcast("open-article", d));
host.on("article-linked", (d) => broadcast("article-linked", d));
const chatTimers = new Map();
host.on("chat", ({ key }) => {
  if (chatTimers.has(key)) return;
  chatTimers.set(key, setTimeout(() => { chatTimers.delete(key); broadcast("chat", chatLive(key)); }, 90));
});
setInterval(() => broadcast("ping", { t: Date.now() }), 25000);

// ---------- 资料库 ----------
function libraryItem(r) {
  return { dir: r.dir, name: r.name, files: r.files, status: r.status === "已提炼" ? "可用" : "整理中", rawStatus: r.status, pending: r.pending, latest: r.latest, created: r.created, usedBy: (r.usedBy || []).map((p) => ({ dir: p.dir, title: p.title })) };
}
function walkMd(rel, depth = 0, out = []) {
  for (const d of listDir(path.join(base, rel))) {
    if (out.length >= 120) break;
    const r = `${rel}/${d.name}`;
    if (d.isDirectory()) { if (depth < 3 && d.name !== "node_modules") walkMd(r, depth + 1, out); }
    else if (/\.(md|txt|html?)$/i.test(d.name)) out.push({ path: r, name: d.name, size: (() => { try { return fs.statSync(path.join(base, r)).size; } catch { return 0; } })(), t: mtime(path.join(base, r)) });
  }
  return out;
}
function countImages(rel) {
  let n = 0;
  const walk = (r, depth) => { for (const d of listDir(path.join(base, r))) { if (d.isDirectory()) { if (depth < 3) walk(`${r}/${d.name}`, depth + 1); } else if (/\.(png|jpe?g|webp|gif)$/i.test(d.name)) n++; } };
  walk(rel, 0);
  return n;
}
function writeUploads(destRel, files) {
  const out = [];
  fs.mkdirSync(path.join(base, destRel), { recursive: true });
  for (const f of asList(files)) {
    const name = String(f.name || "file").replace(/[\\/:*?"<>|]/g, "_");
    let rel = `${destRel}/${name}`, k = 1;
    const ext = path.extname(name), stem = name.slice(0, name.length - ext.length);
    while (exists(path.join(base, rel))) rel = `${destRel}/${stem}-${++k}${ext}`;
    fs.writeFileSync(path.join(base, rel), Buffer.from(String(f.data || ""), "base64"));
    out.push(rel);
  }
  return out;
}
function researchModule() { return host.config.modules.find((m) => m.id === "research"); }

// ---------- 路由 ----------
const R = {};
const route = (k, fn) => { R[k] = fn; };

route("GET /api/boot", () => {
  host.scan();
  const m = host.me();
  return { me: m, team: host.team.list(), needsSetup: !host.team.list().length, needsMe: !m, needsAccount: !host.store.accounts.length, clis: host.availableProviders(), accounts: host.store.accounts.map((a) => ({ id: a.id, name: a.name, styleReady: !/^generated:\s*false/m.test(readText(path.join(base, a.dir, "_style-guide.md")) || "generated: false") })), statuses: STATUSES, stages: STAGES.map((s) => ({ id: s.id, name: s.name })), vault: base, version: host.manifest.version, wordRule: host.wordRule(), wordRuleSet: !!host.config.settings.wordcount_rule, wordRules: WORD_RULES };
});
route("POST /api/setup", (q, b) => {
  need(!host.team.list().length, "团队已经建好了");
  const m = host.team.upsert({ name: b.name, role: "leader" });
  host.settings.me = m.id; host.saveSettings();
  broadcast("me", { id: m.id });
  return { ok: true, me: m };
});
route("POST /api/me", (q, b) => { const m = host.team.get(b.id); need(m, "没有这个成员"); host.settings.me = m.id; host.saveSettings(); broadcast("me", { id: m.id }); return { ok: true, me: m }; });

route("GET /api/home", () => { host.scan(); return host.articles.home(me()); });
// 首页发来的一句话是哪类事（新稿件 / 旧稿件 / 排期 / 选题 / 资料 / 团队 / 闲聊），本地判断，不调模型
// 拿不准时请快模型（Haiku）判断一次：不带工具、不读设置、不留会话，十几秒拿不到就用本地的判断
function askClassifier(prompt, parse = parseClassify, wait = 15000) {
  return new Promise((resolve) => {
    const { spawn } = require("child_process");
    const bin = expandHome(host.settings.cli?.claude || "~/.local/bin/claude");
    const env = { ...process.env, PATH: cliPath() };
    let out = "", done = false, proc;
    const finish = (v) => { if (done) return; done = true; clearTimeout(t); try { proc.kill(); } catch {} resolve(v); };
    const t = setTimeout(() => finish(null), wait);
    try { proc = spawnCli(bin, ["-p", prompt, "--model", "haiku", "--output-format", "json", "--tools", "", "--setting-sources", "", "--no-session-persistence"], { cwd: os.tmpdir(), env, stdio: ["ignore", "pipe", "ignore"] }); } catch { return finish(null); }
    proc.stdout.on("data", (d) => (out += d));
    proc.on("error", () => finish(null));
    proc.on("close", () => { let r = null; try { r = parse(JSON.parse(out).result); } catch { r = parse(out); } finish(r); });
  });
}

route("POST /api/route", async (q, b) => {
  host.scan(); const m = me();
  const projects = host.store.projects.filter((p) => !p.published).map((p) => ({ dir: p.dir, title: p.title }));
  // 输入框上选的账号也算信号（选了发哪个号，基本就是要写稿）
  const account = (String(b.context || "").match(/账号：[^\n]*?（(\w+)）/) || [])[1] || "";
  const accounts = host.store.accounts;
  let r = routeIntent(b.text, { projects, account, accounts });
  if (r.confidence === "low") {
    const ai = await askClassifier(classifyPrompt(b.text, { projects, account }));
    if (ai) {
      const base = routeIntent(b.text, { projects: [], account, accounts });
      if (ai.kind === "new") r = { ...(base.kind === "new" ? base : routeIntent(`写一篇 ${b.text}`, { projects: [], account, accounts })), kind: "new", title: base.title || ai.title || "", reason: ai.reason || base.reason };
      else if (ai.kind === "existing") { const p = matchProject(ai.project || "", projects) || matchProject(b.text, projects); r = p ? { kind: "existing", project: { dir: p.dir, title: p.title }, reason: ai.reason } : { kind: "chat" }; }
      else if (PAGES[ai.kind]) r = { kind: ai.kind, page: PAGES[ai.kind], reason: ai.reason };
      else r = { kind: "chat", reason: ai.reason };
      r.via = "model";
    }
  }
  // 话里没有明说标题：不拿开头几个字凑，弹窗打开后再请模型读懂这段话起标题（/api/route/title）
  if (r.kind === "new" && !guessTitle(b.text) && !(r.via === "model" && r.title)) { r.title = ""; r.titlePending = true; }
  if (r.kind === "existing") { const p = host.store.projects.find((x) => x.dir === r.project.dir); if (p) r.project = { ...r.project, ...host.articles.summary(p, m) }; }
  if (r.kind === "new") r.research = r.research.filter((x) => exists(path.join(base, x)));
  if (r.kind === "team" && m.role !== "leader") r.kind = "chat";
  return r;
});

route("POST /api/route/title", async (q, b) => {
  const r = await askClassifier(titlePrompt(b.text, { attach: (b.attach || []).map((x) => String(x).split("/").pop()) }), parseTitle, 25000);
  return { title: r?.title || "", reason: r?.reason || "", ok: !!r };
});

// 稿件
route("GET /api/articles", (q) => { host.scan(); return { items: host.articles.list(me(), { scope: q.scope || "all", account: q.account || "", includePublished: q.published === "1" }) }; });
route("GET /api/article", (q) => { host.scan(); return host.articles.detail(host.articles.find(q.dir), me()); });
route("POST /api/article/create", (q, b) => { host.scan(); return { ok: true, dir: host.articles.create(me(), b) }; });
route("POST /api/article/update", (q, b) => { host.scan(); return host.articles.update(me(), b.dir, b.patch || {}); });
route("POST /api/article/lock", (q, b) => { host.scan(); return host.articles.lockDraft(me(), b.dir, b.locked); });
route("POST /api/article/checks", (q, b) => { host.scan(true); return host.articles.gates(host.articles.find(b.dir)); });
route("POST /api/article/submit", (q, b) => { host.scan(true); return host.articles.submit(me(), b.dir); });
route("POST /api/article/comment", (q, b) => { host.scan(); return host.articles.addComment(me(), b.dir, b); });
route("POST /api/article/comment-update", (q, b) => { host.scan(); return host.articles.updateComment(me(), b.dir, b); });
route("POST /api/article/decide", (q, b) => { host.scan(); return host.articles.decide(me(), b.dir, b); });
route("POST /api/article/delete", (q, b) => { host.scan(); return host.articles.remove(me(), b.dir); });
route("POST /api/article/upload", (q, b) => {
  host.scan(); const m = me();
  const p = host.articles.find(b.dir);
  need(host.articles.canEdit(p, m), "这篇现在你不能改");
  const sub = b.sub === "brief" ? "_brief" : "_context/files";
  const files = writeUploads(`${p.dir}/${sub}`, b.files);
  host.store.logAction(p, sub === "_brief" ? "brief" : "context", `${m.name} 上传了 ${files.length} 个文件到 ${sub}`);
  host.dirty(true);
  return { ok: true, files };
});
route("GET /api/schedule", (q) => { host.scan(); me(); return host.articles.schedule(q.month); });
route("POST /api/run", (q, b) => {
  host.scan(); const m = me();
  const mod = host.config.modules.find((x) => x.id === b.module); need(mod, "没有这个模块");
  const p = b.dir ? host.articles.find(b.dir) : null;
  if (p) need(host.articles.canEdit(p, m), "这篇现在你不能改");
  const provider = mod.provider && mod.provider !== "none" ? mod.provider : "claude";
  const stamp = runStamp();
  const run = host.runner.start({ project: p, module: mod, provider, model: provider === mod.provider ? mod.model : "", prompt: buildPrompt(host.store, p, mod, b.extra || "", stamp), skill: resolveSkill(host.store, p, mod), stamp });
  need(run, "没能启动后台任务");
  return { ok: true, log: run.logRel };
});
route("GET /api/runs", (q) => { host.scan(); return { items: host.runner.recent(host.store, 40).filter((r) => !q.dir || r.projectDir === q.dir).map(({ proc, ...r }) => r) }; });

// 文件
route("GET /api/file", (q) => {
  const { rel, abs } = safeRel(q.path);
  if (!exists(abs)) return { path: rel, exists: false, content: "", mtime: 0, writable: canWrite(rel, me()) };
  need(fs.statSync(abs).size < 3e6, "文件太大，不能在这里打开");
  return { path: rel, exists: true, content: readText(abs), mtime: mtime(abs), writable: canWrite(rel, me()) };
});
route("PUT /api/file", (q, b) => {
  host.scan();
  const m = me();
  const { rel, abs } = safeRel(b.path);
  need(canWrite(rel, m), "这个文件现在你不能改", 403);
  const cur = mtime(abs);
  if (b.baseMtime != null && cur && Math.abs(cur - b.baseMtime) > 5 && !b.force) return { ok: false, conflict: true, mtime: cur, content: readText(abs) };
  try { host.history.beforeWrite(rel, "edit", !!b.force); } catch (e) { console.warn("[内容工作台] 存快照失败", e.message); }
  writeText(abs, String(b.content ?? ""));
  host.dirty();
  return { ok: true, mtime: mtime(abs) };
});
// 在 md 里粘贴 / 拖进图片：存到这个 md 同目录的 assets/，返回相对 md 的路径（和稿子里现有的 assets/xx.png 一个写法）
route("POST /api/paste-image", (q, b) => {
  host.scan(); const m = me();
  const { rel } = safeRel(b.path);
  need(/\.md$/i.test(rel), "只能往 md 里贴图");
  need(canWrite(rel, m), "这个文件现在你不能改", 403);
  const dir = rel.split("/").slice(0, -1).join("/");
  const d = new Date(), z = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
  const files = asList(b.files).slice(0, 20).map((f, i) => {
    const ext = (String(f.name || "").match(/\.(png|jpe?g|gif|webp|svg|bmp)$/i)?.[0] || ".png").toLowerCase();
    const base = String(f.name || "").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "");
    // 剪贴板截图没有像样的文件名（image.png），统一叫 paste-时间；拖进来的文件保留原名
    const name = !base || /^(image|粘贴-\d+)$/i.test(base) ? `paste-${stamp}${i ? `-${i + 1}` : ""}${ext}` : `${base}${ext}`;
    return { name, data: f.data };
  });
  need(files.length, "没有图片");
  const saved = writeUploads(`${dir ? dir + "/" : ""}assets`.replace(/^\//, ""), files);
  host.dirty();
  return { ok: true, files: saved.map((r) => r.slice(dir ? dir.length + 1 : 0)) };
});
// Obsidian 的 ![[图片]]、[[双链]] 只写文件名：按名字找到库里的文件
route("POST /api/resolve", (q, b) => {
  me();
  const out = {};
  for (const n of asList(b.names).slice(0, 300)) { const hit = host.findByName(n, b.from || ""); if (hit && !DENY.test(hit)) out[n] = hit; }
  return { map: out };
});
// 一个目录下的文件（稿件的「文件」面板、资料库）
route("GET /api/files", (q) => {
  me();
  const { rel } = safeRel(q.dir);
  const out = [];
  const walk = (r, depth) => {
    for (const d of listDir(path.join(base, r))) {
      if (out.length >= 400) return;
      const p = `${r}/${d.name}`;
      if (DENY.test(p)) continue;
      if (d.isDirectory()) { out.push({ path: p, name: d.name, dir: true, depth }); if (depth < 4) walk(p, depth + 1); }
      else { let size = 0; try { size = fs.statSync(path.join(base, p)).size; } catch {} out.push({ path: p, name: d.name, dir: false, depth, size, t: mtime(path.join(base, p)) }); }
    }
  };
  walk(rel, 0);
  return { dir: rel, items: out };
});
// 历史版本：列出、看某一版、恢复（恢复前先把现在的存一份，恢复也能退回去）
route("GET /api/history", (q) => { host.scan(); me(); const { rel } = safeRel(q.path); return { items: host.history.list(rel) }; });
route("GET /api/history/item", (q) => { host.scan(); me(); const { rel } = safeRel(q.path); const c = host.history.read(rel, String(q.id || "")); need(c != null, "这一版找不到了"); return { content: c }; });
route("POST /api/history/restore", (q, b) => {
  host.scan(); const m = me();
  const { rel, abs } = safeRel(b.path);
  need(canWrite(rel, m), "这个文件现在你不能改", 403);
  const c = host.history.read(rel, String(b.id || "")); need(c != null, "这一版找不到了");
  host.history.beforeWrite(rel, "restore", true);
  writeText(abs, c);
  const p = host.store.projects.find((x) => rel.startsWith(x.dir + "/"));
  if (p) host.store.logAction(p, "project", `${m.name} 把 ${rel.replace(p.dir + "/", "")} 恢复到了之前的一个版本`);
  host.dirty(true);
  return { ok: true, mtime: mtime(abs) };
});
// 字数：和公众号后台对一次。填后台显示的字数，挑出对得上的口径，负责人对上了就存成团队设置
route("POST /api/wordcount/calibrate", (q, b) => {
  host.scan(); const m = me();
  const { rel, abs } = safeRel(b.path); need(exists(abs), "文件不在了");
  const html = /\.html?$/i.test(rel);
  const c = countDoc(b.content != null ? String(b.content) : readText(abs), { html });
  const r = calibrate(c, b.backend); need(r, "填一下后台显示的字数");
  let saved = false;
  if (r.close && m.role === "leader") {
    const f = path.join(base, WB_DIR, "workbench.md");
    if (exists(f)) updateFm(f, { wordcount_rule: r.rule }); else writeText(f, joinFrontmatter({ wordcount_rule: r.rule }, "\n# 写作工作台配置\n"));
    saved = true; host.dirty(true);
    setTimeout(() => broadcast("me", {}), 300);
  }
  return { ...r, saved, label: WORD_RULES[r.rule]?.label, leader: m.role === "leader" };
});
route("POST /api/reveal", (q, b) => { const { abs } = safeRel(b.path); openExternal(abs, { reveal: true }); return { ok: true }; });

// 选题
route("GET /api/topics", () => {
  host.scan(); me();
  const st = host.store;
  const topics = st.topics.map((t) => ({ path: t.path, title: t.title, kind: t.kind, account: t.account, status: t.status, series: t.series, body: t.body.slice(0, 400), created: t.created, research: t.research, projects: t.projects, scores: t.scores, mtime: t.mtime }));
  const series = st.series.map((s) => ({ dir: s.dir, name: s.name, account: s.account, accountName: s.accountName, progress: s.progress, desc: s.desc }));
  const history = st.accounts.flatMap((a) => a.articles.slice(0, 12).map((x) => ({ account: a.id, accountName: a.name, title: x.title, reads: x.reads, time: x.time, form: x.form })));
  return { topics, series, history };
});
route("POST /api/topic/create", (q, b) => { host.scan(); const rel = host.articles.createTopic(me(), b); need(rel, "同名选题卡已经有了"); return { ok: true, path: rel }; });
route("POST /api/topic/update", (q, b) => {
  host.scan(); me();
  const { rel, abs } = safeRel(b.path); need(rel.startsWith("00_Topics/") && exists(abs), "不是选题卡");
  const patch = {};
  for (const k of ["title", "account", "series", "kind"]) if (b[k] !== undefined) patch[k] = b[k] || undefined;
  if (b.body !== undefined) { const { fm } = splitFrontmatter(readText(abs)); writeText(abs, joinFrontmatter({ ...fm, ...patch }, `\n${b.body}\n`)); }
  else updateFm(abs, patch);
  host.dirty(true);
  return { ok: true };
});
route("POST /api/topic/delete", (q, b) => {
  host.scan(); const m = me();
  for (const p of asList(b.paths)) {
    const { rel, abs } = safeRel(p); need(rel.startsWith("00_Topics/"), "不是选题卡");
    const fm = readFm(abs);
    need(m.role === "leader" || fm.created_by === m.id, "只能删自己记的选题卡", 403);
    host.trash(rel);
  }
  host.dirty(true);
  return { ok: true };
});
route("POST /api/topics/assign", (q, b) => { host.scan(); return { ok: true, dirs: host.articles.assignTopics(me(), b) }; });
route("POST /api/topics/series", (q, b) => {
  host.scan(); me();
  need(!b.series || host.store.series.some((s) => s.dir === b.series), "没有这个系列");
  for (const p of asList(b.paths)) { const { rel, abs } = safeRel(p); need(rel.startsWith("00_Topics/"), "不是选题卡"); updateFm(abs, { series: b.series || undefined }); }
  host.dirty(true);
  return { ok: true };
});
route("GET /api/series/item", (q) => {
  host.scan(); me();
  const s = host.store.seriesOf(q.dir); need(s, "没有这个系列");
  return { dir: s.dir, name: s.name, account: s.account, accountName: s.accountName, desc: s.desc, planPath: s.planPath, progress: s.progress, members: s.members.map((x) => ({ no: x.no, title: x.title, kind: x.kind, status: x.status, project: x.project?.dir, topic: x.topic?.path, file: x.file })) };
});

// 资料
route("GET /api/library", () => { host.scan(); me(); return { items: host.store.research.map(libraryItem) }; });
route("GET /api/library/item", (q) => {
  host.scan(); me();
  const r = host.store.research.find((x) => x.dir === q.dir); need(r, "没有这个资料库");
  const intro = r.index || r.readme || r.researchMd;
  const rmd = readText(path.join(base, r.dir, "research.md")) || "";
  const pendingLinks = rmd.split("\n").filter((l) => /^\s*-\s*\[ \].*https?:\/\//.test(l)).map((l) => { const m = l.match(/\[([^\]]*)\]\((https?:[^)]+)\)/); return m ? { title: m[1], url: m[2] } : { title: "", url: (l.match(/https?:\/\/\S+/) || [""])[0] }; });
  return { ...libraryItem(r), intro: intro ? { path: intro, content: (readText(path.join(base, intro)) || "").slice(0, 8000) } : null, mdFiles: walkMd(r.dir).sort((a, b) => b.t - a.t).slice(0, 80), images: countImages(r.dir), pendingLinks, doneLinks: r.done };
});
route("POST /api/library/create", (q, b) => {
  host.scan(); const m = me();
  const name = safeName(b.name); need(name, "要有名字");
  const dir = `${RESEARCH_DIR}/${name}`; need(!exists(path.join(base, dir)), "已经有同名资料库");
  const links = parseLinks(b.text || "");
  let body = `\n# ${name}\n\n${links.length ? "" : (b.text || "").trim() + "\n"}`;
  if (links.length) body = insertLinks(body, links.map((l) => linkLine(l)));
  writeText(path.join(base, dir, "research.md"), joinFrontmatter({ created: today(), created_by: m.id, origin: "工作台" }, body));
  host.dirty(true);
  return { ok: true, dir, links: links.length };
});
route("POST /api/library/add", (q, b) => {
  host.scan(); const m = me();
  const r = host.store.research.find((x) => x.dir === b.dir); need(r, "没有这个资料库");
  const f = path.join(base, r.dir, "research.md");
  const cur = readText(f) || joinFrontmatter({ created: today(), origin: "工作台" }, `\n# ${r.name}\n`);
  const have = existingUrls(cur);
  const links = parseLinks(b.text || "").filter((l) => !have.has(l.url));
  let added = 0, note = null, files = [];
  if (links.length) { writeText(f, insertLinks(cur, links.map((l) => linkLine(l)))); added = links.length; }
  else if (String(b.text || "").trim()) { note = `${r.dir}/notes/笔记-${runStamp()}.md`; writeText(path.join(base, note), `# 笔记 ${nowStamp()}\n\n${b.text.trim()}\n\n（${m.name} 记）\n`); }
  if (asList(b.files).length) { const rawDir = exists(path.join(base, r.dir, "raw")) || !listDir(path.join(base, r.dir)).some((d) => d.isFile() && d.name !== "research.md") ? `${r.dir}/raw` : r.dir; files = writeUploads(rawDir, b.files); }
  host.dirty(true);
  return { ok: true, added, note, files };
});
route("POST /api/library/ingest", (q, b) => {
  host.scan(); me();
  const r = host.store.research.find((x) => x.dir === b.dir); need(r, "没有这个资料库");
  const mod = researchModule(); need(mod, "没有调研模块");
  const provider = mod.provider && mod.provider !== "none" ? mod.provider : "claude";
  const extra = `资料库：${r.dir}。把 ${r.dir}/research.md 里「待入库」下面还没勾的链接（- [ ]）逐条下载入库：原文、图片、视频要点存进 ${r.dir}/raw/，完成一条把那行改成 - [x]。全部入库后在 ${r.dir}/00-索引.md 写一份索引（每篇一行：标题、来源、一句话要点）。`;
  const stamp = runStamp();
  const run = host.runner.start({ project: null, module: mod, provider, model: provider === mod.provider ? mod.model : "", prompt: buildPrompt(host.store, null, mod, extra, stamp), skill: resolveSkill(host.store, null, mod), stamp });
  need(run, "没能启动后台任务");
  return { ok: true, log: run.logRel };
});

// 团队
route("GET /api/team", () => { host.scan(); me(); return host.articles.teamStatus(host.me()); });
route("POST /api/team/member", (q, b) => { leader(); const member = host.team.upsert(b); broadcast("me", {}); return { ok: true, member }; });
route("POST /api/team/remove", (q, b) => { const m = leader(); need(b.id !== m.id, "不能删自己"); host.team.remove(b.id); return { ok: true }; });

// 设置
route("GET /api/settings", () => {
  host.scan(); const m = me();
  const ai = host.aiConfig();
  return {
    me: m, vault: base, dataDir,
    modules: host.config.modules.filter((x) => !x.hidden).map((x) => ({ id: x.id, name: x.name, stage: STAGES.find((s) => s.modules.includes(x.id))?.name || "", skill: x.skill || "", provider: x.provider, model: x.model, mode: x.mode, task: x.task || "" })),
    skills: host.store.installedSkills(), models: allModels(ai), ai: { default: ai.default, instructions: ai.instructions || "" }, permissions: PERMISSIONS, efforts: EFFORT_LABEL,
    cli: host.settings.cli, layoutSkills: LAYOUT_SKILLS,
    relay: (({ url, hasToken, ready }) => ({ url, hasToken, ready }))(host.store.relayConfig()),
    accounts: host.store.accounts.map((a) => ({ id: a.id, name: a.name, audience: a.audience || "", positioning: a.positioning || "", aliases: a.aliases || [], checks: a.checks || [],
      wechatAlias: a.wechatAlias, wechatAuthor: a.wechatAuthor, wechatAppId: a.wechatAppId, wechatReady: a.wechatReady, refs: referenceCount(base, a.id), materials: materialCounts(base, a.id), styleReady: a.files?.style && !/^generated:\s*false/m.test(readText(path.join(base, a.dir, "_style-guide.md")) || ""),
      layout: a.layout, ...host.store.accountRules(a.id) })),
  };
});
route("POST /api/settings/module", (q, b) => {
  leader();
  const def = DEFAULT_MODULES.find((x) => x.id === b.id);
  const cur = host.config.modules.find((x) => x.id === b.id); need(cur, "没有这个模块");
  const f = path.join(base, WB_DIR, "modules", `${b.id}.md`);
  const patch = {};
  for (const k of ["skill", "provider", "model", "task"]) if (b.patch?.[k] !== undefined) patch[k] = b.patch[k];
  if (!exists(f)) { const { desc, ...fm } = def || cur; writeText(f, joinFrontmatter({ ...fm, ...patch }, `\n# ${cur.name}\n`)); }
  else updateFm(f, patch);
  host.dirty(true);
  return { ok: true };
});
route("POST /api/settings/ai", (q, b) => { leader(); const ai = loadAi(base); if (!ai.exists) ai.default = { ...host.aiConfig().default }; if (b.default) ai.default = { ...ai.default, ...b.default }; if (b.instructions !== undefined) ai.instructions = b.instructions; saveAi(base, ai); return { ok: true }; });
// 发布中转：每台电脑自己填（存本机 secrets/wechat.env），不分负责人和作者
route("POST /api/settings/relay", (q, b) => {
  me();
  const url = String(b.url || "").trim();
  need(!url || /^https?:\/\/[^\s/]+/i.test(url), "地址要以 https:// 开头");
  host.store.setRelay(url, b.token || "");
  host.scan(true);
  return { ok: true, relay: (({ url, hasToken, ready }) => ({ url, hasToken, ready }))(host.store.relayConfig()) };
});
// 用填好的地址和令牌问一下中转服务器：令牌对不对、能发哪些号、每个号的白名单通不通
route("POST /api/settings/relay/test", async () => {
  me();
  const r = host.store.relayConfig();
  need(r.ready, "先填中转地址和令牌");
  const call = async (p) => {
    const res = await fetch(r.url + p, { headers: { Authorization: `Bearer ${r.token()}` }, signal: AbortSignal.timeout(20000) });
    const data = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
    return data;
  };
  let info;
  try { info = await call("/v1/me"); } catch (e) { return { ok: false, error: `连不上中转服务器：${e.cause?.code || e.message}` }; }
  if (!info.success) return { ok: false, error: info.error || "中转服务器拒绝了" };
  const accounts = await Promise.all((info.accounts || []).map(async (a) => {
    const c = await call(`/v1/accounts/${encodeURIComponent(a.alias)}/check`).catch((e) => ({ success: false, error: e.message }));
    return { ...a, ok: !!c.success, error: c.success ? "" : c.hint || c.error || "" };
  }));
  const local = host.store.accounts.map((a) => ({ id: a.id, name: a.name, alias: String(a.wechatAlias || a.id).toUpperCase().replace(/[^A-Z0-9]/g, "_") }));
  return { ok: true, user: info.user, ip: info.ip, accounts, missing: local.filter((l) => !accounts.some((a) => a.alias === l.alias)) };
});
route("POST /api/settings/cli", (q, b) => { me(); host.settings.cli = { ...host.settings.cli, ...(b.cli || {}) }; host.saveSettings(); return { ok: true }; });
// ---------- 首次启动和账号 ----------
// 本机装了哪些命令行、版本号（第一次打开时给负责人看）
route("GET /api/setup/clis", async () => {
  const items = [["claude", "Claude Code", "claude"], ["codex", "Codex", "codex"], ["antigravity", "Antigravity（Gemini）", "agy"]];
  const ver = (bin) => new Promise((resolve) => {
    let out = "", proc;
    try { proc = spawnCli(bin, ["--version"], { env: { ...process.env, PATH: cliPath() }, stdio: ["ignore", "pipe", "ignore"] }); } catch { return resolve(""); }
    const t = setTimeout(() => { try { proc.kill(); } catch {} resolve(""); }, 8000);
    proc.stdout.on("data", (d) => (out += d));
    proc.on("error", () => { clearTimeout(t); resolve(""); });
    proc.on("close", () => { clearTimeout(t); resolve(out.trim().split("\n")[0].slice(0, 80)); });
  });
  const avail = host.availableProviders();
  return { items: await Promise.all(items.map(async ([k, label, cmd]) => {
    const bin = host.settings.cli?.[k] || cmd;
    const found = avail.includes(k);
    return { key: k, label, bin, found, version: found ? await ver(bin) : "" };
  })) };
});

function afterAccountChange() {
  host.dirty(true); host.scan(true);
  updateAccountMap(base, host.store.accounts);
}
function saveWechat(id, b) {
  if (!b.app_id && !b.app_secret) return;
  const acc = host.store.account(id);
  host.store.setWechatCred(acc?.wechatAlias || b.wechat_alias || id, acc?.name || b.name || id, b.app_id ?? null, b.app_secret || "");
}
route("POST /api/account/create", (q, b) => {
  leader();
  const r = createAccount(base, b);
  saveWechat(r.id, b);
  afterAccountChange();
  return { ok: true, ...r };
});
route("POST /api/account/update", (q, b) => {
  leader();
  need(validAccountId(b.id) && host.store.account(b.id), "没有这个账号");
  updateAccount(base, b.id, b);
  saveWechat(b.id, b);
  afterAccountChange();
  return { ok: true };
});
// 蒸馏人设的素材：自己写过的文章（kind=own）或喜欢的作者的文章（kind=inspiration + author），文件读成文本传过来，也可以直接粘贴
route("POST /api/account/reference", (q, b) => {
  leader();
  const acc = host.store.account(b.account); need(acc, "没有这个账号");
  const saved = saveMaterials(base, acc.dir, { kind: b.kind === "inspiration" ? "inspiration" : "own", author: b.author, files: asList(b.files), text: b.text });
  need(saved.length, "没有内容");
  host.dirty(true);
  return { ok: true, saved, refs: referenceCount(base, acc.id), ...materialCounts(base, acc.id) };
});
// 一批链接当素材：记进 _links.md，后台让 Agent 用 skill 抓成 Markdown；distill=true 抓完接着蒸馏
route("POST /api/account/links", (q, b) => {
  leader();
  const acc = host.store.account(b.account); need(acc, "没有这个账号");
  const kind = b.kind === "inspiration" ? "inspiration" : "own";
  if (kind === "inspiration") need(String(b.author || "").trim(), "先写上作者名");
  const links = extractLinks(b.text); need(links.length, "没找到链接");
  const dirRel = materialDir(acc.dir, kind, b.author);
  const queue = saveLinkQueue(base, dirRel, links);
  const [provider, ...rest] = String(host.aiConfig().default?.model || "claude/opus").split("/");
  const module = { id: "fetch-materials", name: `抓取素材链接（${acc.name}）` };
  const stamp = runStamp();
  const receipt = `${runsDir(null)}/${stamp}-${module.id}.receipt.md`;
  let prompt = linkPrompt({ dirRel, kind, links, queueRel: queue.file });
  if (b.distill) {
    // 抓完以后素材会多出这一批：按「抓完后的数量」写蒸馏要求，实际以目录里的文件为准
    const c = materialCounts(base, acc.id), name = dirRel.split("/").pop();
    const after = kind === "own" ? { ...c, own: c.own + links.length }
      : { ...c, inspiration: c.inspiration + links.length, authors: [...c.authors.filter((a) => a.name !== name), { name, count: (c.authors.find((a) => a.name === name)?.count || 0) + links.length }] };
    prompt += "\n\n## 抓完以后接着做\n\n" + stylePrompt(acc, after, receipt) + "\n（素材数量以抓完后目录里的实际文件为准，没抓到的不算。）";
  } else prompt += `\n\n做完写一份回执到 ${receipt}，frontmatter 有 module: ${module.id}、status（done/partial/failed）、outputs（新存的文件）、needs_user（没抓到、需要用户自己处理的链接），正文一两句总结。`;
  const run = host.runner.start({ project: null, module, provider, model: rest.join("/"), prompt, skill: "bggg-creator-research", stamp });
  need(run, "没启动起来，看一眼「设置 → 我 → 本机命令行」");
  host.dirty(true);
  return { ok: true, links: links.length, added: queue.added, queue: queue.file, run: run.id };
});
// 生成风格指南：后台跑 init-account skill，自己的文章定口吻，喜欢的作者只学写法
route("POST /api/account/style", (q, b) => {
  leader();
  const acc = host.store.account(b.account); need(acc, "没有这个账号");
  const counts = materialCounts(base, acc.id);
  need(counts.own + counts.inspiration > 0, "先放几篇自己写过的文章，或者喜欢的作者的文章");
  const [provider, ...rest] = String(host.aiConfig().default?.model || "claude/opus").split("/");
  const model = rest.join("/");
  const module = { id: "init-account", name: `蒸馏人设和风格（${acc.name}）` };
  const stamp = runStamp();
  const prompt = stylePrompt(acc, counts, `${runsDir(null)}/${stamp}-${module.id}.receipt.md`);
  const run = host.runner.start({ project: null, module, provider, model, prompt, skill: "init-account", stamp });
  need(run, "没启动起来，看一眼「设置 → 我 → 本机命令行」");
  return { ok: true, run: run.id };
});

// ---------- 技能库：本机扫描、精选目录、按需安装、检查更新 ----------
const BUNDLED = path.join(APP, "skills");
let hubBusy = Promise.resolve();
const hubLock = (fn) => { const p = hubBusy.then(fn, fn); hubBusy = p.catch(() => {}); return p; };
const skillsChanged = () => { host.store._skillCache?.clear?.(); host.settings.capCache = {}; host.saveSettings(); host.dirty(true); };
route("GET /api/skills/hub", () => {
  me();
  const catalog = hub.loadCatalog(APP, dataDir);
  return { catalog, local: hub.scanLocal({ base, appSkills: BUNDLED, managed: hub.managedDir(dataDir), catalog }), managed: hub.listManaged(dataDir).map((s) => ({ name: s.name, ...s.source })) };
});
route("POST /api/skills/catalog/refresh", async () => { leader(); const c = await hub.refreshCatalog(dataDir); return { ok: true, updated: c.updated, count: c.items.length }; });
route("POST /api/skills/inspect", (q, b) => { leader(); need(hub.validRepo(b.repo), "仓库要写成 owner/name"); return hubLock(() => hub.inspectRepo(dataDir, b.repo)); });
route("POST /api/skills/install", (q, b) => {
  // skill 在仓库根目录时 path 是空字符串，不能用 asList（会把空字符串当成没选）
  const paths = (Array.isArray(b.paths) ? b.paths : b.paths == null ? [] : [b.paths]).filter((p) => p != null).map(String);
  leader(); need(hub.validRepo(b.repo), "仓库要写成 owner/name"); need(paths.length, "选一个要装的 skill");
  return hubLock(async () => { const done = await hub.installSkills({ dataDir, base, repo: b.repo, paths, reserved: (n) => exists(path.join(BUNDLED, n)) }); skillsChanged(); return { ok: true, installed: done }; });
});
route("POST /api/skills/check", (q, b) => { me(); return hubLock(async () => ({ items: await hub.checkUpdates(dataDir, asList(b.names)) })); });
route("POST /api/skills/update", (q, b) => { leader(); return hubLock(async () => { const r = await hub.updateSkill({ dataDir, base, name: String(b.name || "") }); skillsChanged(); return { ok: true, ...r }; }); });
route("POST /api/skills/remove", (q, b) => { leader(); const r = hub.removeSkill({ dataDir, base, name: String(b.name || "") }); skillsChanged(); return { ok: true, ...r }; });
// 本机自己装的 skill（不是从技能库装的）和上游对比，看有没有改动或新版本
route("POST /api/skills/compare", (q, b) => {
  me();
  const catalog = hub.loadCatalog(APP, dataDir);
  const s = hub.scanLocal({ base, appSkills: BUNDLED, managed: hub.managedDir(dataDir), catalog }).find((x) => x.name === b.name);
  need(s, "本机没有这个 skill"); need(s.catalogRepo, "精选目录里找不到它来自哪个仓库");
  return hubLock(() => hub.compareWithUpstream({ dataDir, localDir: s.real, repo: s.catalogRepo, name: s.name }));
});

route("POST /api/settings/layout", (q, b) => {
  leader();
  const acc = host.store.account(b.account); need(acc, "没有这个账号");
  const f = path.join(base, acc.dir, "_layout.md");
  if (!exists(f)) writeText(f, joinFrontmatter({ skill: b.skill || LAYOUT_SKILLS[0], theme: b.theme || "" }, `\n# ${acc.name} 排版配置\n`));
  else updateFm(f, { skill: b.skill || undefined, theme: b.theme ?? undefined });
  host.dirty(true);
  return { ok: true };
});
route("POST /api/rules", (q, b) => {
  leader();
  const { inbox } = host.store.accountRules(b.account);
  if (b.action === "remove") host.store.removeRule(b.account, b.rule);
  else { const it = inbox.find((x) => x.raw === b.raw); need(it, "这条提案不在了"); if (b.action === "accept") host.store.acceptRule(b.account, { ...it, rule: b.rule || it.rule }); else host.store.dropRule(b.account, it); }
  host.dirty(true);
  return { ok: true };
});

// 对话
route("GET /api/chat", (q) => { host.scan(); me(); return chatView(chatKey(q.key), q.file || ""); });
route("GET /api/models", () => { const ai = host.aiConfig(); return { models: allModels(ai), permissions: PERMISSIONS, efforts: { ...EFFORT_LABEL, ultra: "Ultra" }, status: host.models.status(), defaults: ai.default }; });
route("POST /api/models/refresh", async () => { await host.models.refreshAll(); return { ok: true, status: host.models.status() }; });
route("GET /api/chat/caps", (q) => { const c = host.caps.get(q.provider || "claude"); return { items: (c.items || []).map((x) => ({ name: x.name, desc: x.desc, group: x.group, kind: x.kind })), note: c.note || "" }; });
route("POST /api/chat/send", (q, b) => {
  host.scan(); const m = me();
  const key = chatKey(b.key);
  let text = String(b.text || ""), display = b.display || "", opts = { context: b.context || "", display };
  const said = text;
  // 引用：作者在稿子里选中挂上来的几段，原文和位置给模型，气泡里单独显示
  const qs = asList(b.quotes).filter((x) => x && x.text && x.path).slice(0, 12).map((x) => ({ path: safeRel(x.path).rel, a: Number(x.a) || null, b: Number(x.b) || null, text: String(x.text).slice(0, 6000) }));
  if (qs.length) {
    opts.quotes = qs;
    if (!display) opts.display = text;
    const where = (x) => `${x.path}${x.a ? ` 第 ${x.a}${x.b && x.b !== x.a ? `-${x.b}` : ""} 行` : "（选中的一段）"}`;
    text = `${text}\n\n作者引用了下面 ${qs.length} 段。只改这几段，其余内容不要动；改完逐段说明改了什么：\n\n${qs.map((x, i) => `【引用 ${i + 1}】${where(x)}\n${x.text.split("\n").map((l) => `> ${l}`).join("\n")}`).join("\n\n")}`;
  }
  // 粘贴的长文字：气泡里显示成卡片，原文整段接在消息后面给模型
  const ps = asList(b.pastes).filter((x) => x && String(x.text || "").trim()).slice(0, 8).map((x) => ({ text: String(x.text).slice(0, 200000) }));
  if (ps.length) {
    opts.pastes = ps;
    if (!opts.display) opts.display = said;
    text = `${text}\n\n作者粘贴了 ${ps.length} 段文字，原文如下：\n\n${ps.map((x, i) => `【粘贴 ${i + 1}】\n<<<\n${x.text}\n>>>`).join("\n\n")}`;
  }
  const p = host.chat.project(key);
  if (b.module) {
    need(p, "模块只能在稿件里用");
    const mod = host.config.modules.find((x) => x.id === b.module); need(mod, "没有这个模块");
    need(host.articles.canEdit(p, m), "这篇现在你不能改");
    if (b.module === "draft" && text.trim()) host.store.addNote(p, "draft", text.trim());
    opts.display = display || `「${mod.name}」${text.trim() ? "：" + text.trim() : ""}`;
    text = buildPrompt(host.store, p, mod, text.trim() ? `作者这次的要求：${text.trim()}` : "", runStamp());
    if (mod.provider && mod.provider !== "none") { opts.model = `${mod.provider}/${mod.model}`; opts.from = mod.name; }
  }
  need(text.trim(), "说点什么");
  if (b.fresh) host.chat.newChat(key, { force: true });
  // 从首页转进稿件：首页输入框上选的模型 / 推理强度 / 权限跟着带过去（稿件自己手动选过的不覆盖）
  if (b.inherit) {
    const src = host.chat.session(chatKey(b.inherit)).over || {}, dst = host.chat.session(key);
    let changed = false;
    for (const k of ["model", "effort", "permission"]) if (src[k] && !dst.over[k]) { dst.over[k] = src[k]; changed = true; }
    if (changed && src.model && dst.over.model === src.model) dst.overFrom = { model: "首页选的" };
  }
  host.chat.send(key, text, asList(b.attach), opts);
  return { ok: true, key };
});
route("POST /api/chat/adopt", (q, b) => {
  host.scan(); const m = me();
  const key = chatKey(b.key);
  const p = host.chat.project(key); need(p, "只能接到稿件里");
  const { rel } = safeRel(b.from); need(rel.startsWith(`${WB_DIR}/_chat/`), "只能接首页的对话");
  const r = host.chat.adopt(key, rel);
  for (const [k, gs] of host.chat.sessions) if (k.startsWith("@global") && gs.file === rel && !gs.running) host.chat.newChat(k);
  if (!p.fm?.from_chat) host.articles.writeFm(p, { from_chat: rel }, `${m.name} 把首页的对话接到了这篇`);
  return chatView(key);
});
route("POST /api/chat/stop", (q, b) => { host.chat.stop(chatKey(b.key)); return { ok: true }; });
route("POST /api/chat/new", (q, b) => { host.chat.newChat(chatKey(b.key), { force: !!b.force }); return chatView(chatKey(b.key)); });
route("POST /api/chat/open", (q, b) => { host.chat.open(chatKey(b.key), b.name); return chatView(chatKey(b.key)); });
route("POST /api/chat/answer", (q, b) => { host.chat.answer(chatKey(b.key), b.how); return { ok: true }; });
route("POST /api/chat/queue", (q, b) => {
  const key = chatKey(b.key), s = host.chat.session(key);
  if (b.action === "now") host.chat.sendQueued(key, true);
  else if (b.action === "drop") { s.queued = null; host.chat.notify(key); }
  return { ok: true };
});
route("POST /api/chat/over", (q, b) => {
  const key = chatKey(b.key), s = host.chat.session(key);
  for (const k of ["model", "effort", "permission"]) if (b[k] !== undefined) { if (b[k]) s.over[k] = b[k]; else delete s.over[k]; }
  if (s.file) host.chat.save(s);
  return chatView(key);
});
route("POST /api/chat/undo", async (q, b) => {
  host.scan(); me();
  const key = chatKey(b.key), s = host.chat.session(key);
  const msg = s.messages[b.index]; need(msg?.undo, "这一步没有改动记录");
  const { rec, conflicts } = host.chat.undoPlan(key, msg);
  if (conflicts.length && !b.force) return { ok: false, conflicts };
  await host.chat.undo(key, msg, rec);
  return { ok: true };
});
route("POST /api/chat/upload", async (q, b) => {
  host.scan(); me();
  const key = chatKey(b.key);
  const items = asList(b.files).map((f) => ({ name: f.name, data: Buffer.from(String(f.data || ""), "base64") }));
  const r = await host.chat.importFiles(key, items);
  host.dirty();
  return { ok: true, files: r.files };
});

// ---------- HTTP ----------
function readBody(req, limit = 80 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, "上传太大（上限 80MB）")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { const t = Buffer.concat(chunks).toString("utf8"); if (!t) return resolve({}); try { resolve(JSON.parse(t)); } catch { reject(new HttpError(400, "请求不是 JSON")); } });
    req.on("error", reject);
  });
}
function sendJson(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); }
function sendFile(res, abs, extraHeaders = {}, req = null) {
  if (!exists(abs) || isDir(abs)) { res.writeHead(404); return res.end("not found"); }
  const head = { "Content-Type": TYPES[path.extname(abs).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache", "Accept-Ranges": "bytes", ...extraHeaders };
  // 视频要支持 Range，才能拖进度条（Safari 没有 Range 直接放不了）
  const size = fs.statSync(abs).size;
  const m = req?.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && size > 0) {
    let start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (start > end || start >= size) { res.writeHead(416, { "Content-Range": `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    return fs.createReadStream(abs, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, "Content-Length": size });
  fs.createReadStream(abs).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const p = decodeURIComponent(url.pathname);
  const token = host.settings.token;
  try {
    if (p.startsWith("/mcp/")) return host.mcp.handle(req, res);
    if (p === "/" || p === "/index.html") {
      const html = (readText(path.join(WEB, "index.html")) || "").replace("__CW_TOKEN__", token);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(html);
    }
    if (p.startsWith("/assets/")) return sendFile(res, path.join(WEB, path.basename(p)));
    // 库里的文件：/raw/{token}/{库内路径}，HTML 里相对路径的图片也能加载
    if (p.startsWith("/raw/")) {
      const [, , t, ...rest] = p.split("/");
      if (t !== token) { res.writeHead(403); return res.end("forbidden"); }
      const { abs } = safeRel(rest.join("/"));
      return sendFile(res, abs, { "Content-Security-Policy": "script-src 'none'; frame-ancestors 'self'" }, req);
    }
    if (p === "/api/events") {
      if (url.searchParams.get("t") !== token) { res.writeHead(403); return res.end(); }
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      res.write(`event: hello\ndata: {}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (p.startsWith("/api/")) {
      if (req.headers["x-cw-token"] !== token) return sendJson(res, 403, { error: "缺少令牌，请从工作台页面打开" });
      const fn = R[`${req.method} ${p}`];
      if (!fn) return sendJson(res, 404, { error: `没有这个接口：${req.method} ${p}` });
      const q = Object.fromEntries(url.searchParams);
      const body = req.method === "GET" ? {} : await readBody(req);
      const out = await fn(q, body);
      return sendJson(res, 200, out ?? { ok: true });
    }
    res.writeHead(404); res.end("not found");
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    sendJson(res, e.code && e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.message || String(e) });
  }
});

const want = Number(arg("port") || process.env.CW_PORT || host.settings.port || 4870);
const listen = (port, left) => {
  server.once("error", (e) => { if (e.code === "EADDRINUSE" && left > 0) listen(port + 1, left - 1); else { console.error(e); process.exit(1); } });
  server.listen(port, "127.0.0.1", () => {
    host.mcp.port = port;
    const u = `http://127.0.0.1:${port}/`;
    console.log(`内容工作台已启动：${u}\n写作库：${base}\n本机设置：${host.settingsFile}`);
    if (!argv.includes("--no-open")) openExternal(u);
  });
};
listen(want, 10);

const shutdown = () => { for (const s of host.chat.sessions.values()) if (s.proc) s.proc.kill("SIGTERM"); for (const r of host.runner.running) if (r.proc && r.status === "running") r.proc.kill("SIGTERM"); process.exit(0); };
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
