// AI 对话里输入「$」弹出的能力候选：每家模型报自己的清单，参考 Claudian 的做法。
// - Codex：问 codex app-server 的 skills/list（和 Claudian 一样），系统自带的 imagegen 等都在里面；拿不到就扫目录
// - Claude：每轮开始的 init 事件会报这次能用的 skill、子 agent、MCP 服务，记下来；说明从 SKILL.md 读
// - agy（Gemini）：按它的规则扫目录：库里的 .agents/skills、~/.gemini/config/skills、自带的 builtin/skills
// 先给缓存，后台刷新，刷新好了再更新候选。
import { path, os, exists, listDir, readText, expandHome, spawnCli, cliPath } from "./util";
import { DEFAULT_CLI } from "./runner";
import { skillMeta } from "./caps";

const FRESH_MS = 5 * 60 * 1000;
const short = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 220);

export class Capabilities {
  constructor(plugin) { this.plugin = plugin; this.mem = {}; this.loading = {}; this.listeners = new Set(); }
  get base() { return this.plugin.store.base; }

  // 扫一个 skills 目录：每个子目录（软链也算）有 SKILL.md 就是一个 skill
  scanDir(dir, group, kind = "skill") {
    const out = [];
    for (const d of listDir(dir)) {
      if (d.name.startsWith(".")) continue;
      const f = path.join(dir, d.name, "SKILL.md");
      if (!exists(f)) continue;
      const meta = skillMeta(readText(f));
      out.push({ name: meta.name || d.name, dir: d.name, desc: short(meta.description), group, kind, path: f });
    }
    return out;
  }

  // 本地所有 skill 的说明，按名字查（Claude 的 init 只给名字）
  descIndex() {
    if (this._desc && Date.now() - this._desc.at < FRESH_MS) return this._desc.map;
    const map = new Map();
    const dirs = [[path.join(this.base, ".claude/skills"), "这个库的 skill"], [path.join(this.base, ".agents/skills"), "这个库的 skill"], [path.join(os.homedir(), ".claude/skills"), "你的 skill"], [path.join(os.homedir(), ".agents/skills"), "你的 skill"]];
    for (const [d, g] of dirs) for (const it of this.scanDir(d, g)) for (const k of [it.name, it.dir]) if (!map.has(k)) map.set(k, it);
    this._desc = { at: Date.now(), map };
    return map;
  }

