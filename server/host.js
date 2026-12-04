// 宿主：替代原来的 Obsidian 插件对象。核心模块（data / chat / runner / mcp）都通过它拿配置、设置和事件。
import { EventEmitter } from "events";
import { fs, path, os, exists, readText, writeText, findCli } from "./core/util";

const listDirRaw = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return []; } };
import { loadConfig, adaptModules, WB_DIR } from "./core/config";
import { Store } from "./core/data";
import { Runner, DEFAULT_CLI } from "./core/runner";
import { ChatManager } from "./core/chat";
import { McpServer } from "./core/mcp";
import { Capabilities } from "./core/capabilities";
import { Team } from "./core/team";
import { Articles } from "./articles";
import { Harness } from "./harness";
import { TEAM_TOOLS, callTeam } from "./mcp-team";
import { ModelCatalog } from "./models";
import { History } from "./history";
import { loadAi } from "./core/ai";

const WATCH = /^(00_Topics|00_Dashboard\/_workbench|01_Accounts|02_Research|03_Resources)\//;

export class Host extends EventEmitter {
  constructor({ base, dataDir }) {
    super();
    this.setMaxListeners(50);
    this.base = base;
    this.dataDir = dataDir;
    this.manifest = { version: "2.0.0" };
    this.settingsFile = path.join(dataDir, "local.json");
    let saved = {};
    try { saved = JSON.parse(readText(this.settingsFile) || "{}"); } catch {}
    this.settings = { cli: { ...DEFAULT_CLI }, mcpToken: "", token: "", me: "", ...saved };
    this.settings.cli = { ...DEFAULT_CLI, ...(saved.cli || {}) };
    const rnd = () => require("crypto").randomBytes(12).toString("hex");
    if (!this.settings.mcpToken) this.settings.mcpToken = rnd();
    if (!this.settings.token) this.settings.token = rnd();
    this.saveSettings();
    this.reloadConfig();
    this.team = new Team(this);
    this.store = new Store(this);
    this.runner = new Runner(this);
    this.chat = new ChatManager(this);
    this.caps = new Capabilities(this);
    this.mcp = new McpServer(this);
    this.articles = new Articles(this);
    this.harness = new Harness(this);
    this.extraTools = TEAM_TOOLS;
    this.history = new History(this);
    this.models = new ModelCatalog(this);
    this.models.start();
    this._dirty = true;
    this.watch();
  }

