// 工作台 MCP 服务：本机 HTTP（Streamable HTTP 的最简实现，只回 JSON，不开 SSE）
// 地址 http://127.0.0.1:{端口}/mcp/{token}，token 写在插件设置里，只监听本机。
import { fs, path, exists, readText, writeText, joinFrontmatter, updateFm, readFm, asList, today, nowStamp, safeName, listDir } from "./util";
import { ACCOUNTS_DIR, LAYOUT_SKILLS, PROVIDERS, TOPICS_DIR, WB_DIR, SKILL_MEMORY_DIR } from "./config";
import { buildPrompt, resolveSkill, runStamp, receiptPath, runsDir } from "./runner";
import { chatModulePrompt } from "./turn";
import { countDoc, RULES as WORD_RULES } from "./wordcount";

const str = (d) => ({ type: "string", description: d });
const arr = (d) => ({ type: "array", items: { type: "string" }, description: d });

// 只读工具：只读模式（plan）下各家模型只放行这些
export const READONLY_TOOLS = ["list_projects", "get_project", "get_module_rules", "list_series", "list_my_tasks", "team_status", "run_checks", "list_library", "count_words"];

// 用户自己攒的 skill 经验放在写作库里（skill 目录里的 memory/LESSONS.md 是内置的，只读）
// 和 data.js 的 skillMemoryRel 同一个位置（config.js 的 SKILL_MEMORY_DIR）
export const skillMemoryDir = (skill) => `${SKILL_MEMORY_DIR}/${skill}`;

