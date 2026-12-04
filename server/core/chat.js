// AI 对话：在项目详情里直接和模型聊，改稿、排版都在这里说。
// 每轮调一次本机 CLI（流式输出），用各家自己的续聊参数接上同一个会话；对话记录存在项目的 _chat/ 里。
// 每家模型各记各的会话（sessions）：中途换了别家再换回来，接回自己原来的会话，再把别家做的那几轮补给它。
// 模型、推理强度、权限按「全局 → 项目 → 本次对话」三层合并（见 ai.js）。
import { path, os, exists, listDir, readText, writeText, splitFrontmatter, joinFrontmatter, nowStamp, expandHome, spawnCli, cliPath } from "./util";
import { DEFAULT_CLI, runStamp, receiptPath } from "./runner";
import { diffStat } from "./rules";
import { applyCaps } from "./caps";
import { loadAi, loadProjectAi, resolveAi, projectMemoryPath, projectInstructionsPath, PERMISSIONS } from "./ai";
import { WB_DIR } from "./config";
import { READONLY_TOOLS } from "./mcp";
import { ROLE_HEAD, parseSessions, formatSessions, carryOver, authorEdits, editsNote, stoppedNote, explainFailure, chatModulePrompt } from "./turn";

export const isGlobalKey = (k) => String(k || "").startsWith("@");

const EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const READ_TOOLS = new Set(["Read", "Grep", "Glob", "LS"]);
// 这些工具的输入（文件内容）会边生成边推给页面，左边实时显示正在写的文件
const LIVE_TOOLS = { Write: "content", Edit: "new_string" };
// 从还没写完的 JSON 里取一个字符串字段
function grab(json, field) {
  const m = json.match(new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`));
  if (!m) return null;
  let raw = m[1].replace(/\\u[0-9a-fA-F]{0,3}$/, "");
  if (/(^|[^\\])(\\\\)*\\$/.test(raw)) raw = raw.slice(0, -1);
  try { return JSON.parse(`"${raw}"`); } catch { return raw.replace(/\\n/g, "\n").replace(/\\"/g, '"'); }
}
const IMG_TYPE = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
export const isImage = (f) => !!IMG_TYPE[path.extname(String(f || "")).toLowerCase()];
const IMG_MAX = 4.5 * 1024 * 1024; // Claude 单张图片上限约 5MB，超了就退回让它自己读文件

export class ChatManager {
  constructor(plugin) { this.plugin = plugin; this.sessions = new Map(); this.globalRuns = new Set(); }
  get store() { return this.plugin.store; }
  get ai() { return this.plugin.aiConfig ? this.plugin.aiConfig() : loadAi(this.store.base); }

  session(projectDir) {
    if (!this.sessions.has(projectDir)) this.sessions.set(projectDir, this.loadLatest(projectDir) || this.fresh(projectDir));
    return this.sessions.get(projectDir);
  }

  fresh(projectDir, over = {}) {
    return { projectDir, file: null, title: "", over: { ...over }, cliSession: null, cliProvider: null, sessions: {}, messages: [], running: false, proc: null, draft: "", attach: null, usage: null, pending: null, allowAll: false };
  }

  // force：旧对话还在跑也开新的。旧的那轮照样跑完，存进它自己的记录（历史里能翻到），只是不再占着这个对话框
  newChat(projectDir, { force = false } = {}) {
    const old = this.sessions.get(projectDir);
    if (old?.running && !force) return old;
    if (old && !old.messages.length && !old.running) return old;
    const s = this.fresh(projectDir, old?.over);
    this.sessions.set(projectDir, s);
    return s;
  }

  // 把另一段对话（通常是首页的）接到这里：复制存档，连同模型的会话 id，Agent 接着记得前面说过的话
  adopt(key, fromRel) {
    const cur = this.sessions.get(key);
    if (cur?.running) throw new Error("这里的对话还在跑，等它结束");
    const src = this.store.abs(fromRel);
    const text = readText(src);
    if (text == null) throw new Error("找不到那段对话");
    const name = fromRel.split("/").pop();
    const dest = `${this.chatDir(key)}/${name}`;
    writeText(this.store.abs(dest), text);
    this.sessions.delete(key);
    const s = this.session(key);
    this.notify(key);
    return { file: dest, title: s.title };
  }

  isBusy(projectDir) { const s = this.sessions.get(projectDir); return !!s?.running; }

  project(projectDir) { if (isGlobalKey(projectDir)) return null; return this.store.projects.find((x) => x.dir === projectDir) || this.store.scan().projects.find((x) => x.dir === projectDir); }

  resolved(projectDir) {
    const s = this.session(projectDir);
    const p = this.project(projectDir);
    const ai = this.ai;
    const proj = p ? loadProjectAi(this.store, p) : {};
    const r = resolveAi(ai, proj, s.over);
    const forced = this.plugin.forcedPermission?.(projectDir, p);
    if (forced) r.permission = forced;
    return { ai, proj, r, s, p };
  }

  // ---------- 存档 ----------
  // 全局对话（不在某篇稿件里）：每个成员一个目录
  chatDir(projectDir) { return isGlobalKey(projectDir) ? `${WB_DIR}/_chat/${String(projectDir).split(":")[1] || "me"}` : `${projectDir}/_chat`; }

  history(projectDir) {
    return listDir(this.store.abs(this.chatDir(projectDir))).filter((f) => f.isFile() && f.name.endsWith(".md") && !f.name.startsWith("_")).map((f) => f.name).sort().reverse();
  }

  load(projectDir, name) {
    const rel = `${this.chatDir(projectDir)}/${name}`;
    const { fm, body } = splitFrontmatter(readText(this.store.abs(rel)) || "");
    const messages = [];
    for (const part of body.split(/^### /m).slice(1)) {
      const [head, ...rest] = part.split("\n");
      const role = head.startsWith("我") ? "user" : "assistant";
      const [, at = "", dur = ""] = head.split("·").map((x) => x.trim());
      let text = rest.join("\n").trim();
      const files = [], attach = [], changes = [];
      let quotes = [], pastes = [];
      let undo = null, undone = false;
      text = text.replace(/\n*<!-- (files|attach|changes|undo|undone|quotes|pastes)(?::\s*(.*?))? -->\s*$/gm, (_, k, v = "") => {
        if (k === "quotes") { try { quotes = JSON.parse(decodeURIComponent(v)); } catch {} return ""; }
        if (k === "pastes") { try { pastes = JSON.parse(decodeURIComponent(v)); } catch {} return ""; }
        if (k === "files") files.push(...v.split(" | ").filter(Boolean));
        else if (k === "attach") attach.push(...v.split(" | ").filter(Boolean));
        else if (k === "changes") for (const c of v.split(" | ").filter(Boolean)) { const [rel, a, r, flag] = c.split(" "); changes.push({ rel, added: +a || 0, removed: +r || 0, created: flag === "new" }); }
        else if (k === "undo") undo = v.trim();
        else if (k === "undone") undone = true;
        return "";
      }).trim();
      messages.push({ role, text, at, dur: Number(String(dur).replace(/[^\d]/g, "")) || null, files, attach, changes, undo, undone, quotes, pastes, tools: [] });
    }
    const over = {};
    for (const k of ["model", "effort", "permission"]) if (fm[k + "_override"]) over[k] = fm[k + "_override"];
    // 旧存档只有 provider/model
    if (!over.model && fm.provider && fm.model && !fm.model.includes("/")) over.model = `${fm.provider}/${fm.model}`;
    // 每家的会话；旧存档只记了最后一家的 session_id，当成它看过了全部消息
    const sessions = parseSessions(fm.sessions);
    if (fm.provider && fm.session_id && !sessions[fm.provider]) sessions[fm.provider] = { id: fm.session_id, upto: messages.length };
    return { ...this.fresh(projectDir, over), overFrom: fm.model_from ? { model: fm.model_from } : null, file: rel, title: fm.title || "", cliSession: fm.session_id || null, cliProvider: fm.provider || null, sessions, messages, usage: fm.context_tokens ? { tokens: fm.context_tokens, window: fm.context_window || null } : null };
  }

  loadLatest(projectDir) { const h = this.history(projectDir); return h.length ? this.load(projectDir, h[0]) : null; }

  open(projectDir, name) {
    const cur = this.sessions.get(projectDir);
    if (cur?.running) return cur;
    const s = this.load(projectDir, name); this.sessions.set(projectDir, s); return s;
  }

  save(s) {
    if (!s.file) s.file = `${this.chatDir(s.projectDir)}/${runStamp()}.md`;
    const msgs = s.messages.filter((m) => m.role === "user" || m.role === "assistant");
    if (!s.title) s.title = msgs.find((m) => m.role === "user")?.text.split("\n")[0].slice(0, 30) || "";
    const body = msgs.map((m) => {
      const head = `### ${ROLE_HEAD[m.role]} · ${m.at || ""}${m.dur ? ` · ${m.dur}s` : ""}`;
      const extra = [m.quotes?.length ? `<!-- quotes: ${encodeURIComponent(JSON.stringify(m.quotes))} -->` : "", m.pastes?.length ? `<!-- pastes: ${encodeURIComponent(JSON.stringify(m.pastes))} -->` : "", m.attach?.length ? `<!-- attach: ${m.attach.join(" | ")} -->` : "", m.files?.length ? `<!-- files: ${m.files.join(" | ")} -->` : "",
        m.changes?.length ? `<!-- changes: ${m.changes.map((c) => `${c.rel} ${c.added} ${c.removed}${c.created ? " new" : ""}`).join(" | ")} -->` : "",
        m.undo ? `<!-- undo: ${m.undo} -->` : "", m.undone ? "<!-- undone -->" : ""].filter(Boolean).join("\n");
      return `${head}\n\n${m.text.trim()}\n${extra ? "\n" + extra + "\n" : ""}`;
    }).join("\n");
    writeText(this.store.abs(s.file), joinFrontmatter({
      title: s.title || "对话", provider: s.cliProvider || undefined, session_id: s.cliSession || undefined, sessions: formatSessions(s.sessions) || undefined,
      model_override: s.over.model, model_from: s.over.model ? s.overFrom?.model : undefined, effort_override: s.over.effort, permission_override: s.over.permission,
      context_tokens: s.usage?.tokens || undefined, context_window: s.usage?.window || undefined, updated: nowStamp(),
    }, `\n${body}`));
  }

  rename(s, title) { s.title = title; if (s.file) this.save(s); }

  // ---------- 上下文 ----------
  latestDraft(p) { return ["Pipeline/05-final.md", "Pipeline/03-edited.md", "Pipeline/01-draft.md", "05-final.md", "03-edited.md", "01-draft.md"].find((f) => exists(path.join(p.abs, f))); }

  // 输入框上方默认带的文件：最新稿 + 项目常带文件
  defaultAttach(p, proj) {
    const out = [];
    if (!p) return out;
    const d = this.latestDraft(p); if (d) out.push(`${p.dir}/${d}`);
    for (const c of proj.context || []) if (!out.includes(c)) out.push(c);
    return out;
  }

  // 系统提示词：交给 harness（团队规范 → 账号 → 任务单和审稿意见 → 稿件现状 → 页面 → 个人记忆）
  systemPrompt(s, p, mcpOk, ai, proj, perm) { return this.plugin.harness.systemPrompt({ key: s.projectDir, p, mcpOk, ai, proj, perm }); }

  // ---------- 发送 ----------
  buildCmd(s, p, text, cfg) {
    const { ai, proj, r, images = [] } = cfg;
    const st = this.plugin.settings;
    const prov = r.info.provider, model = r.info.id, effort = r.effort.value, perm = r.permission.value;
    const bin = expandHome(st.cli?.[prov] || DEFAULT_CLI[prov]);
    const mcpBase = this.plugin.mcp?.url;
    // ro=1：只读模式，服务端只列、只执行只读工具（不靠各家 CLI 的权限设置兜底）
    const mcpUrl = mcpBase ? `${mcpBase}?chat=${encodeURIComponent(s.projectDir)}${perm === "plan" ? "&ro=1" : ""}` : null;
    // 这家模型自己的会话（换过别家再换回来也接得上）；它没看到的那几轮补在消息前面
    const known = s.sessions?.[prov];
    const resume = known?.id || null;
    const tools = prov === "antigravity" ? !!mcpUrl && !!this.plugin.agyBridgeReady?.() : !!mcpUrl;
    let msg = chatModulePrompt(text, { mcp: tools });
    if (s._lead) msg = `${s._lead}\n\n${msg}`;
    const carry = carryOver(s.messages.slice(0, -2), { from: known ? known.upto : 0, file: s.file, resumed: !!resume });
    if (carry) msg = `${carry}\n\n现在：\n${msg}`;
    // Codex / Gemini 的系统提示词只在会话第一轮发：续聊时补一行稿件现状，免得阶段、最新稿、退回意见过时
    const resumed = (m) => { const st = p ? this.plugin.harness?.brief?.(p) : ""; return st ? `${st}\n\n${m}` : m; };
    if (prov === "claude") {
      // 有图片：走 stream-json 输入，把图片作为 image 块和文字一起发（和 Claudian 一样是原生图片）
      let stdin = null;
      const head = images.length ? ["-p", "--input-format", "stream-json"] : ["-p", msg];
      if (images.length) {
        const fsx = require("fs");
        const content = [{ type: "text", text: msg }];
        for (const f of images) content.push({ type: "image", source: { type: "base64", media_type: IMG_TYPE[path.extname(f).toLowerCase()], data: fsx.readFileSync(this.store.abs(f)).toString("base64") } });
        stdin = JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
      }
      s._modelArg = model;
      const args = [...head, "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--append-system-prompt", this.systemPrompt(s, p, !!mcpUrl, ai, proj, perm)];
      if (model) args.push("--model", model);
      if (effort) args.push("--effort", effort);
      if (mcpUrl) args.push("--mcp-config", JSON.stringify({ mcpServers: { workbench: { type: "http", url: mcpUrl } } }));
      if (perm === "yolo") args.push("--dangerously-skip-permissions");
      // 只读：plan 模式会把 MCP 工具一并拒掉（实测连 list_series 都调不了），改用 dontAsk + 白名单，写文件和命令行显式禁掉
      else if (perm === "plan") args.push("--permission-mode", "dontAsk", "--settings", JSON.stringify({ permissions: { deny: ["Write", "Edit", "MultiEdit", "NotebookEdit", "Bash"] } }),
        "--allowedTools", ["Read", "Grep", "Glob", "WebSearch", "WebFetch", ...(mcpUrl ? READONLY_TOOLS.map((t) => `mcp__workbench__${t}`) : [])].join(","));
      else {
        // 作者的全局设置里放行了 Bash/Edit/Write；ask 规则优先于 allow，这样逐步确认才真的会问
        args.push("--permission-mode", "manual", "--settings", JSON.stringify({ permissions: { ask: ["Bash", "Edit", "Write", "MultiEdit", "NotebookEdit"] } }));
        if (mcpUrl) args.push("--allowedTools", "mcp__workbench", "--permission-prompts", "host", "--permission-prompt-tool", "mcp__workbench__approve");
        else args.push("--permission-prompts", "none");
      }
      if (resume) args.push("--resume", resume);
      return [bin, args, stdin];
    }
    if (prov === "antigravity") {
      // agy 只认全局 MCP 配置：登记过 workbench 转接（mcp-bridge）才有工具，地址经环境变量 CW_MCP_URL 传给它
      const agyMcp = tools;
      if (agyMcp) s._env = { CW_MCP_URL: mcpUrl };
      const m2 = resume ? resumed(msg) : `${this.systemPrompt(s, p, agyMcp, ai, proj, perm)}\n\n---\n\n${msg}`;
      const args = ["-p", m2, "--output-format", "stream-json"];
      if (model) args.push("--model", this.plugin.models ? this.plugin.models.agyId(model, effort) : model);
      if (effort) args.push("--effort", effort);
      if (perm === "yolo") args.push("--dangerously-skip-permissions");
      else args.push("--mode", perm === "plan" ? "plan" : "accept-edits");
      // 无界面模式问不了权限，MCP 调用会被自动拒；只放行 workbench 这一组（只读时服务端只给只读工具）
      if (agyMcp && perm !== "yolo") args.push("--settings", JSON.stringify({ permissions: { allow: ["mcp(workbench/*)"] } }));
      if (resume) args.push("--conversation", resume);
      return [bin, args];
    }
    if (prov === "codex") {
      const cfgArgs = [];
      // codex exec 默认拒掉 MCP 工具调用（「审批策略拒绝」），要显式放行；只读时只开只读工具
      if (mcpUrl) cfgArgs.push("-c", `mcp_servers.workbench.url="${mcpUrl}"`, "-c", 'mcp_servers.workbench.default_tools_approval_mode="approve"', ...(perm === "plan" ? ["-c", `mcp_servers.workbench.enabled_tools=${JSON.stringify(READONLY_TOOLS)}`] : []));
      if (effort) cfgArgs.push("-c", `model_reasoning_effort="${effort}"`);
      if (model) cfgArgs.push("-c", `model="${model}"`);
      if (perm === "yolo") cfgArgs.push("--dangerously-bypass-approvals-and-sandbox");
      else cfgArgs.push("-c", `sandbox_mode="${perm === "plan" ? "read-only" : "workspace-write"}"`);
      const m2 = resume ? resumed(msg) : `${this.systemPrompt(s, p, !!mcpUrl, ai, proj, perm)}\n\n---\n\n${msg}`;
      // 图片用 --image=路径（带等号，免得多值参数把后面的提示词也当成图片）
      const imgArgs = images.map((f) => `--image=${this.store.abs(f)}`);
      if (resume) return [bin, ["exec", "--json", "--skip-git-repo-check", ...cfgArgs, "resume", ...imgArgs, resume, m2]];
      return [bin, ["exec", "--json", "--skip-git-repo-check", ...cfgArgs, ...imgArgs, m2]];
    }
    throw new Error(`不支持 ${prov}`);
  }

  // opts.model：这一轮起用的模型（"provider/id"），从模块卡片发起时传调度台配置；opts.from：来源说明
  // 发出去之后，这次手动加的附件（粘贴的图、上传的文件、@ 的文件）从输入框上方拿掉，只留项目默认带的
  consumeAttach(s, p, proj) {
    if (!s.attach) return;
    const keep = new Set(this.defaultAttach(p, proj));
    s.attach = s.attach.filter((f) => keep.has(f));
  }

  // AI 还在跑时发的消息先排队，这一轮结束自动发（和 Claudian 一样）；再发一条就并进同一条排队消息
  enqueue(projectDir, text, attach = [], opts = {}) {
    const s = this.session(projectDir);
    if (!text.trim() && !attach.length) return;
    const q = s.queued;
    s.queued = q ? { text: [q.text, text.trim()].filter(Boolean).join("\n\n"), attach: [...new Set([...q.attach, ...attach])], opts: { ...q.opts, ...opts } } : { text: text.trim(), attach: [...attach], opts };
    const p = this.project(projectDir);
    this.consumeAttach(s, p, p ? loadProjectAi(this.store, p) : {});
    s.draft = "";
    this.notify(projectDir);
  }

  // 排队的那条：now=true 时停掉这一轮马上发
  sendQueued(projectDir, now = false) {
    const s = this.session(projectDir);
    if (!s.queued) return;
    if (s.running) { if (now) { s.steer = true; this.stop(projectDir); } return; }
    const q = s.queued; s.queued = null;
    this.send(projectDir, q.text, q.attach, q.opts);
  }

  send(projectDir, text, attach = [], opts = {}) {
    const s = this.session(projectDir);
    if (s.running) return this.enqueue(projectDir, text, attach, opts);
    if (!text.trim()) return;
    if (opts.model) { s.over.model = opts.model; s.overFrom = { ...(s.overFrom || {}), model: opts.from || "模块" }; }
    const p = isGlobalKey(projectDir) ? null : this.store.scan().projects.find((x) => x.dir === projectDir);
    if (!p && !isGlobalKey(projectDir)) return;
    const ai = this.ai, proj = p ? loadProjectAi(this.store, p) : {};
    const r = resolveAi(ai, proj, s.over);
    // 不是自己在写的稿件、或正在审：只读
    const forced = this.plugin.forcedPermission?.(projectDir, p);
    if (forced) r.permission = forced;
    // 消息里的 $名字：翻译成这家模型的用法（见 caps.js）
    let full = applyCaps(r.info.provider, text.trim(), this.plugin.caps?.get(r.info.provider).items || []).text;
    // 附件：图片 Claude 直接放进消息、Codex 用 --image 附上，其余模型给路径让它自己打开；其他文件给路径
    const prov0 = r.info.provider;
    const imgs = attach.filter(isImage).filter((f) => { try { return require("fs").statSync(this.store.abs(f)).size <= IMG_MAX || prov0 !== "claude"; } catch { return false; } });
    const native = prov0 === "claude" || prov0 === "codex" ? imgs : [];
    const others = attach.filter((f) => !native.includes(f));
    if (native.length) full += `\n\n这条消息直接附了 ${native.length} 张图片（存在 ${native.join("、")}）。`;
    const otherImgs = others.filter(isImage), otherFiles = others.filter((f) => !isImage(f));
    if (otherImgs.length) full += `\n\n图片（用你的看图 / 读文件工具打开看）：\n${otherImgs.map((f) => `- ${f}`).join("\n")}`;
    if (otherFiles.length) full += `\n\n相关文件（先读）：\n${otherFiles.map((f) => `- ${f}`).join("\n")}`;
    // 页面上下文（在哪一页、选中了什么）和工具条标签：只给模型看，不显示在气泡里
    if (opts.context) full += `\n\n【当前页面】\n${opts.context}`;
    // 两轮之间作者手改了稿子、上一轮被停了：放在消息最前面提醒（只给模型看）
    const snap = p ? this.snapshot(p) : new Map();
    s._lead = [stoppedNote(s.messages), p ? editsNote(authorEdits(s._seen, snap), p.dir) : ""].filter(Boolean).join("\n");
    s.messages.push({ role: "user", text: (opts.display || text).trim(), attach: [...attach], quotes: opts.quotes || [], pastes: opts.pastes || [], at: nowStamp().slice(5) });
    this.consumeAttach(s, p, proj);
    s.draft = "";
    s.running = true;
    s.allowAll = false;
    const cur = { role: "assistant", text: "", at: nowStamp().slice(5), tools: [], files: [], startedAt: Date.now(), model: `${r.info.providerLabel} · ${r.info.name}` };
    s.messages.push(cur);
    this.save(s);
    this.notify(projectDir);

    const { spawn } = require("child_process");
    let bin, args, stdin = null;
    if (!s.sessions) s.sessions = {};
    try { [bin, args, stdin] = this.buildCmd(s, p, full, { ai, proj, r, images: native }); }
    catch (e) { cur.text = `启动失败：${e.message}`; s.running = false; this.notify(projectDir); return; }
    if (s.cliProvider !== r.info.provider) s.usage = null;
    s.cliProvider = r.info.provider;
    s.cliSession = s.sessions[r.info.provider]?.id || null;
    s.window = r.info.context || null;
    const beforeDirs = p ? null : new Set(this.store.projects.map((x) => x.dir));
    if (beforeDirs) { s._beforeDirs = beforeDirs; s._handoffDir = null; this.globalRuns.add(s); }
    const extraEnv = s._env || {}; s._env = null;
    const env = { ...process.env, ...extraEnv, PATH: cliPath() };
    const proc = spawnCli(bin, args, { cwd: this.store.base, env, stdio: [stdin ? "pipe" : "ignore", "pipe", "pipe"] });
    if (stdin) { proc.stdin.on("error", () => {}); proc.stdin.end(stdin); }
    s.proc = proc;
    let buf = "", errBuf = "";
    const onLine = (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      this.handleEvent(s, cur, ev);
      this.notify(projectDir, s);
    };
    proc.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) onLine(l); } });
    proc.stderr.on("data", (d) => { errBuf += d; });
    const done = (code, err) => {
      if (!s.running) return;
      if (buf.trim()) onLine(buf.trim());
      s.running = false; s.proc = null;
      if (s.pending) { s.pending.resolve({ behavior: "deny", message: "对话已结束" }); s.pending = null; }
      cur.dur = Math.round((Date.now() - cur.startedAt) / 1000);
      try { if (p) { const after = this.snapshot(p); this.recordChanges(p, cur, snap, after); s._seen = after; } } catch (e) { console.warn("[写作工作台] 记录改动失败", e); }
      // 这家模型看过了这一轮：记下会话和看到第几条（出错没跑起来的不算看过）
      if (s.cliSession && (code === 0 || s.stopped || !s.sessions[s.cliProvider])) s.sessions[s.cliProvider] = { id: s.cliSession, upto: s.messages.length };
      const ask = (opts.display || text).trim().split("\n")[0].slice(0, 40);
      if (p) this.store.logAction(p, "chat", cur.changes?.length
        ? `AI 对话（${cur.model}）「${ask}」改了 ${cur.changes.map((c) => `${c.rel.replace(p.dir + "/", "")}${c.created ? "（新建）" : `（+${c.added} −${c.removed}）`}`).join("、")}`
        : `AI 对话（${cur.model}）「${ask}」${code === 0 ? "，没改文件" : "，出错了"}`);
      if (!cur.text.trim()) cur.text = code === 0 ? "（没有文字回复）" : s.stopped ? "（已停止）" : `出错了（退出码 ${code}）${err ? "：" + err : ""}\n${errBuf.slice(-800)}`;
      // 登录过期、找不到命令、限流：在原始报错下面补一句作者看得懂、知道怎么办的话
      if (!s.stopped && (code !== 0 || /^(Failed to authenticate|API Error)/.test(cur.text.trim()))) { const hint = explainFailure(s.cliProvider, `${cur.text}\n${err || ""}\n${errBuf.slice(-2000)}`); if (hint) cur.text = `${cur.text.trim()}\n\n${hint}`; }
      this.globalRuns.delete(s);
      if (beforeDirs && (code === 0 || s._handoffDir)) { try { this.plugin.afterGlobalRound?.(projectDir, beforeDirs, s); } catch (e) { console.warn("[内容工作台] 交接稿件失败", e); } }
      const wasStopped = s.stopped, steer = s.steer;
      s.stopped = false; s.steer = false;
      this.save(s);
      this.notify(projectDir);
      this.plugin.refreshViews(true);
      // 排队的消息：正常跑完、或点了「现在发」就接着发；手动停掉的留在队里等你决定
      if (s.queued && (!wasStopped || steer)) setTimeout(() => this.sendQueued(projectDir), 300);
    };
    proc.on("error", (e) => done(-1, e.message));
    proc.on("close", (code) => done(code));
  }

  // ---------- 每一步可撤销：发之前拍一份项目里的文字文件，回完对比 ----------
  snapshot(p) {
    const out = new Map();
    const skip = new Set(["_runs", "_chat", "assets", "node_modules", ".git", "raw"]);
    const walk = (rel, depth) => {
      for (const d of listDir(this.store.abs(rel))) {
        const r = `${rel}/${d.name}`;
        if (d.isDirectory()) { if (!skip.has(d.name) && depth < 4) walk(r, depth + 1); continue; }
        if (!/\.(md|html?|txt|json|csv|ya?ml)$/i.test(d.name)) continue;
        try { const st = require("fs").statSync(this.store.abs(r)); if (st.size > 1.5e6) continue; } catch { continue; }
        out.set(r, readText(this.store.abs(r)));
      }
    };
    walk(p.dir, 0);
    return out;
  }

  recordChanges(p, cur, before, after = this.snapshot(p)) {
    const files = [];
    for (const [rel, text] of after) { const b = before.has(rel) ? before.get(rel) : null; if (b !== text) files.push({ rel, before: b, after: text }); }
    for (const [rel, text] of before) if (!after.has(rel)) files.push({ rel, before: text, after: null });
    if (!files.length) return;
    const stamp = runStamp();
    writeText(this.store.abs(`${this.chatDir(p.dir)}/_undo/${stamp}.json`), JSON.stringify({ at: nowStamp(), files }));
    cur.undo = stamp;
    cur.changes = files.map((f) => ({ rel: f.rel, ...diffStat(f.before || "", f.after || ""), created: f.before == null }));
    for (const f of files) if (!cur.files.includes(f.rel)) cur.files.push(f.rel);
  }

  // 撤销某一条回复做的改动；之后又被改过的文件先列出来让作者确认
  undoPlan(projectDir, msg) {
    const rec = JSON.parse(readText(this.store.abs(`${this.chatDir(projectDir)}/_undo/${msg.undo}.json`)) || "null");
    if (!rec) throw new Error("找不到这一步的改动记录");
    const conflicts = rec.files.filter((f) => (readText(this.store.abs(f.rel)) ?? null) !== f.after).map((f) => f.rel);
    return { rec, conflicts };
  }

  async undo(projectDir, msg, rec) {
    for (const f of rec.files) {
      if (f.before == null) this.plugin.trash(f.rel);
      else writeText(this.store.abs(f.rel), f.before);
    }
    msg.undone = true;
    const pp = this.project(projectDir);
    if (pp) this.store.logAction(pp, "chat", `撤销了 AI 对话的一步：${rec.files.map((f) => f.rel.replace(projectDir + "/", "")).join("、")}`);
    const s = this.session(projectDir);
    this.save(s);
    this.notify(projectDir);
    this.plugin.refreshViews(true);
  }

  // ---------- 上传：任何地方的文件、拖进来的文件，都归到项目的上下文 _context/files/ ----------
  // items: [{ path?: 绝对路径, vault?: 库内路径, name, data?: ArrayBuffer }]；返回库内路径列表
  async importFiles(projectDir, items) {
    const p = this.project(projectDir);
    if (!p && !isGlobalKey(projectDir)) throw new Error("项目不存在");
    const fsx = require("fs");
    const destDir = p ? `${p.dir}/_context/files` : `${this.chatDir(projectDir)}/files`;
    fsx.mkdirSync(this.store.abs(destDir), { recursive: true });
    const out = [], copied = [];
    for (const it of items) {
      if (it.vault && p && it.vault.startsWith(p.dir + "/")) { out.push(it.vault); continue; } // 已经在项目里，直接带上
      const name = String(it.name || path.basename(it.path || it.vault || "file")).replace(/[\\/:*?"<>|]/g, "_");
      let rel = `${destDir}/${name}`, k = 1;
      const ext = path.extname(name), stem = name.slice(0, name.length - ext.length);
      while (exists(this.store.abs(rel))) rel = `${destDir}/${stem}-${++k}${ext}`;
      const src = it.vault ? this.store.abs(it.vault) : it.path;
      if (src && exists(src)) {
        const st = fsx.statSync(src);
        if (st.isDirectory()) throw new Error(`「${name}」是文件夹，文件夹请用「上下文」模块挂载`);
        if (st.size > 300 * 1024 * 1024) throw new Error(`「${name}」超过 300MB，没复制`);
        fsx.copyFileSync(src, this.store.abs(rel));
      } else if (it.data) fsx.writeFileSync(this.store.abs(rel), Buffer.from(it.data));
      else continue;
      out.push(rel); copied.push(name);
    }
    if (copied.length && p) {
      this.store.logAction(p, "context", `上传了 ${copied.length} 个文件到上下文：${copied.join("、")}`);
    }
    return { files: out, copied, addedContext: !!p && copied.length > 0 && !p.modules.includes("context") };
  }

  stop(projectDir) {
    const s = this.sessions.get(projectDir);
    if (s?.proc) { s.stopped = true; s.proc.kill("SIGTERM"); }
  }

  // ---------- 逐步确认（Claude 的 --permission-prompt-tool 走这里） ----------
  requestApproval(projectDir, a) {
    const s = this.sessions.get(projectDir);
    if (!s?.running) return Promise.resolve({ behavior: "deny", message: "工作台里没有对应的进行中对话" });
    if (s.allowAll) return Promise.resolve({ behavior: "allow", updatedInput: a.input || {} });
    return new Promise((resolve) => {
      s.pending = { tool: a.tool_name, input: a.input || {}, resolve: (v) => resolve(v) };
      this.notify(projectDir);
    });
  }

  answer(projectDir, how) {
    const s = this.sessions.get(projectDir);
    if (!s?.pending) return;
    const pd = s.pending; s.pending = null;
    if (how === "all") s.allowAll = true;
    pd.resolve(how === "deny" ? { behavior: "deny", message: "作者拒绝了这一步，换个做法或者先问作者" } : { behavior: "allow", updatedInput: pd.input });
    const last = s.messages[s.messages.length - 1];
    if (last?.tools) last.tools.push({ kind: how === "deny" ? "deny" : "ok", text: `${how === "deny" ? "拒绝" : "允许"} ${pd.tool}` });
    this.notify(projectDir);
  }

  short(o) { const t = typeof o === "string" ? o : JSON.stringify(o || {}); return t.length > 90 ? t.slice(0, 90) + "…" : t; }

  rel(f) { const b = this.store.base + "/"; return String(f || "").startsWith(b) ? f.slice(b.length) : f; }

  addFile(cur, f) { const r = this.rel(f); if (r && !cur.files.includes(r)) cur.files.push(r); }

  // Claude 的流式片段：回复的字一个个出来；Write / Edit 的文件内容边写边显示
  handleStream(cur, e) {
    if (e.type === "content_block_start") {
      const b = e.content_block || {};
      if (b.type === "text") { cur._base = cur.text ? cur.text + (cur.text.endsWith("\n") ? "\n" : "\n\n") : ""; cur._acc = ""; }
      else if (b.type === "tool_use" && LIVE_TOOLS[b.name]) cur.live = { tool: b.name, json: "", path: "", text: "" };
      return;
    }
    if (e.type === "content_block_delta") {
      const d = e.delta || {};
      if (d.type === "text_delta") { cur._streamed = true; cur._acc = (cur._acc || "") + (d.text || ""); cur.text = (cur._base || "") + cur._acc; }
      else if (d.type === "input_json_delta" && cur.live) {
        cur.live.json += d.partial_json || "";
        const fp = grab(cur.live.json, "file_path");
        if (fp) cur.live.path = this.rel(fp);
        const t = grab(cur.live.json, LIVE_TOOLS[cur.live.tool]);
        if (t != null) cur.live.text = t;
      }
      return;
    }
    if (e.type === "content_block_stop" && cur.live) { cur.live = null; }
  }

  handleEvent(s, cur, ev) {
    if (ev.type === "stream_event" && ev.event) { this.handleStream(cur, ev.event); return; }
    // Claude Code
    if (ev.type === "system" && ev.subtype === "init") { s.cliSession = ev.session_id; this.plugin.caps?.noteClaudeInit(ev); this.plugin.models?.noteClaude(s._modelArg || "opus", ev.model); return; }
    if (ev.type === "assistant" && ev.message?.content) {
      for (const c of ev.message.content) {
        if (c.type === "text" && c.text && !cur._streamed) cur.text += (cur.text && !cur.text.endsWith("\n") ? "\n\n" : "") + c.text;
        if (c.type === "tool_use") {
          const n = c.name || "";
          const target = c.input?.file_path || c.input?.notebook_path || c.input?.command || c.input?.pattern || c.input?.path;
          const kind = n.startsWith("mcp__workbench__") ? "mcp" : EDIT_TOOLS.has(n) ? "edit" : READ_TOOLS.has(n) ? "read" : n === "Bash" ? "cmd" : "other";
          cur.tools.push({ kind, text: `${n.replace(/^mcp__workbench__/, "工作台·")} ${this.short(kind === "read" || kind === "edit" ? this.rel(target) : target || c.input)}` });
          if (kind === "edit" && target) { cur._edits = cur._edits || {}; cur._edits[c.id] = target; }
        }
      }
      const u = ev.message.usage;
      if (u) s.usage = { tokens: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0), window: s.usage?.window || s.window };
      return;
    }
    // 工具结果：改文件成功了才算「改了」
    if (ev.type === "user" && Array.isArray(ev.message?.content)) {
      for (const c of ev.message.content) if (c.type === "tool_result" && cur._edits?.[c.tool_use_id] && !c.is_error) this.addFile(cur, cur._edits[c.tool_use_id]);
      return;
    }
    if (ev.type === "result" && !ev.event) {
      if (ev.session_id) s.cliSession = ev.session_id;
      if (!cur.text && ev.result) cur.text = ev.result;
      const mu = ev.modelUsage && Object.values(ev.modelUsage)[0];
      if (mu?.contextWindow && s.usage) s.usage.window = mu.contextWindow;
      return;
    }
    // Gemini（agy）
    if (ev.event === "init") { s.cliSession = ev.conversation_id; return; }
    if (ev.event === "step_update") {
      const u = ev.step_update || {};
      if (u.step_type === "agent_response" && u.text_delta) cur.text += u.text_delta;
      else if (u.step_type && u.step_type !== "user_input" && u.step_type !== "agent_response" && u.state === "ACTIVE" && !u.text_delta) { const n = u.tool_name || u.step_type; cur.tools.push({ kind: /edit|write|replace|create/i.test(n) ? "edit" : /read|view|search|list|find|grep/i.test(n) ? "read" : /command|shell|run|exec/i.test(n) ? "cmd" : /workbench|mcp/i.test(n) ? "mcp" : "other", text: u.tool_name || u.step_type }); }
      if (u.usage?.total_tokens) s.usage = { tokens: u.usage.total_tokens, window: s.window };
      return;
    }
    if (ev.event === "result") {
      if (!cur.text && ev.result?.response) cur.text = ev.result.response;
      if (ev.result?.usage?.total_tokens) s.usage = { tokens: ev.result.usage.total_tokens, window: s.window };
      return;
    }
    // Codex
    if (ev.type === "thread.started") { s.cliSession = ev.thread_id; return; }
    if (ev.type === "item.completed" && ev.item) {
      const it = ev.item;
      if (it.type === "agent_message") cur.text += (cur.text ? "\n\n" : "") + it.text;
      else if (it.type === "command_execution") cur.tools.push({ kind: "cmd", text: `命令 ${this.short(it.command)}` });
      else if (it.type === "file_change") { const ps = (it.changes || []).map((c) => c.path); ps.forEach((x) => this.addFile(cur, x)); cur.tools.push({ kind: "edit", text: `改文件 ${this.short(ps.map((x) => this.rel(x)).join(", "))}` }); }
      else if (it.type === "mcp_tool_call") cur.tools.push({ kind: "mcp", text: `工作台·${it.tool || it.name || ""}` });
      return;
    }
    if (ev.type === "turn.completed" && ev.usage) { s.usage = { tokens: (ev.usage.input_tokens || 0) + (ev.usage.output_tokens || 0), window: s.window }; return; }
  }

  notify(projectDir, s) {
    if (s && this.sessions.get(projectDir) !== s) return;
    this.plugin.emit("chat", { key: projectDir });
  }
}

export { PERMISSIONS };