  commandsIn(dir, group) {
    return listDir(dir).filter((f) => f.isFile() && f.name.endsWith(".md")).map((f) => {
      const t = readText(path.join(dir, f.name));
      const meta = skillMeta(t);
      const firstLine = (t.replace(/^---[\s\S]*?---/, "").split("\n").find((l) => l.trim()) || "").replace(/^#+\s*/, "");
      return { name: f.name.replace(/\.md$/, ""), desc: short(meta.description || firstLine), group, kind: "command", path: path.join(dir, f.name) };
    });
  }

  // Claude 的 init 事件：chat.js 每轮开始调这里
  noteClaudeInit(ev) {
    const skills = ev.skills || [];
    const init = { skills, agents: ev.agents || [], mcp: (ev.mcp_servers || []).map((m) => m.name || m).filter((n) => n && n !== "workbench"), at: Date.now() };
    const prev = this.plugin.settings.capInit?.claude;
    if (prev && JSON.stringify({ ...prev, at: 0 }) === JSON.stringify({ ...init, at: 0 })) return;
    this.plugin.settings.capInit = { ...(this.plugin.settings.capInit || {}), claude: init };
    this.plugin.saveSettings();
    delete this.mem.claude;
  }

  claudeItems() {
    const idx = this.descIndex();
    const init = this.plugin.settings.capInit?.claude;
    const items = [];
    const seen = new Set();
    const cmds = [...this.commandsIn(path.join(this.base, ".claude/commands"), "这个库的命令"), ...this.commandsIn(path.join(os.homedir(), ".claude/commands"), "你的命令")];
    for (const c of cmds) { if (seen.has(c.name)) continue; seen.add(c.name); items.push(c); }
    const names = init?.skills?.length ? init.skills : [...idx.keys()];
    for (const n of names) {
      if (seen.has(n)) continue; seen.add(n);
      const hit = idx.get(n) || idx.get(n.split(":").pop());
      // 本地目录里找不到的：带冒号的是插件 skill，其余是 Claude Code 自带的
      items.push({ name: n, desc: hit?.desc || "", group: hit?.group || (n.includes(":") ? `插件 ${n.split(":")[0]}` : "Claude 自带"), kind: "skill", path: hit?.path || "" });
    }
    for (const a of init?.agents || ["Explore", "general-purpose", "Plan"]) if (!seen.has(a)) { seen.add(a); items.push({ name: a, desc: { Explore: "只读的快速搜索，大范围找文件和代码", "general-purpose": "通用子 agent，适合多步调研", Plan: "出实现方案" }[a] || "子 agent", group: "子 agent", kind: "agent" }); }
    for (const m of init?.mcp || []) items.push({ name: m, desc: "MCP 服务", group: "MCP", kind: "mcp" });
    return { items, note: init ? "" : "还没和 Claude 聊过，先按本地 skill 目录列；聊一轮后会换成 Claude 报的清单" };
  }

  agyItems() {
    const items = [], seen = new Set();
    const add = (list) => { for (const it of list) if (!seen.has(it.name)) { seen.add(it.name); items.push(it); } };
    for (const d of [".agents", ".agent", "_agents", "_agent"]) add(this.scanDir(path.join(this.base, d, "skills"), "这个库的 skill"));
    add(this.scanDir(path.join(os.homedir(), ".gemini/config/skills"), "你的 skill"));
    add(this.scanDir(path.join(os.homedir(), ".gemini/antigravity-cli/builtin/skills"), "agy 自带"));
    return { items, note: "" };
  }

  codexScan() {
    const items = [], seen = new Set();
    const add = (list) => { for (const it of list) if (!seen.has(it.name)) { seen.add(it.name); items.push(it); } };
    add(this.scanDir(path.join(this.base, ".agents/skills"), "这个库的 skill"));
    add(this.scanDir(path.join(os.homedir(), ".codex/skills"), "你的 skill"));
    add(this.scanDir(path.join(os.homedir(), ".agents/skills"), "你的 skill"));
    add(this.scanDir(path.join(os.homedir(), ".codex/skills/.system"), "Codex 自带"));
    return items;
  }

  // 问 codex app-server 要清单（JSON-RPC over stdio），10 秒拿不到就算了
  codexAsk() {
    return new Promise((resolve) => {
      const { spawn } = require("child_process");
      const bin = expandHome(this.plugin.settings.cli?.codex || DEFAULT_CLI.codex);
      const env = { ...process.env, PATH: cliPath() };
      let proc;
      try { proc = spawnCli(bin, ["app-server"], { cwd: this.base, env, stdio: ["pipe", "pipe", "ignore"] }); } catch { return resolve(null); }
      let buf = "", done = false;
      const finish = (v) => { if (done) return; done = true; clearTimeout(timer); try { proc.kill(); } catch {} resolve(v); };
      const timer = setTimeout(() => finish(null), 10000);
      const send = (o) => { try { proc.stdin.write(JSON.stringify(o) + "\n"); } catch {} };
      proc.on("error", () => finish(null));
      proc.on("close", () => finish(null));
      proc.stdout.on("data", (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          let m; try { m = JSON.parse(line); } catch { continue; }
          if (m.id === 1) { send({ jsonrpc: "2.0", method: "initialized" }); send({ jsonrpc: "2.0", id: 2, method: "skills/list", params: { cwds: [this.base] } }); }
          if (m.id === 2) finish(m.result?.data?.find((x) => x.cwd === this.base)?.skills || m.result?.data?.[0]?.skills || null);
        }
      });
      send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "writing-workbench", version: "1.0" } } });
    });
  }

  async codexItems() {
    const raw = await this.codexAsk();
    if (!raw) return { items: this.codexScan(), note: "没连上 codex app-server，按本地目录列的" };
    const G = { system: "Codex 自带", user: "你的 skill", repo: "这个库的 skill" };
    const items = raw.filter((x) => x.enabled !== false).map((x) => ({ name: x.name, desc: short(x.shortDescription || x.description), group: x.pluginId ? `插件 ${x.pluginId}` : G[x.scope] || x.scope || "skill", kind: "skill", path: x.path }));
    const order = { "Codex 自带": 0, "这个库的 skill": 1, "你的 skill": 2 };
    items.sort((a, b) => (order[a.group] ?? 3) - (order[b.group] ?? 3) || a.name.localeCompare(b.name));
    return { items, note: "" };
  }

  // 同步拿：有缓存给缓存（内存 → 设置里存的上次结果），顺手在后台刷新
  get(provider) {
    const m = this.mem[provider];
    if (!m || Date.now() - m.at > FRESH_MS) this.refresh(provider);
    if (m) return m;
    const saved = this.plugin.settings.capCache?.[provider];
    if (saved) return { ...saved, stale: true };
    if (provider === "claude") return { ...this.claudeItems(), at: 0 };
    if (provider === "antigravity") return { ...this.agyItems(), at: 0 };
    return { items: this.codexScan(), note: "正在问 Codex 要清单…", at: 0, loading: true };
  }

  refresh(provider) {
    if (this.loading[provider]) return this.loading[provider];
    const run = async () => {
      const r = provider === "codex" ? await this.codexItems() : provider === "claude" ? this.claudeItems() : this.agyItems();
      this.mem[provider] = { ...r, at: Date.now() };
      this.plugin.settings.capCache = { ...(this.plugin.settings.capCache || {}), [provider]: { items: r.items, note: r.note, at: Date.now() } };
      this.plugin.saveSettings();
      for (const f of this.listeners) try { f(provider); } catch {}
      return this.mem[provider];
    };
    this.loading[provider] = run().finally(() => { delete this.loading[provider]; });
    return this.loading[provider];
  }

  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
}
