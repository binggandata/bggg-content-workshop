// 模型清单：直接问本机的命令行要，不写死。
// - agy：`agy models`（同一个模型按推理强度拆成几个 id，这里合并回一个，强度单独选）
// - codex：`codex app-server` 的 model/list
// - claude：没有列模型的命令；用 Claude Code 自己的别名（opus / sonnet / haiku 永远指向最新），
//   聊过一轮后从 init 事件记下别名实际对应的版本，显示出来
// 启动时后台拉一次，之后每 30 分钟一次，也可以手动刷新。拉不到就用上次的结果。
import { path, os, expandHome, spawnCli, cliPath } from "./core/util";
import { DEFAULT_CLI } from "./core/runner";

const EFFORTS = ["low", "medium", "high", "xhigh", "max", "ultra"];
const EFFORT_RE = /-(low|medium|high|xhigh|max)$/;
const EFFORT_NAME_RE = /\s*\((low|medium|high|xhigh|max)\)\s*$/i;
const FRESH_MS = 30 * 60 * 1000;

const CLAUDE = [
  { id: "opus", alias: true, name: "Opus", desc: "最强，适合写长文、改稿、审稿" },
  { id: "sonnet", alias: true, name: "Sonnet", desc: "快，日常写作够用" },
  { id: "haiku", alias: true, name: "Haiku", desc: "最快最省，适合简单整理" },
  { id: "claude-fable-5-2", name: "Fable 5.2", desc: "Mythos 级，最聪明" },
];
const CLAUDE_EFFORTS = ["low", "medium", "high", "xhigh", "max"];

export function parseAgyModels(text) {
  const groups = new Map();
  for (const line of String(text || "").split("\n")) {
    const [id, name] = line.split("\t").map((x) => (x || "").trim());
    if (!id || !name || /^fetching/i.test(id)) continue;
    const m = id.match(EFFORT_RE);
    const base = m ? id.replace(EFFORT_RE, "") : id;
    const g = groups.get(base) || { id: base, name: name.replace(EFFORT_NAME_RE, ""), efforts: [], variants: {} };
    if (m) { g.efforts.push(m[1]); g.variants[m[1]] = id; }
    groups.set(base, g);
  }
  return [...groups.values()].map((g) => ({ ...g, efforts: EFFORTS.filter((e) => g.efforts.includes(e)) }));
}

export class ModelCatalog {
  constructor(host) { this.host = host; this.loading = {}; }
  get cache() { return this.host.settings.modelCache || {}; }
  bin(p) { return expandHome(this.host.settings.cli?.[p] || DEFAULT_CLI[p]); }
  env() { return { ...process.env, PATH: cliPath() }; }

  save(p, items, error) {
    const prev = this.cache[p];
    const next = items?.length ? { items, at: Date.now(), error: "" } : { items: prev?.items || [], at: prev?.at || 0, error: error || "没拿到清单" };
    this.host.settings.modelCache = { ...this.cache, [p]: next };
    this.host.saveSettings();
    return next;
  }

  run(bin, args, { input, timeout = 20000, until } = {}) {
    return new Promise((resolve) => {
      const { spawn } = require("child_process");
      let proc, out = "", done = false;
      const finish = (v) => { if (done) return; done = true; clearTimeout(t); try { proc.kill(); } catch {} resolve(v); };
      const t = setTimeout(() => finish(until ? null : out), timeout);
      try { proc = spawnCli(bin, args, { cwd: this.host.base, env: this.env(), stdio: [input ? "pipe" : "ignore", "pipe", "ignore"] }); } catch { return finish(null); }
      proc.on("error", () => finish(null));
      proc.on("close", () => finish(until ? null : out));
      proc.stdout.on("data", (d) => { out += d; if (until) { const v = until(out, (o) => proc.stdin.write(JSON.stringify(o) + "\n")); if (v !== undefined) finish(v); } });
      if (input) { proc.stdin.on("error", () => {}); input((o) => proc.stdin.write(JSON.stringify(o) + "\n")); }
    });
  }

