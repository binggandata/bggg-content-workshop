// 稿件：状态、角色、权限、派活、提交、审稿。所有任务信息都写在稿件的 project.md 里。
import { fs, path, exists, readText, writeText, splitFrontmatter, joinFrontmatter, updateFm, readFm, listDir, asList, mtime, nowStamp, today, slugify, safeName } from "./core/util";
import { STAGES, STATUSES, stagesOf, articleStatus, nextStep, legacyStatus, draftProgress, weekRange } from "./core/flow";
import { runGates, gateSummary, parseForbidden } from "./core/gates";
import { readReview, writeReview, allReviews } from "./core/review";
import { countDoc } from "./core/wordcount";
import { TOPICS_DIR } from "./core/config";
import { runStamp } from "./core/runner";

const FINAL = ["Pipeline/05-final.md", "Pipeline/03-edited.md", "05-final.md", "03-edited.md"];
const DRAFT = ["Pipeline/01-draft.md", "01-draft.md"];
const pick = (p, list) => list.find((f) => exists(path.join(p.abs, f))) || null;
const RESEARCH_LABEL = { 已提炼: "可用", 待提炼: "整理中", 建库中: "整理中", 素材: "整理中" };

export class Articles {
  constructor(host) { this.host = host; }
  get store() { return this.host.store; }
  get team() { return this.host.team; }
  get config() { return this.host.config; }

  find(dir) {
    const d = String(dir || "").replace(/\/+$/, "");
    const p = this.store.projects.find((x) => x.dir === d) || this.store.projects.find((x) => x.slug === d);
    if (!p) throw new Error(`找不到稿件 ${dir}`);
    return p;
  }

  // ---------- 角色 ----------
  people(p) {
    const fm = p.fm || {};
    const leader = this.team.leader();
    const writer = (fm.assignee && this.team.get(fm.assignee)) || (fm.owner && this.team.byName(fm.owner)) || leader;
    const reviewer = (fm.reviewer && this.team.get(fm.reviewer)) || leader;
    return { writer, reviewer, leader };
  }

  roles(p, me) {
    const { writer, reviewer } = this.people(p);
    return { isWriter: !!me && writer?.id === me.id, isReviewer: !!me && reviewer?.id === me.id, isLeader: me?.role === "leader" };
  }

  uploaded(p) { return readFm(path.join(p.abs, "Pipeline/06-wechat-upload.md")).status === "uploaded"; }

  status(p) { p.uploaded = this.uploaded(p); return articleStatus(p, { today: today() }); }

  // 改正文的人：在写、要改时只有作者；待审时谁都不改；待发时作者或负责人；已发只有负责人
  canEdit(p, me, status = this.status(p)) {
    const r = this.roles(p, me);
    if (status === "待审") return false;
    if (status === "已发") return r.isLeader;
    if (status === "待发") return r.isWriter || r.isLeader;
    return r.isWriter;
  }

  openComments(p) {
    const n = Number(p.fm?.round) || 0;
    const r = n ? readReview(this.store.base, p.dir, n) : null;
    return r && r.decision === "退回" ? r.comments.filter((c) => !c.done).length : 0;
  }

  // 字数（公众号口径）：终稿优先，没有就看初稿；chars / form 给篇幅判断用
  form(p) {
    const f = pick(p, [...FINAL, ...DRAFT]);
    if (!f) return null;
    const c = countDoc(readText(path.join(p.abs, f)), { rule: this.host.wordRule() });
    return { chars: c.total, form: c.form, file: `${p.dir}/${f}` };
  }

  // 排好版的 HTML：粘进公众号后台的就是它，字数以它为准
  layoutHtml(p) {
    return listDir(path.join(p.abs, "Pipeline")).filter((d) => d.isFile() && d.name.endsWith(".html") && !/预览|preview/i.test(d.name)).map((d) => `${p.dir}/Pipeline/${d.name}`).sort((a, b) => mtime(this.store.abs(b)) - mtime(this.store.abs(a)))[0] || null;
  }

  words(p) {
    const f = this.form(p);
    const h = this.layoutHtml(p);
    const html = h ? { file: h, total: countDoc(readText(this.store.abs(h)), { html: true, rule: this.host.wordRule() }).total } : null;
    return f ? { ...f, html, rule: this.host.wordRule() } : html ? { chars: html.total, form: html.total >= 2500 ? "长文" : "短文", file: h, html, rule: this.host.wordRule() } : null;
  }