export const TOOLS = [
  { name: "list_projects", description: "列出写作项目（标题、账号、状态、系列、各模块状态）。", inputSchema: { type: "object", properties: { account: str("账号文件夹名（01_Accounts 下的目录名）"), status: str("状态，如 在写、待发"), query: str("标题关键词") } } },
  { name: "get_project", description: "读取一个写作项目的完整状态：账号、排版配置、调研、系列、每个模块的状态、产出文件、回执、待办和建议更新。", inputSchema: { type: "object", properties: { project: str("项目路径（01_Accounts/…/Drafts/xxx）或文件夹名") }, required: ["project"] } },
  { name: "get_module_rules", description: "拿到某个模块该怎么做：用哪个 skill（skill_path 是它的目录，先读里面的 SKILL.md）、什么模型、任务说明、读哪些输入、产出放哪。做某个模块的事之前先调用它，比如排版要用账号配置的排版 skill 和主题。", inputSchema: { type: "object", properties: { module: str("模块 id：research topic brief plan draft write review_loop practice context cover layout publish derive"), project: str("项目路径或文件夹名") }, required: ["module"] } },
  { name: "submit_receipt", description: "某个模块的事做完后交回执，工作台上对应模块会更新为已完成，并显示待办。outputs 写这次新建或改过的文件（相对库根目录）。它会自己写回执文件、在 _runs/log.md 记一行，不要再手写回执和日志。", inputSchema: { type: "object", properties: { project: str("项目路径或文件夹名"), module: str("模块 id"), status: { type: "string", enum: ["done", "partial", "failed"] }, outputs: arr("产出文件路径，相对库根目录"), needs_user: arr("需要作者手动处理的事"), summary: str("一两句话说做了什么") }, required: ["project", "module", "status", "outputs", "summary"] } },
  { name: "update_project", description: "修改项目信息：状态、标题、标签、系列、调研、负责人、桌面上的模块。", inputSchema: { type: "object", properties: { project: str("项目路径或文件夹名"), status: str("看板状态"), title: str("标题"), tags: arr("内容类型标签"), series: str("系列目录，如 01_Accounts/{账号}/Series/{系列}；传空字符串表示移出系列"), research: arr("调研目录列表，如 02_Research/即梦5.5"), owner: str("负责人"), publish_at: str("排期：发布日期 YYYY-MM-DD，传空字符串取消"), draft_locked: { type: "boolean", description: "true 表示初稿定稿，false 重新打开讨论" }, add_modules: arr("加到桌面的模块 id"), remove_modules: arr("从桌面移走的模块 id") }, required: ["project"] } },
  { name: "run_module", description: "把某个模块放到后台运行（耗时的事，如下载入库、批量出图）。会按模块规则拼好提示词，日志和回执写进项目 _runs/。", inputSchema: { type: "object", properties: { project: str("项目路径或文件夹名"), module: str("模块 id"), extra: str("补充要求"), provider: { type: "string", enum: ["claude", "antigravity", "codex"] }, model: str("模型名") }, required: ["project", "module"] } },
  { name: "set_account_layout", description: "设置账号的排版 skill 和主题（写进账号的 _layout.md），之后排版模块按这个来。", inputSchema: { type: "object", properties: { account: str("账号文件夹名"), skill: str("排版 skill 名，如 bggg-creator-md2html、gzh-design"), theme: str("主题名，如 摸鱼绿") }, required: ["account"] } },
  { name: "create_topic", description: "在选题库新建一张选题卡（会出现在选题画布上）。", inputSchema: { type: "object", properties: { title: str("标题"), body: str("想法，100 字左右"), kind: { type: "string", enum: ["idea", "suggestion", "hot"] }, account: str("建议账号"), series: str("系列目录"), research: arr("关联调研目录") }, required: ["title"] } },
  { name: "count_words", description: "按工作台的口径数一个文件的字数（和作者在页面上看到的一样）。作者给了字数目标时，改完用它核对，不要自己估。", inputSchema: { type: "object", properties: { file: str("文件路径：相对库根目录，或相对 project 的路径，如 Pipeline/05-final.md"), project: str("项目路径或文件夹名（file 是相对项目的路径时填）") }, required: ["file"] } },
  { name: "add_lesson", description: "把一条可复用的经验记成某个 skill 的候选经验（写进写作库的 skill-memory/{skill}/inbox.md），等作者在工作台确认。", inputSchema: { type: "object", properties: { skill: str("skill 名"), lesson: str("经验，一句话"), reason: str("依据"), scope: str("general 或 account:账号"), project: str("项目路径") }, required: ["skill", "lesson"] } },
  { name: "add_module_note", description: "把作者在对话里说的、针对某个模块的想法记进这个模块的「我的想法」（{项目}/_notes/{模块}.md）。以后执行这个模块都会照做。作者说「这篇我想这样写」「排版要……」这类话时调用。", inputSchema: { type: "object", properties: { project: str("项目路径或文件夹名"), module: str("模块 id，比如 draft、layout、cover"), note: str("作者的想法，尽量保留原话") }, required: ["project", "module", "note"] } },
  { name: "propose_rule", description: "给某个账号提一条写作规则提案（比如作者反复删掉的写法、总是加上的东西），进账号的规则收件箱，作者在工作台确认后才生效。", inputSchema: { type: "object", properties: { account: str("账号文件夹名"), rule: str("规则，一句话，可执行"), evidence: str("依据：从哪看出来的"), project: str("相关项目路径") }, required: ["account", "rule", "evidence"] } },
  { name: "approve", description: "工作台内部用：「逐步确认」模式下替作者回答权限请求。不要主动调用。", inputSchema: { type: "object", properties: { tool_name: str("工具名"), input: { type: "object" }, tool_use_id: str("调用 id") }, required: ["tool_name"] } },
  { name: "list_series", description: "列出系列和每个系列的篇目、落地情况。", inputSchema: { type: "object", properties: { account: str("账号文件夹名") } } },
];

export class McpServer {
  constructor(plugin) { this.plugin = plugin; this.server = null; this.port = null; }
  get token() { return this.plugin.settings.mcpToken; }
  get url() { return this.port ? `http://127.0.0.1:${this.port}/mcp/${this.token}` : null; }