  saveSettings() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    writeText(this.settingsFile, JSON.stringify(this.settings, null, 2));
    try { fs.chmodSync(this.settingsFile, 0o600); } catch {}
  }

  reloadConfig() { this.config = loadConfig(this.base); adaptModules(this.config.modules, this.availableProviders()); }

  // 这台电脑上装了哪些命令行（按优先顺序）。设置里填的路径存在，或者 PATH 里找得到，就算装了
  availableProviders() {
    const has = (k, name) => { const v = this.settings.cli?.[k]; return !!v && ((path.isAbsolute(v) && exists(v)) || !!findCli(v.replace(/\.(cmd|exe)$/i, "")) || !!findCli(name)); };
    return [["claude", "claude"], ["codex", "codex"], ["antigravity", "agy"]].filter(([k, n]) => has(k, n)).map(([k]) => k);
  }

  // 扫描有缓存：文件变了才重扫
  scan(force = false) {
    if (force || this._dirty || !this._scanned) {
      this.reloadConfig();
      this.store.scan();
      this._dirty = false;
      this._scanned = Date.now();
    }
    return this.store;
  }

  dirty(now = false) {
    this._dirty = true;
    clearTimeout(this._ct);
    this._ct = setTimeout(() => this.emit("changed"), now ? 50 : 600);
    if (this.chat?.globalRuns?.size) { clearTimeout(this._lt); this._lt = setTimeout(() => this.checkLinks(), 1200); }
  }

  // 首页的 Agent 跑到一半建了稿件：不等这一轮结束，马上把这段对话和稿件关联起来，告诉页面
  checkLinks() {
    const runs = [...(this.chat?.globalRuns || [])].filter((s) => s.running && s._beforeDirs && !s._handoffDir);
    if (!runs.length) return;
    this.scan(true);
    for (const s of runs) {
      const p = this.store.projects.find((x) => !x.published && !s._beforeDirs.has(x.dir) && x.hasProjectMd);
      if (p) this.linkRun(s, p.dir);
    }
  }

  linkRun(s, dir) {
    if (s._handoffDir) return;
    s._handoffDir = dir;
    this.scan(true);
    const p = this.store.projects.find((x) => x.dir === dir);
    this.emit("article-linked", { dir, title: p?.title || dir.split("/").pop(), key: s.projectDir });
    this.chat.notify(s.projectDir);
  }

  // 正在写这篇的首页对话（还没交接过来）
  linkedRunFor(dir) {
    return [...(this.chat?.globalRuns || [])].find((s) => s.running && s._handoffDir === dir) || null;
  }

  refreshViews() { this.dirty(); }

  watch() {
    try {
      this.watcher = fs.watch(this.base, { recursive: true }, (_ev, file) => {
        const rel = String(file || "").split(path.sep).join("/");
        if (!WATCH.test(rel) || /\/_chat\/|\.DS_Store$|\/\./.test(rel)) return;
        this.dirty();
      });
    } catch (e) { console.warn("[内容工作台] 监测文件变动失败，改成每 20 秒重扫", e.message); setInterval(() => this.dirty(), 20000); }
  }

  me() { return this.team.get(this.settings.me) || null; }

  // 字数口径：团队设置，存在 00_Dashboard/_workbench/workbench.md 的 wordcount_rule，作者在页面上和后台对一次就定下来
  wordRule() { return this.config.settings.wordcount_rule || "wechat"; }

  // AI 配置 = ai.md（默认值、团队说明）+ 命令行实时报的模型清单
  aiConfig() {
    const ai = loadAi(this.base);
    for (const p of Object.keys(ai.providers)) {
      const live = this.models.items(p);
      if (live.length) ai.providers[p] = { ...ai.providers[p], models: live, live: true };
    }
    if (ai.providers.antigravity) ai.providers.antigravity.label = "Antigravity";
    // 还没在设置里改过对话默认模型，而默认那家这台电脑上没装：换成装了的
    const avail = this.availableProviders(), prov = String(ai.default?.model || "").split("/")[0];
    if (!ai.exists && avail.length && prov && !avail.includes(prov)) {
      const p = avail[0], m = ai.providers[p]?.models?.[0];
      ai.default = { ...ai.default, model: `${p}/${typeof m === "object" ? m.id : m || ""}` };
    }
    return ai;
  }

  notify(text) { this.emit("toast", { text: String(text) }); }

  // 删除一律进库里的 .trash/（Obsidian 也认这个回收站），不真删
  trash(rel) {
    const src = path.join(this.base, rel);
    if (!exists(src)) return;
    const dir = path.join(this.base, ".trash");
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    fs.renameSync(src, path.join(dir, `${stamp}-${path.basename(rel)}`));
  }

  // 不是自己在写的稿件、或正在审：对话只读
  forcedPermission(key, p) {
    if (!p) return null;
    const me = this.me();
    return this.articles.canEdit(p, me) ? null : { value: "plan", from: "只读" };
  }

  // Antigravity 的全局 MCP 配置里登记了 workbench 转接没有（见 server/mcp-bridge.js）；文件变了才重读
  agyBridgeReady() {
    const f = path.join(os.homedir(), ".gemini/config/mcp_config.json");
    let st; try { st = fs.statSync(f); } catch { return false; }
    if (this._agyMt !== st.mtimeMs) {
      this._agyMt = st.mtimeMs;
      try { const c = JSON.parse(readText(f) || "{}").mcpServers?.workbench; this._agyOk = !!c && !c.disabled && (c.args || []).some((a) => String(a).endsWith("mcp-bridge.cjs") && exists(a)); } catch { this._agyOk = false; }
    }
    return this._agyOk;
  }

  async callExtra(name, a, ctx) { return callTeam(this, name, a, ctx); }

  // 首页对话立了项：作者在那段对话里说的话带进稿件（初稿的想法），记下来源对话，页面左边自动打开这篇
  // 首页对话立了项（这一轮结束时调）：整段对话接到稿件里继续，作者说的想法记进「初稿」的想法，首页换一个新对话，页面左边打开这篇
  handoff(key, dir, session) {
    this.scan(true);
    const p = this.store.projects.find((x) => x.dir === dir);
    if (!p) return false;
    const s = session || this.chat.sessions.get(key);
    // 交接过没有，看对话存档是不是已经接进稿件的 _chat/，不看 from_chat：
    // 接不了工具的 Agent（如 Antigravity）会照着别的稿件自己把 from_chat 写进 project.md，以前就因此被当成「交接过了」，页面不跳、对话也不搬
    const name = s?.file ? s.file.split("/").pop() : null;
    if (name && exists(path.join(this.base, this.chat.chatDir(dir), name))) return false;
    if (!s?.file && p.fm?.from_chat) return false;
    const said = (s?.messages || []).filter((m) => m.role === "user").slice(-4).map((m) => m.text.trim()).filter(Boolean);
    const noted = (readText(path.join(this.base, this.store.notesPath(p, "draft"))) || "").includes("首页对话里作者说的");
    if (said.length && !noted) this.store.addNote(p, "draft", `首页对话里作者说的：\n\n${said.join("\n\n")}`);
    if (s) this.chat.save(s);
    if (s?.file) { try { this.chat.adopt(dir, s.file); } catch (e) { console.warn("[内容工作台] 接对话失败", e.message); } }
    this.articles.writeFm(p, { from_chat: s?.file || p.fm?.from_chat || key, ...(p.fm?.stage ? {} : { stage: "待开始" }), ...(p.fm?.assignee || p.fm?.owner ? {} : { assignee: this.me()?.id }) });
    if (this.chat.sessions.get(key) === s) this.chat.newChat(key);
    this.emit("open-article", { dir, from: key });
    return true;
  }

  // 首页这一轮结束：Agent 用工具立了项（_handoffDir），或者自己建了稿件目录（agy 接不了工具），都交接到稿件
  afterGlobalRound(key, before, session) {
    this.scan(true);
    const s = session || this.chat.sessions.get(key);
    const marked = s?._handoffDir;
    if (s) s._handoffDir = null;
    const fresh = this.store.projects.filter((p) => !p.published && !before.has(p.dir));
    const dir = marked || fresh[0]?.dir;
    if (dir) this.handoff(key, dir, s);
  }

  // 稿件自己还没有对话时：找首页里提到过这篇的对话，让作者一键接过来
  suggestChat(p) {
    if (p.fm?.from_chat && exists(path.join(this.base, p.fm.from_chat))) return p.fm.from_chat;
    const root = path.join(this.base, WB_DIR, "_chat");
    let best = null, bestT = 0;
    for (const m of listDirRaw(root)) {
      if (!m.isDirectory()) continue;
      for (const f of listDirRaw(path.join(root, m.name))) {
        if (!f.isFile() || !f.name.endsWith(".md") || f.name.startsWith("_")) continue;
        const abs = path.join(root, m.name, f.name);
        let st; try { st = fs.statSync(abs); } catch { continue; }
        if (st.mtimeMs <= bestT) continue;
        if ((readText(abs) || "").includes(p.dir)) { best = `${WB_DIR}/_chat/${m.name}/${f.name}`; bestT = st.mtimeMs; }
      }
    }
    return best;
  }

  get homedir() { return os.homedir(); }

  // 按文件名找库里的文件（Obsidian 的 ![[图片]] 和 [[双链]] 只写文件名）。索引 1 分钟内复用，文件变了就重建
  findByName(name, from = "") {
    if (!this._nameIdx || this._nameIdxDirty !== this._scanned || Date.now() - this._nameIdx.at > 60000) {
      const map = new Map();
      const walk = (rel, depth) => {
        if (depth > 8) return;
        for (const d of listDirRaw(path.join(this.base, rel))) {
          if (d.name.startsWith(".") || d.name === "node_modules") continue;
          const r = rel ? `${rel}/${d.name}` : d.name;
          if (d.isDirectory()) walk(r, depth + 1);
          else { const k = d.name.toLowerCase(); (map.get(k) || map.set(k, []).get(k)).push(r); const k2 = k.replace(/\.md$/, ""); if (k2 !== k) (map.get(k2) || map.set(k2, []).get(k2)).push(r); }
        }
      };
      walk("", 0);
      this._nameIdx = { at: Date.now(), map };
      this._nameIdxDirty = this._scanned;
    }
    const n = String(name || "").trim().replace(/^\/+/, "");
    if (!n) return null;
    if (n.includes("/")) { const direct = [n, `${path.posix.dirname(from)}/${n}`].find((x) => exists(path.join(this.base, x))); if (direct) return path.posix.normalize(direct); }
    const hits = this._nameIdx.map.get(path.posix.basename(n).toLowerCase()) || [];
    if (!hits.length) return null;
    // 同一个文件名有好几个：离当前文件最近的优先
    const dir = path.posix.dirname(from);
    const score = (h) => { let i = 0; const a = dir.split("/"), b = h.split("/"); while (i < a.length && a[i] === b[i]) i++; return i; };
    return [...hits].sort((x, y) => score(y) - score(x))[0];
  }
}