  summary(p, me) {
    const status = this.status(p);
    const { writer, reviewer } = this.people(p);
    const r = this.roles(p, me);
    const comments = status === "要改" ? this.openComments(p) : 0;
    const fm = p.fm || {};
    return {
      dir: p.dir, title: p.title, account: p.account, accountName: p.accountName, status,
      writer: writer ? { id: writer.id, name: writer.name } : null, reviewer: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
      due: fm.due ? String(fm.due).slice(0, 10) : "", length: fm.length || "", publish_at: fm.publish_at ? String(fm.publish_at).slice(0, 10) : "",
      series: p.series || "", seriesName: p.series ? this.store.seriesOf(p.series)?.name || p.series.split("/").pop() : "",
      stages: stagesOf(p, this.config.modules).map((s) => ({ id: s.id, name: s.name, state: s.state })),
      next: nextStep(status, { ...r, comments }), round: Number(fm.round) || 0, comments,
      score: p.moduleStates?.write?.score ?? null, tags: p.tags, published: !!p.published,
      updated: p.timeline?.[0]?.t || mtime(path.join(p.abs, "project.md")), mine: r.isWriter, reviewMine: r.isReviewer,
    };
  }

  detail(p, me) {
    const s = this.summary(p, me);
    const r = this.roles(p, me);
    const fm = p.fm || {};
    const rel = (f) => (f ? `${p.dir}/${f}` : null);
    const draft = pick(p, DRAFT), final = pick(p, FINAL);
    const html = listDir(path.join(p.abs, "Pipeline")).filter((d) => d.isFile() && d.name.endsWith(".html")).map((d) => `${p.dir}/Pipeline/${d.name}`)
      .concat(listDir(p.abs).filter((d) => d.isFile() && d.name.endsWith(".html")).map((d) => `${p.dir}/${d.name}`));
    const imgs = (sub) => listDir(path.join(p.abs, sub)).filter((d) => d.isFile() && /\.(png|jpe?g|webp|gif)$/i.test(d.name)).map((d) => `${p.dir}/${sub}/${d.name}`);
    const covers = [...imgs("assets"), ...imgs("Pipeline/assets")].sort((a, b) => (/cover/i.test(b) ? 1 : 0) - (/cover/i.test(a) ? 1 : 0));
    // 一鱼多吃：Derivatives/ 下每个子目录是一种形式，根目录的散文件归到 name ""
    const dv = path.join(p.abs, "Derivatives");
    const docs = (sub) => listDir(path.join(dv, sub)).filter((d) => d.isFile() && !d.name.startsWith(".")).map((d) => ({ path: `${p.dir}/Derivatives/${sub ? sub + "/" : ""}${d.name}`, t: mtime(path.join(dv, sub, d.name)) }));
    const derive = listDir(dv).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => ({ name: d.name, files: docs(d.name) }));
    const loose = docs("");
    if (loose.length) derive.push({ name: "", files: loose });
    const ctxFiles = listDir(path.join(p.abs, "_context/files")).filter((d) => d.isFile()).map((d) => `${p.dir}/_context/files/${d.name}`);
    const brief = listDir(path.join(p.abs, "_brief")).filter((d) => d.isFile()).map((d) => `${p.dir}/_brief/${d.name}`);
    const topic = p.topic && exists(this.store.abs(p.topic)) ? { path: p.topic, body: splitFrontmatter(readText(this.store.abs(p.topic))).body.trim().slice(0, 3000) } : null;
    const research = p.research.map((d) => {
      const x = this.store.research.find((y) => y.dir === String(d).replace(/\/$/, ""));
      return x ? { dir: x.dir, name: x.name, files: x.files, pending: x.pending, status: RESEARCH_LABEL[x.status] || "整理中" } : { dir: d, name: String(d).split("/").pop(), missing: true };
    });
    const upload = readFm(path.join(p.abs, "Pipeline/06-wechat-upload.md"));
    const status = s.status;
    const draftText = draft ? readText(path.join(p.abs, draft)) : "";
    const modules = this.config.modules.filter((m) => !m.hidden).map((m) => ({ id: m.id, name: m.name, stage: STAGES.find((st) => st.modules.includes(m.id))?.id || "", provider: m.provider, model: m.model, skill: m.skill, mode: m.mode, desc: m.desc || "" }));
    return {
      ...s, task: fm.task || "", topic, research, draftLocked: p.draftLocked || null, fromChat: fm.from_chat || null,
      stagesFull: stagesOf(p, this.config.modules),
      files: { draft: rel(draft), final: rel(final), critique: rel(pick(p, ["Pipeline/02-critique.md", "02-critique.md"])), score: rel(pick(p, ["Pipeline/04-score.md", "04-score.md"])),
        plan: rel(pick(p, ["Pipeline/00-plan.md"])), html, covers: covers.slice(0, 24), derive, context: ctxFiles, brief },
      draftProgress: draftProgress(draftText), form: this.form(p), words: this.words(p),
      upload: upload.status ? { status: upload.status, media_id: upload.media_id || "", date: upload.date ? String(upload.date) : "" } : null,
      reviews: allReviews(this.store.base, p.dir),
      perms: { canEdit: this.canEdit(p, me, status), canSubmit: r.isWriter && ["待开始", "在写", "要改"].includes(status), canReview: r.isReviewer && status === "待审", canPublish: r.isLeader && ["待发", "已发"].includes(status), canAssign: r.isLeader, isWriter: r.isWriter, isReviewer: r.isReviewer, isLeader: r.isLeader },
      timeline: (p.timeline || []).slice(0, 60).map((e) => ({ t: e.t, module: e.module, text: e.text })),
      modules, health: p.health.map((h) => h.text),
    };
  }

  // ---------- 列表 ----------
  list(me, { scope = "all", account = "", includePublished = false } = {}) {
    let ps = this.store.projects.filter((p) => includePublished || !p.published);
    if (account) ps = ps.filter((p) => p.account === account);
    let out = ps.map((p) => this.summary(p, me));
    if (scope === "mine") out = out.filter((a) => a.mine || a.reviewMine);
    return out.sort((a, b) => b.updated - a.updated);
  }

  home(me) {
    const all = this.list(me, { includePublished: false });
    const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || b.updated - a.updated;
    const todo = all.filter((a) => a.mine && ["待开始", "要改"].includes(a.status)).sort(byDue);
    const review = all.filter((a) => a.reviewMine && a.status === "待审").sort(byDue);
    const writing = all.filter((a) => a.mine && a.status === "在写").sort((a, b) => b.updated - a.updated);
    const ship = me?.role === "leader" ? all.filter((a) => a.status === "待发").sort((a, b) => (a.publish_at || "9999").localeCompare(b.publish_at || "9999")) : [];
    return { todo, review, writing, ship, week: this.week() };
  }

  week() {
    const { from, to } = weekRange();
    let short = 0, long = 0;
    const list = [];
    for (const p of this.store.projects) {
      const d = p.fm?.publish_at ? String(p.fm.publish_at).slice(0, 10) : "";
      if (!d || d < from || d > to) continue;
      const f = this.form(p)?.form;
      if (f === "长文") long++; else short++;
      list.push({ dir: p.dir, title: p.title, date: d, form: f || "短文" });
    }
    return { from, to, short, long, list, target: { short: 3, long: 2 } };
  }

  teamStatus(me) {
    const all = this.list(me, { includePublished: false });
    const members = this.team.list().map((m) => {
      const mine = all.filter((a) => a.writer?.id === m.id);
      const count = Object.fromEntries(STATUSES.map((s) => [s, mine.filter((a) => a.status === s).length]));
      return { ...m, count, reviewing: all.filter((a) => a.reviewer?.id === m.id && a.status === "待审").length };
    });
    return { members, week: this.week(), review: all.filter((a) => a.status === "待审"), statuses: STATUSES };
  }

  // ---------- 排期 ----------
  schedule(month) {
    const [y, mo] = String(month || today().slice(0, 7)).split("-").map(Number);
    const key = `${y}-${String(mo).padStart(2, "0")}`;
    const days = {};
    const push = (d, x) => { (days[d] = days[d] || []).push(x); };
    for (const p of this.store.projects) {
      const d = p.fm?.publish_at ? String(p.fm.publish_at).slice(0, 10) : "";
      if (d.startsWith(key)) push(d, { kind: "article", dir: p.dir, title: p.title, account: p.account, status: this.status(p), form: this.form(p)?.form || "" });
    }
    for (const a of this.store.accounts) for (const art of a.articles) {
      const m = String(art.time || "").match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (!m) continue;
      const d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
      if (d.startsWith(key)) push(d, { kind: "history", title: art.title, account: a.id, accountName: a.name, reads: art.reads, form: art.form });
    }
    const unscheduled = this.store.projects.filter((p) => !p.published && !p.fm?.publish_at && ["待发", "待审", "在写", "要改"].includes(this.status(p)))
      .map((p) => ({ dir: p.dir, title: p.title, account: p.account, accountName: p.accountName, status: this.status(p), form: this.form(p)?.form || "" }))
      .sort((a, b) => STATUSES.indexOf(b.status) - STATUSES.indexOf(a.status));
    return { month: key, days, unscheduled };
  }

  // ---------- 改 project.md（同步旧 status，旧插件还能读） ----------
  writeFm(p, patch, logText) {
    const file = path.join(p.abs, "project.md");
    if (!exists(file)) writeText(file, joinFrontmatter({ account: p.account, modules: p.modules }, `\n# ${p.title}\n\n`));
    if (patch.stage) patch.status = legacyStatus(patch.stage, this.config.settings.statuses);
    updateFm(file, patch);
    if (logText) this.store.logAction(p, "project", logText);
    this.host.dirty();
  }

  // ---------- 立项 / 派活 ----------
  create(me, a) {
    const title = String(a.title || "").trim().slice(0, 120);
    if (!title) throw new Error("要有标题");
    const acc = this.store.account(a.account);
    if (!acc) throw new Error(`没有账号 ${a.account}，可选：${this.store.accounts.map((x) => x.id).join("、")}`);
    const assignee = a.assignee ? (this.team.get(a.assignee) || this.team.byName(a.assignee)) : me;
    if (!assignee) throw new Error(`团队里没有 ${a.assignee}`);
    if (assignee.id !== me.id && me.role !== "leader") throw new Error("只有负责人能把稿件派给别人");
    const reviewer = a.reviewer ? (this.team.get(a.reviewer) || this.team.byName(a.reviewer)) : this.team.leader();
    if (a.length && !["短文", "长文"].includes(a.length)) throw new Error("篇幅只能是短文或长文");
    if (a.due && !/^\d{4}-\d{2}-\d{2}$/.test(a.due)) throw new Error("截稿日格式是 YYYY-MM-DD");
    const research = asList(a.research).map((r) => String(r).replace(/\/$/, ""));
    const bad = research.filter((r) => !exists(this.store.abs(r)));
    if (bad.length) throw new Error(`资料库不存在：${bad.join("、")}`);
    let slug = slugify(a.slug || title) || `p-${runStamp().replace("-", "")}`;
    let dir = `${acc.dir}/Drafts/${slug}`, k = 1;
    while (exists(this.store.abs(dir))) dir = `${acc.dir}/Drafts/${slug}-${++k}`;
    const s = this.config.settings;
    const modules = a.length === "长文" ? (s.presets?.["实操教程"] || s.default_modules) : (s.default_modules || ["topic", "draft", "write"]);
    writeText(this.store.abs(`${dir}/project.md`), joinFrontmatter({
      account: acc.id, title, stage: "待开始", status: legacyStatus("待开始", s.statuses), assignee: assignee.id, reviewer: reviewer?.id || undefined,
      due: a.due || undefined, length: a.length || undefined, task: a.task ? String(a.task).slice(0, 2000) : undefined,
      topic: a.topic || undefined, research: research.length ? research : undefined, series: a.series || undefined,
      modules, created: today(), created_by: me.id,
    }, `\n# ${title}\n`));
    fs.mkdirSync(this.store.abs(`${dir}/Pipeline`), { recursive: true });
    fs.mkdirSync(this.store.abs(`${dir}/_runs`), { recursive: true });
    fs.appendFileSync(this.store.abs(`${dir}/_runs/log.md`), `# 运行日志\n\n- ${nowStamp()} | project | 工作台 | ${me.name}${assignee.id === me.id ? "立项" : `派给 ${assignee.name}`}${a.due ? `，${a.due} 交` : ""}\n`);
    if (a.topic && exists(this.store.abs(a.topic))) {
      const t = this.store.abs(a.topic);
      updateFm(t, { status: "adopted", projects: [...asList(readFm(t).projects), dir] });
    }
    this.host.dirty(true);
    return dir;
  }

  update(me, dir, a) {
    const p = this.find(dir);
    const r = this.roles(p, me);
    const leaderOnly = ["assignee", "reviewer", "due", "length", "task", "account", "publish_at", "stage"];
    for (const k of leaderOnly) if (a[k] !== undefined && !r.isLeader) throw new Error("这项只有负责人能改");
    if (!r.isLeader && !r.isWriter) throw new Error("你不是这篇的作者");
    const patch = {}, said = [];
    if (a.title !== undefined) { patch.title = String(a.title).trim().slice(0, 120) || undefined; said.push(`标题改成「${patch.title}」`); }
    if (a.assignee !== undefined) { const m = this.team.get(a.assignee); if (!m) throw new Error("没有这个成员"); patch.assignee = m.id; said.push(`作者改成 ${m.name}`); }
    if (a.reviewer !== undefined) { const m = this.team.get(a.reviewer); if (!m) throw new Error("没有这个成员"); patch.reviewer = m.id; said.push(`审稿人改成 ${m.name}`); }
    if (a.due !== undefined) { if (a.due && !/^\d{4}-\d{2}-\d{2}$/.test(a.due)) throw new Error("截稿日格式是 YYYY-MM-DD"); patch.due = a.due || undefined; said.push(a.due ? `截稿 ${a.due}` : "取消了截稿日"); }
    if (a.publish_at !== undefined) { if (a.publish_at && !/^\d{4}-\d{2}-\d{2}$/.test(a.publish_at)) throw new Error("排期格式是 YYYY-MM-DD"); patch.publish_at = a.publish_at || undefined; said.push(a.publish_at ? `排期 ${a.publish_at}` : "取消了排期"); }
    if (a.length !== undefined) { if (a.length && !["短文", "长文"].includes(a.length)) throw new Error("篇幅只能是短文或长文"); patch.length = a.length || undefined; said.push(`篇幅 ${a.length || "不限"}`); }
    if (a.task !== undefined) { patch.task = String(a.task).slice(0, 2000) || undefined; said.push("改了任务单"); }
    if (a.account !== undefined) { if (!this.store.account(a.account)) throw new Error("没有这个账号"); patch.account = a.account; said.push(`账号改成 ${a.account}`); }
    if (a.research !== undefined) {
      const list = asList(a.research).map((x) => String(x).replace(/\/$/, ""));
      const bad = list.filter((x) => !exists(this.store.abs(x))); if (bad.length) throw new Error(`资料库不存在：${bad.join("、")}`);
      patch.research = list.length ? list : undefined; said.push("改了挂的资料");
    }
    if (a.series !== undefined) { if (a.series && !this.store.series.some((x) => x.dir === a.series)) throw new Error("没有这个系列"); patch.series = a.series || undefined; said.push("改了系列"); }
    if (a.stage !== undefined) { if (!STATUSES.includes(a.stage)) throw new Error(`状态只能是：${STATUSES.join("、")}`); patch.stage = a.stage; said.push(`状态手动改成「${a.stage}」`); }
    if (!Object.keys(patch).length) return { ok: true, changed: [] };
    this.writeFm(p, patch, `${me.name}：${said.join("；")}`);
    return { ok: true, changed: Object.keys(patch) };
  }

  lockDraft(me, dir, locked) {
    const p = this.find(dir);
    if (!this.canEdit(p, me)) throw new Error("这篇现在你不能改");
    this.writeFm(p, { draft_locked: locked ? nowStamp() : undefined }, locked ? `${me.name}：初稿定稿，进入审改` : `${me.name}：重新打开初稿讨论`);
    return { ok: true };
  }

  // ---------- 自查 ----------
  modelsUsed(p) {
    const out = {};
    for (const f of listDir(path.join(p.abs, "_runs"))) {
      if (!f.isFile() || !f.name.endsWith(".md") || f.name === "log.md" || f.name.endsWith(".receipt.md")) continue;
      const fm = readFm(path.join(p.abs, "_runs", f.name));
      const who = fm.model ? `${fm.provider || ""}/${fm.model}` : fm.provider;
      if (!who) continue;
      if (fm.module === "draft") out.draft = who;
      if (fm.module === "write" || fm.module === "review_loop") out.review = who;
    }
    return out;
  }

  gates(p) {
    const final = pick(p, FINAL);
    const html = listDir(path.join(p.abs, "Pipeline")).filter((d) => d.isFile() && d.name.endsWith(".html") && !/预览|preview/i.test(d.name)).map((d) => path.join(p.abs, "Pipeline", d.name)).sort((a, b) => mtime(b) - mtime(a))[0];
    const g = runGates({
      final: final ? readText(path.join(p.abs, final)) : "", finalName: final,
      critique: !!pick(p, ["Pipeline/02-critique.md", "02-critique.md"]), score: !!pick(p, ["Pipeline/04-score.md", "04-score.md"]),
      scoreValue: p.moduleStates?.write?.score ?? null, length: p.fm?.length || "", account: p.account, accountChecks: this.store.account(p.account)?.checks || [],
      forbidden: parseForbidden(readText(this.store.abs("03_Resources/Global-Forbidden-Words.md"))),
      html: html ? readText(html) : "", brief: exists(path.join(p.abs, "_brief/要求清单.md")), models: this.modelsUsed(p), wordRule: this.host.wordRule(),
    });
    return { gates: g, ...gateSummary(g), final: final ? `${p.dir}/${final}` : null };
  }

  // ---------- 提交 ----------
  submit(me, dir) {
    const p = this.find(dir);
    const st = this.status(p);
    const r = this.roles(p, me);
    if (!r.isWriter) throw new Error("只有这篇的作者能提交");
    if (!["待开始", "在写", "要改"].includes(st)) throw new Error(`现在是「${st}」，不能提交`);
    const check = this.gates(p);
    if (!check.ok) return { ok: false, ...check };
    const round = (Number(p.fm?.round) || 0) + 1;
    const stamp = runStamp();
    if (check.final) writeText(this.store.abs(`${p.dir}/_versions/r${round}-${stamp}.md`), readText(this.store.abs(check.final)));
    const { reviewer } = this.people(p);
    const self = !reviewer || reviewer.id === me.id;
    writeReview(this.store.base, p.dir, { round, reviewer: reviewer?.id, reviewer_name: reviewer?.name, decision: self ? "通过" : "", decided_at: self ? nowStamp() : "", summary: self ? "作者自己审，提交即通过" : "", comments: [] });
    const stage = self ? "待发" : "待审";
    this.writeFm(p, { stage, round, submitted_at: nowStamp() }, `${me.name} 提交了第 ${round} 轮${self ? "（自己审，直接进待发）" : `，等 ${reviewer.name} 审`}`);
    this.host.notify(self ? `「${p.title}」提交了，进入待发` : `「${p.title}」已提交给 ${reviewer.name}`);
    return { ok: true, stage, round, ...check };
  }

  currentReview(p) {
    const n = Number(p.fm?.round) || 0;
    if (!n) throw new Error("这篇还没提交过");
    return readReview(this.store.base, p.dir, n) || { round: n, comments: [] };
  }

  addComment(me, dir, { quote = "", text }) {
    const p = this.find(dir);
    const r = this.roles(p, me);
    if (this.status(p) !== "待审") throw new Error("只有待审的稿件能写意见");
    if (!r.isReviewer && !r.isLeader) throw new Error("你不是这篇的审稿人");
    if (!String(text || "").trim()) throw new Error("意见不能为空");
    const rv = this.currentReview(p);
    const { reviewer } = this.people(p);
    rv.comments.push({ id: Date.now().toString(36), quote: String(quote).slice(0, 600), text: String(text).trim().slice(0, 2000), done: false, at: nowStamp() });
    writeReview(this.store.base, p.dir, { ...rv, reviewer: rv.reviewer || reviewer?.id, reviewer_name: reviewer?.name });
    this.host.dirty();
    return { ok: true, count: rv.comments.length };
  }

  updateComment(me, dir, { round, id, done, text, remove }) {
    const p = this.find(dir);
    const r = this.roles(p, me);
    const rv = readReview(this.store.base, p.dir, Number(round) || Number(p.fm?.round));
    if (!rv) throw new Error("找不到这一轮的意见");
    const c = rv.comments.find((x) => x.id === id);
    if (!c) throw new Error("找不到这条意见");
    if (done !== undefined) { if (!r.isWriter && !r.isLeader) throw new Error("只有作者能标记已处理"); c.done = !!done; }
    if (text !== undefined || remove) {
      if (rv.decision) throw new Error("这一轮已经有结论，意见不能再改");
      if (!r.isReviewer && !r.isLeader) throw new Error("只有审稿人能改意见");
      if (remove) rv.comments = rv.comments.filter((x) => x.id !== id); else c.text = String(text).trim();
    }
    const { reviewer } = this.people(p);
    writeReview(this.store.base, p.dir, { ...rv, reviewer_name: reviewer?.name });
    this.host.dirty();
    return { ok: true };
  }

  decide(me, dir, { decision, summary = "" }) {
    const p = this.find(dir);
    const r = this.roles(p, me);
    if (this.status(p) !== "待审") throw new Error("这篇不在待审");
    if (!r.isReviewer && !r.isLeader) throw new Error("你不是这篇的审稿人");
    const rv = this.currentReview(p);
    if (decision === "return" && !rv.comments.length && !String(summary).trim()) throw new Error("退回至少要写一条意见");
    const { reviewer, writer } = this.people(p);
    const label = decision === "approve" ? "通过" : "退回";
    writeReview(this.store.base, p.dir, { ...rv, reviewer: rv.reviewer || me.id, reviewer_name: reviewer?.name || me.name, decision: label, decided_at: nowStamp(), summary: String(summary).slice(0, 1000) });
    const stage = decision === "approve" ? "待发" : "要改";
    this.writeFm(p, { stage }, `${me.name} ${label}了第 ${rv.round} 轮${decision === "return" ? `，${rv.comments.length} 条意见` : ""}`);
    this.host.notify(decision === "approve" ? `「${p.title}」通过了，进入待发` : `「${p.title}」退回给 ${writer?.name || "作者"}`);
    return { ok: true, stage };
  }

  remove(me, dir) {
    const p = this.find(dir);
    if (me.role !== "leader") throw new Error("只有负责人能删稿件");
    if (p.topic && exists(this.store.abs(p.topic))) {
      const t = this.store.abs(p.topic), tfm = readFm(t);
      const left = asList(tfm.projects).filter((d) => d !== p.dir);
      updateFm(t, { projects: left.length ? left : undefined, status: left.length ? tfm.status : "open" });
    }
    this.host.trash(p.dir);
    this.host.dirty(true);
    return { ok: true };
  }

  // 选题卡批量派活：每张卡建一篇稿件
  assignTopics(me, { paths, assignee, due, length, account, reviewer }) {
    if (me.role !== "leader" && assignee && assignee !== me.id) throw new Error("只有负责人能派活");
    const out = [];
    for (const rel of asList(paths)) {
      const t = this.store.topics.find((x) => x.path === rel);
      if (!t) continue;
      const dir = this.create(me, { title: t.title, account: account || t.account || this.store.accounts[0]?.id, assignee, reviewer, due, length, topic: t.path, research: t.research.filter((r) => exists(this.store.abs(String(r).replace(/\/$/, "")))), series: t.series || undefined, task: t.body.slice(0, 600) });
      out.push(dir);
    }
    return out;
  }

  createTopic(me, { title, body = "", kind = "idea", account, series, research = [], source }) {
    const rel = `${TOPICS_DIR}/${safeName(title)}.md`;
    if (!safeName(title)) throw new Error("要有标题");
    if (exists(this.store.abs(rel))) return null;
    writeText(this.store.abs(rel), joinFrontmatter({ kind, title, account: account || undefined, series: series || undefined, research: asList(research).length ? asList(research) : undefined, source: source || undefined, status: "open", projects: [], created: today(), created_by: me?.id }, `\n${body}\n`));
    this.host.dirty(true);
    return rel;
  }
}