  start() {
    const http = require("http");
    const want = Number(this.plugin.settings.mcpPort) || 27245;
    const tryPort = (port, left) => {
      const srv = http.createServer((req, res) => this.handle(req, res));
      srv.once("error", (e) => { if (e.code === "EADDRINUSE" && left > 0) tryPort(port + 1, left - 1); else console.warn("[写作工作台] MCP 启动失败", e); });
      srv.listen(port, "127.0.0.1", () => { this.server = srv; this.port = port; });
    };
    tryPort(want, 5);
  }

  stop() { try { this.server?.close(); } catch {} this.server = null; this.port = null; }

  handle(req, res) {
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
    if (!req.url.startsWith(`/mcp/${this.token}`)) return send(404, { error: "not found" });
    if (req.method === "GET") { res.writeHead(405); return res.end(); }
    if (req.method === "DELETE") { res.writeHead(200); return res.end(); }
    if (req.method !== "POST") { res.writeHead(405); return res.end(); }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      let msg;
      try { msg = JSON.parse(body); } catch { return send(400, { jsonrpc: "2.0", error: { code: -32700, message: "parse error" } }); }
      let ctx = {};
      try { const sp = new URL(req.url, "http://127.0.0.1").searchParams; ctx.chat = sp.get("chat") || null; ctx.readonly = sp.get("ro") === "1"; } catch {}
      const handleOne = async (m) => {
        if (m.id === undefined || m.id === null) return null; // 通知
        try { return { jsonrpc: "2.0", id: m.id, result: await this.dispatch(m.method, m.params || {}, ctx) }; }
        catch (e) { return { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: e.message } }; }
      };
      if (Array.isArray(msg)) { const out = (await Promise.all(msg.map(handleOne))).filter(Boolean); return out.length ? send(200, out) : (res.writeHead(202), res.end()); }
      const out = await handleOne(msg);
      if (!out) { res.writeHead(202); return res.end(); }
      send(200, out);
    });
  }

  async dispatch(method, params, ctx = {}) {
    if (method === "initialize") return { protocolVersion: params.protocolVersion || "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "writing-workbench", version: this.plugin.manifest.version } };
    if (method === "ping") return {};
    if (method === "tools/list") return { tools: [...TOOLS, ...(this.plugin.extraTools || [])].filter((t) => !ctx.readonly || READONLY_TOOLS.includes(t.name)).map((t) => (READONLY_TOOLS.includes(t.name) ? { ...t, annotations: { readOnlyHint: true } } : t)) };
    if (method === "tools/call") {
      try {
        if (ctx.readonly && !READONLY_TOOLS.includes(params.name)) throw new Error(`现在是只读模式，不能用 ${params.name}`);
        const out = await this.call(params.name, params.arguments || {}, ctx);
        return { content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 2) }] };
      } catch (e) { return { content: [{ type: "text", text: `出错：${e.message}` }], isError: true }; }
    }
    throw new Error(`不支持的方法 ${method}`);
  }

  // ---------- 工具实现 ----------
  project(ref) {
    const store = this.plugin.scan();
    const r = String(ref || "").replace(/\/+$/, "");
    const p = store.projects.find((x) => x.dir === r) || store.projects.find((x) => x.slug === r) || store.projects.find((x) => r && x.dir.endsWith("/" + r));
    if (!p) throw new Error(`找不到项目 ${ref}，先用 list_projects 查`);
    return p;
  }
  module(id) {
    const m = this.plugin.config.modules.find((x) => x.id === id);
    if (!m) throw new Error(`没有模块 ${id}，可选：${this.plugin.config.modules.map((x) => x.id).join(" ")}`);
    return m;
  }

  summary(p) {
    const mods = {};
    for (const m of this.plugin.config.modules) {
      const s = p.moduleStates[m.id];
      if (!s || (s.state === "empty" && !p.modules.includes(m.id))) continue;
      mods[m.id] = { name: m.name, on_desk: p.modules.includes(m.id), state: s.state, outputs: s.outputs, stale_by: s.staleBy || undefined, score: s.score, receipt: s.receipt ? { status: s.receipt.status, needs_user: s.receipt.needs, summary: s.receipt.summary } : undefined };
    }
    return mods;
  }

  async call(name, a, ctx = {}) {
    const plugin = this.plugin, store = plugin.store;
    if (plugin.callExtra) { const r = await plugin.callExtra(name, a, ctx); if (r !== undefined) return r; }
    if (name === "add_module_note") {
      const p = this.project(a.project); this.module(a.module);
      const rel = store.addNote(p, a.module, a.note);
      plugin.dirty();
      return { ok: true, file: rel };
    }
    if (name === "propose_rule") {
      if (!store.account(a.account)) throw new Error(`没有账号 ${a.account}`);
      const n = store.addRuleProposals(a.account, [{ rule: String(a.rule).slice(0, 200), evidence: String(a.evidence || "").slice(0, 400), confidence: "中", source: "AI 对话", project: a.project }]);
      plugin.dirty();
      return { ok: true, added: n, note: n ? "已进收件箱，等作者确认" : "和已有规则重复，没加" };
    }
    if (name === "approve") {
      if (!ctx.chat) return JSON.stringify({ behavior: "deny", message: "没有对应的工作台对话" });
      return JSON.stringify(await plugin.chat.requestApproval(ctx.chat, a));
    }
    if (name === "list_projects") {
      store.scan();
      let ps = store.projects;
      if (a.account) ps = ps.filter((p) => p.account === a.account);
      if (a.status) ps = ps.filter((p) => p.status === a.status);
      if (a.query) ps = ps.filter((p) => (p.title + p.slug).toLowerCase().includes(String(a.query).toLowerCase()));
      return ps.map((p) => ({ project: p.dir, title: p.title, account: p.account, status: p.status, series: p.series || undefined, modules: Object.fromEntries(p.modules.map((id) => [id, p.moduleStates[id]?.state])) }));
    }
    if (name === "get_project") {
      const p = this.project(a.project);
      const acc = store.account(p.account);
      return { project: p.dir, title: p.title, account: p.account, account_name: acc?.name, status: p.status, tags: p.tags, series: p.series || undefined,
        research: p.research, topic: p.topic || undefined, context_dirs: p.contextDirs, brief_files: p.briefFiles,
        style_guide: `01_Accounts/${p.account}/_style-guide.md`, layout: acc?.layout, modules: this.summary(p), health: p.health.map((h) => h.text) };
    }
    if (name === "get_module_rules") {
      const m = this.module(a.module);
      const p = a.project ? this.project(a.project) : null;
      const stamp = runStamp();
      const skill = resolveSkill(store, p, m);
      const sd = skill ? store.skillDir(skill) : null;
      return { module: m.id, name: m.name, skill, skill_path: sd ? (sd.startsWith(store.base + "/") ? sd.slice(store.base.length + 1) : sd) : undefined, provider: m.provider, model: m.model, mode: m.mode, task: m.task,
        reads: m.reads, writes: (m.writes || []).map((w) => (p && !w.startsWith("@") ? `${p.dir}/${w}` : w)),
        layout: p && m.id === "layout" ? store.account(p.account)?.layout : undefined,
        author_notes: p ? store.notesText(p, m.id) || undefined : undefined,
        account_rules: p ? store.rulesText(p.account) || undefined : undefined,
        wechat: p && m.id === "publish" ? { alias: store.account(p.account)?.wechatAlias, author: store.account(p.account)?.wechatAuthor || undefined, credentials: store.account(p.account)?.wechatReady ? "已配置" : "没配：先告诉作者，请他在工作台的 设置 → 账号 里填 AppID 和 AppSecret（存在本机 ~/.content-workbench/secrets/wechat.env），不要自己去找或改凭证文件" } : undefined,
        note: "做完后调用 submit_receipt 交回执，工作台上的模块才会更新；它会写回执文件和 _runs/log.md，不要再手写。可复用的做法用 add_lesson 记。",
        full_prompt: chatModulePrompt(buildPrompt(store, p, m, "", stamp), { mcp: true }) };
    }
    if (name === "submit_receipt") {
      const p = this.project(a.project), m = this.module(a.module);
      const rel = receiptPath(p, m, runStamp());
      const outputs = asList(a.outputs).map((o) => String(o).replace(/^\/+/, "").replace(store.base + "/", ""));
      const missing = outputs.filter((o) => !exists(store.abs(o)));
      writeText(store.abs(rel), joinFrontmatter({ module: m.id, skill: resolveSkill(store, p, m), status: a.status || "done", outputs, needs_user: asList(a.needs_user), via: "AI 对话" }, `\n${a.summary || ""}\n`));
      fs.appendFileSync(path.join(p.abs, "_runs/log.md"), `- ${nowStamp()} | ${m.id} | ${resolveSkill(store, p, m)} | ${a.summary || "交回执"}（AI 对话）\n`);
      if (!p.modules.includes(m.id) && !m.hidden) updateFm(path.join(p.abs, "project.md"), { modules: [...p.modules, m.id] });
      plugin.dirty();
      const after = this.project(p.dir).moduleStates[m.id];
      return { ok: true, receipt: rel, module_state: after.state, outputs_recognized: after.outputs, missing_files: missing.length ? missing : undefined };
    }
    if (name === "update_project") {
      const p = this.project(a.project);
      // 模型给的值也不可信：逐项校验，不认的直接报错
      const patch = {};
      const statuses = plugin.config.settings.statuses;
      if (a.status !== undefined) { if (a.status && !statuses.includes(a.status)) throw new Error(`状态只能是：${statuses.join("、")}`); patch.status = a.status || undefined; }
      if (a.title !== undefined) patch.title = String(a.title || "").slice(0, 120) || undefined;
      if (a.owner !== undefined) patch.owner = String(a.owner || "").slice(0, 40) || undefined;
      if (a.tags) patch.tags = asList(a.tags).map((x) => String(x).slice(0, 20)).slice(0, 12);
      if (a.research) { const bad = asList(a.research).filter((r) => !exists(store.abs(String(r).replace(/\/$/, "")))); if (bad.length) throw new Error(`调研目录不存在：${bad.join("、")}`); patch.research = asList(a.research); }
      if (a.series !== undefined) { if (a.series && !store.series.some((x) => x.dir === a.series)) throw new Error(`没有这个系列：${a.series}，先用 list_series 查`); patch.series = a.series || undefined; }
      if (a.publish_at !== undefined) { if (a.publish_at && !/^\d{4}-\d{2}-\d{2}$/.test(a.publish_at)) throw new Error("publish_at 格式是 YYYY-MM-DD"); patch.publish_at = a.publish_at || undefined; }
      if (a.draft_locked !== undefined) patch.draft_locked = a.draft_locked ? nowStamp() : undefined;
      const known = new Set(plugin.config.modules.map((m) => m.id));
      const badMods = [...asList(a.add_modules), ...asList(a.remove_modules)].filter((x) => !known.has(x));
      if (badMods.length) throw new Error(`没有这些模块：${badMods.join("、")}`);
      let mods = [...p.modules];
      for (const x of asList(a.add_modules)) if (!mods.includes(x)) mods.push(x);
      mods = mods.filter((x) => !asList(a.remove_modules).includes(x));
      if (a.add_modules || a.remove_modules) patch.modules = mods;
      const file = path.join(p.abs, "project.md");
      if (!exists(file)) writeText(file, joinFrontmatter({ account: p.account, status: p.status, modules: p.modules }, `\n# ${p.title}\n`));
      updateFm(file, patch);
      if (Object.keys(patch).length) store.logAction(p, "project", `AI 改了项目信息：${Object.entries(patch).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(",") : v ?? "空"}`).join("；").slice(0, 200)}`);
      plugin.dirty();
      return { ok: true, changed: Object.keys(patch) };
    }
    if (name === "run_module") {
      const p = this.project(a.project), m = this.module(a.module);
      const provider = a.provider || (m.provider && m.provider !== "none" ? m.provider : "claude");
      const model = a.model || (provider === m.provider ? m.model : PROVIDERS[provider].models[0]);
      const stamp = runStamp();
      const run = plugin.runner.start({ project: p, module: m, provider, model, prompt: buildPrompt(store, p, m, a.extra || "", stamp), skill: resolveSkill(store, p, m), stamp });
      return run ? { ok: true, log: run.logRel, receipt: receiptPath(p, m, stamp) } : { ok: false };
    }
    if (name === "set_account_layout") {
      const acc = store.scan().account(a.account);
      if (!acc) throw new Error(`没有账号 ${a.account}`);
      if (a.skill && !store.skillDir(a.skill)) throw new Error(`找不到 skill ${a.skill}`);
      const f = store.abs(`${acc.dir}/_layout.md`);
      const patch = {}; if (a.skill) patch.skill = a.skill; if (a.theme !== undefined) patch.theme = a.theme;
      if (!exists(f)) writeText(f, joinFrontmatter({ skill: a.skill || LAYOUT_SKILLS[0], theme: a.theme || "" }, `\n# ${acc.name} 排版配置\n`));
      else updateFm(f, patch);
      plugin.dirty();
      return { ok: true, layout: readFm(f) };
    }
    if (name === "create_topic") {
      const rel = plugin.createTopicCard({ title: a.title, kind: a.kind || "idea", account: a.account, series: a.series, research: asList(a.research), source: "AI 对话", body: a.body || "" });
      if (!rel) return { ok: false, reason: "同名选题卡已存在" };
      store.scan();
      plugin.dirty();
      return { ok: true, topic: rel };
    }
    if (name === "count_words") {
      const p = a.project ? this.project(a.project) : null;
      const raw = String(a.file || "").replace(/^\/+/, "").replace(store.base + "/", "");
      const rel = p && !raw.startsWith(p.dir + "/") && exists(store.abs(`${p.dir}/${raw}`)) ? `${p.dir}/${raw}` : raw;
      const abs = path.resolve(store.abs(rel));
      if (!abs.startsWith(path.resolve(store.base) + path.sep)) throw new Error("只能数写作库里的文件");
      const text = readText(abs);
      if (text == null) throw new Error(`找不到 ${rel}`);
      const rule = plugin.wordRule?.() || "wechat";
      const c = countDoc(text, { html: /\.html?$/i.test(rel), rule });
      return { file: rel, words: c.total, rule: (WORD_RULES[c.rule] || WORD_RULES.wechat).desc, form: c.form };
    }
    if (name === "add_lesson") {
      if (!store.skillDir(a.skill)) throw new Error(`找不到 skill ${a.skill}`);
      const rel = `${skillMemoryDir(a.skill)}/inbox.md`;
      const f = store.abs(rel);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      const old = readText(f) || "# 候选经验\n";
      writeText(f, `${old.trimEnd()}\n\n## ${nowStamp()} | scope: ${a.scope || "general"}\n- 经验：${a.lesson}\n- 依据：${a.reason || "AI 对话"}\n- 项目：${a.project || "无"}\n`);
      plugin.dirty();
      return { ok: true, inbox: rel };
    }
    if (name === "list_series") {
      store.scan();
      return store.series.filter((s) => !a.account || s.account === a.account).map((s) => ({ series: s.dir, name: s.name, account: s.account, members: s.members.map((m) => ({ no: m.no, title: m.title, kind: m.kind, status: m.status, project: m.project?.dir })) }));
    }
    throw new Error(`没有工具 ${name}`);
  }
}