  async fetchAgy() {
    const out = await this.run(this.bin("antigravity"), ["models"], { timeout: 25000 });
    return parseAgyModels(out);
  }

  async fetchCodex() {
    let sent = false;
    const data = await this.run(this.bin("codex"), ["app-server"], {
      timeout: 15000,
      input: (send) => send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "content-workbench", version: "2.0" } } }),
      until: (out, send) => {
        for (const line of out.split("\n")) {
          let m; try { m = JSON.parse(line); } catch { continue; }
          if (m.id === 1 && !sent) { sent = true; send({ jsonrpc: "2.0", method: "initialized" }); send({ jsonrpc: "2.0", id: 2, method: "model/list", params: {} }); }
          if (m.id === 2) return m.result?.data || [];
        }
      },
    });
    return (data || []).filter((x) => !x.hidden).map((x) => ({
      id: x.model || x.id, name: x.displayName || x.id, desc: x.description || "", isDefault: !!x.isDefault, legacy: /^(legacy|previous gen)/i.test(x.description || ""),
      efforts: (x.supportedReasoningEfforts || []).map((e) => e.reasoningEffort).filter(Boolean), defaultEffort: x.defaultReasoningEffort || "",
    }));
  }

  // Claude：别名 + 聊过之后记下的实际版本
  claudeItems() {
    const seen = this.host.settings.claudeResolved || {};
    return CLAUDE.map((m) => {
      const real = seen[m.id];
      const ver = real ? (real.match(/claude-[a-z]+-(\d+)-(\d+)/) || [])[0] : "";
      const label = real && m.alias ? `${m.name} ${(real.match(/(\d+)-(\d+)/) || []).slice(1).join(".")}`.trim() : m.alias ? `${m.name}（最新）` : m.name;
      return { id: m.id, name: label, desc: m.desc + (ver ? ` · ${ver}` : ""), efforts: CLAUDE_EFFORTS, real: real || "" };
    });
  }

  noteClaude(alias, real) {
    if (!alias || !real || !CLAUDE.some((m) => m.id === alias && m.alias)) return;
    const cur = this.host.settings.claudeResolved || {};
    if (cur[alias] === real) return;
    this.host.settings.claudeResolved = { ...cur, [alias]: real };
    this.host.saveSettings();
  }

  refresh(p) {
    if (this.loading[p]) return this.loading[p];
    const fn = p === "antigravity" ? () => this.fetchAgy() : p === "codex" ? () => this.fetchCodex() : null;
    if (!fn) return Promise.resolve(null);
    this.loading[p] = fn().then((items) => this.save(p, items)).catch((e) => this.save(p, null, e.message)).finally(() => { delete this.loading[p]; this.host.emit("models"); });
    return this.loading[p];
  }

  async refreshAll() { await Promise.all(["antigravity", "codex"].map((p) => this.refresh(p))); }

  start() {
    const tick = () => { for (const p of ["antigravity", "codex"]) if (Date.now() - (this.cache[p]?.at || 0) > FRESH_MS) this.refresh(p); };
    tick();
    setInterval(tick, 5 * 60 * 1000).unref?.();
  }

  // 给 ai 配置用：每家的模型列表（拉到了用实时的，没拉到用 ai.md 里写的）
  items(p) {
    if (p === "claude") return this.claudeItems();
    return this.cache[p]?.items || [];
  }

  status() {
    return Object.fromEntries(["antigravity", "codex"].map((p) => [p, { at: this.cache[p]?.at || 0, error: this.cache[p]?.error || "", count: this.cache[p]?.items?.length || 0, loading: !!this.loading[p] }]));
  }

  // agy 的模型按强度拆了 id：发出去时换成带强度的那个
  agyId(base, effort) {
    const m = this.items("antigravity").find((x) => x.id === base || Object.values(x.variants || {}).includes(base));
    if (!m) return base;
    return m.variants?.[effort] || m.variants?.high || m.variants?.[m.efforts?.[m.efforts.length - 1]] || base;
  }
}
