// 数据层：扫描账号、项目、调研、选题、skill 记忆。全部从文件推断，不另存状态。
import {
  fs, path, os, exists, isDir, listDir, readText, mtime, walkStats, splitFrontmatter, readFm,
  asList, expandHome, firstHeading, titleKey, writeText, nowStamp, today,
} from "./util";
import { ACCOUNTS_DIR, RESEARCH_DIR, TOPICS_DIR, LAYOUT_SKILLS, SKILL_MEMORY_DIR } from "./config";
import { parseRules, parseRuleInbox, formatRuleEntry, sameRule } from "./rules";
import { pendingCount } from "./links";

const STALE_MARGIN = 60 * 1000;

export function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

// 公众号后台「数据分析表」：只信任前面几列（后面的列在不同导出里会错位）
export function parseWechatData(text, file) {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const h = rows[0].map((s) => s.trim());
  const col = (names) => h.findIndex((x) => names.some((n) => x === n || x.startsWith(n)));
  const iTitle = col(["标题"]), iTime = col(["发布时间"]), iLink = col(["文章链接"]);
  const iRead = col(["阅读量（UV）", "阅读量(UV)", "阅读量", "阅读数"]), iPush = col(["推送人数"]);
  if (iTitle < 0) return [];
  return rows.slice(1).map((r) => ({
    title: (r[iTitle] || "").trim(),
    time: iTime >= 0 ? r[iTime] : "",
    link: iLink >= 0 ? r[iLink] : "",
    reads: iRead >= 0 ? parseInt(String(r[iRead]).replace(/,/g, ""), 10) || 0 : 0,
    push: iPush >= 0 ? parseInt(r[iPush], 10) || 0 : 0,
    // 有的表在末尾手动加了「纯文字短文 / 图文长文」一列
    form: r.some((c) => /纯文字短文|^短文$/.test(String(c).trim())) ? "短文" : r.some((c) => /图文长文|^长文$/.test(String(c).trim())) ? "长文" : "",
    file,
  })).filter((x) => x.title);
}

function matchGlob(absDir, pattern) {
  const full = path.join(absDir, pattern);
  if (!pattern.includes("*")) return exists(full) ? [pattern] : [];
  const dir = path.dirname(pattern);
  const re = new RegExp("^" + path.basename(pattern).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
  return listDir(path.join(absDir, dir)).filter((d) => re.test(d.name)).map((d) => (dir === "." ? d.name : `${dir}/${d.name}`));
}

// _account.md 里的 checks：提交前按账号查的规矩。
// - forbid: [词…]   提到了就提醒（比如某个号不写的渠道）
// - require: [词…]  一个都没提到就提醒（比如必须带上自家产品）
// 每条可带 label（检查项名字）和 note（没过时的提示）
export function normChecks(v) {
  return (Array.isArray(v) ? v : v ? [v] : []).filter((c) => c && typeof c === "object")
    .map((c) => ({ label: String(c.label || ""), note: String(c.note || ""), forbid: asList(c.forbid).map(String), require: asList(c.require).map(String) }))
    .filter((c) => c.forbid.length || c.require.length);
}

export class Store {
  constructor(plugin) {
    this.plugin = plugin;
    this.base = plugin.base;
    this.accounts = [];
    this.projects = [];
    this.research = [];
    this.topics = [];
    this.series = [];
    this._skillCache = new Map();
  }

  abs(rel) { return path.join(this.base, rel); }
  get config() { return this.plugin.config; }

  scan() {
    this._skillCache.clear();
    this.accounts = this.scanAccounts();
    this.research = this.scanResearch();
    this.topics = this.scanTopics();
    this.projects = this.scanProjects();
    for (const r of this.research) r.usedBy = this.projects.filter((p) => p.research.some((x) => x.replace(/\/$/, "") === r.dir));
    for (const t of this.topics) t.usedBy = this.projects.filter((p) => p.topic === t.path);
    this.series = this.scanSeries();
    return this;
  }

  // ---------- 账号 ----------
  // ---------- 公众号凭证：存在本机的 {数据目录}/secrets/wechat.env，不进写作库、不进 skill 目录 ----------
  // 上传脚本按「环境变量 > CW_SECRETS_DIR/wechat.env > skill 目录 .env」找；启动时把 CW_SECRETS_DIR 设成这里
  secretsDir() { return path.join(this.plugin.dataDir || path.join(os.homedir(), ".content-workbench"), "secrets"); }
  wechatEnvPath() { return path.join(this.secretsDir(), "wechat.env"); }
  // 老位置：skill 目录的 .env（旧版本存这里），只读不写
  legacyWechatEnvPath() { const d = this.skillDir("bggg-creator-html2wechat"); return d ? path.join(d, ".env") : null; }

  parseEnv(text) {
    const env = {};
    for (const line of (text || "").split("\n")) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i <= 0) continue;
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      env[t.slice(0, i).trim()] = v;
    }
    return env;
  }

  wechatEnv() {
    const old = this.legacyWechatEnvPath();
    return { ...this.parseEnv(old ? readText(old) : ""), ...this.parseEnv(readText(this.wechatEnvPath()) || ""), ...process.env };
  }

  // AppID 不算机密，可以显示；AppSecret 只说有没有
  wechatCred(alias) {
    const pre = `WECHAT_${String(alias).toUpperCase()}_`;
    const env = this.wechatEnv();
    return { appId: env[pre + "APP_ID"] || "", hasSecret: !!env[pre + "APP_SECRET"], secret: () => env[pre + "APP_SECRET"] || "" };
  }

  // 发布中转：WECHAT_RELAY_URL / WECHAT_RELAY_TOKEN。配了就由中转服务器调微信接口，本机不用 AppSecret，也不用进 IP 白名单
  relayConfig() {
    const env = this.wechatEnv();
    const url = (env.WECHAT_RELAY_URL || "").trim().replace(/\/+$/, "");
    const token = (env.WECHAT_RELAY_TOKEN || "").trim();
    return { url, hasToken: !!token, ready: !!(url && token), token: () => token };
  }

  // url 传 "" 就关掉中转（两行都删）；token 传空就不动
  setRelay(url, token) {
    const f = this.wechatEnvPath();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    let lines = (readText(f) || "# 微信公众号 API 凭证\n# 多账号模式：按 alias 前缀区分\n").split("\n");
    const drop = (key) => { lines = lines.filter((l) => !new RegExp(`^\\s*${key}\\s*=`).test(l)); };
    const put = (key, val) => {
      const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
      if (i >= 0) { lines[i] = `${key}=${val}`; return; }
      let at = lines.findIndex((l) => /^\s*WECHAT_RELAY_/.test(l));
      if (at < 0) { if (lines[lines.length - 1] !== "") lines.push(""); lines.push("# 发布中转（同步草稿走中转服务器）"); at = lines.length; } else at += 1;
      lines.splice(at, 0, `${key}=${val}`);
    };
    url = String(url ?? "").trim().replace(/\/+$/, "");
    if (!url) { drop("WECHAT_RELAY_URL"); drop("WECHAT_RELAY_TOKEN"); lines = lines.filter((l) => l.trim() !== "# 发布中转（同步草稿走中转服务器）"); }
    else { put("WECHAT_RELAY_URL", url); if (token) put("WECHAT_RELAY_TOKEN", String(token).trim()); }
    writeText(f, lines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n"));
    try { fs.chmodSync(f, 0o600); } catch {}
  }

  wechatReady(alias) { const c = this.wechatCred(alias); return !!(c.appId && c.hasSecret) || this.relayConfig().ready; }

  // 改或加 WECHAT_{ALIAS}_APP_ID / APP_SECRET；secret 传空就不动
  setWechatCred(alias, label, appId, secret) {
    const f = this.wechatEnvPath();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const pre = `WECHAT_${String(alias).toUpperCase()}_`;
    let lines = (readText(f) || "# 微信公众号 API 凭证\n# 多账号模式：按 alias 前缀区分\n").split("\n");
    const put = (key, val) => {
      const re = new RegExp(`^\\s*#?\\s*${key}\\s*=`);
      const i = lines.findIndex((l) => re.test(l));
      if (i >= 0) lines[i] = `${key}=${val}`;
      else {
        if (!lines.some((l) => l.includes(pre))) { if (lines[lines.length - 1] !== "") lines.push(""); lines.push(`# ${label}`); }
        const last = lines.map((l, j) => (l.includes(pre) ? j : -1)).filter((j) => j >= 0).pop();
        if (last != null && last >= 0) lines.splice(last + 1, 0, `${key}=${val}`); else lines.push(`${key}=${val}`);
      }
    };
    if (appId != null) put(pre + "APP_ID", appId.trim());
    if (secret) put(pre + "APP_SECRET", secret.trim());
    writeText(f, lines.join("\n").replace(/\n*$/, "\n"));
    try { fs.chmodSync(f, 0o600); } catch {}
  }

  scanAccounts() {
    const out = [];
    for (const d of listDir(this.abs(ACCOUNTS_DIR))) {
      if (!d.isDirectory()) continue;
      const id = d.name, dir = `${ACCOUNTS_DIR}/${id}`, a = this.abs(dir);
      const fm = readFm(path.join(a, "_account.md"));
      const meta = { ...fm, name: fm.name || id, aliases: asList(fm.aliases).map(String), checks: normChecks(fm.checks) };
      const layout = { skill: LAYOUT_SKILLS[0], theme: "", ...readFm(path.join(a, "_layout.md")) };
      const dataFiles = listDir(path.join(a, "_data")).filter((f) => f.isFile() && f.name.endsWith(".csv")).map((f) => `${dir}/_data/${f.name}`);
      const seen = new Map();
      for (const f of dataFiles) {
        for (const row of parseWechatData(readText(this.abs(f)) || "", f)) {
          const k = titleKey(row.title);
          if (!seen.has(k) || (seen.get(k).reads || 0) < row.reads) seen.set(k, row);
        }
      }
      out.push({
        id, dir, ...meta,
        files: {
          style: exists(path.join(a, "_style-guide.md")),
          cover: exists(path.join(a, "_cover-style.md")),
          angle: exists(path.join(a, "_topic-angle.md")),
          claude: exists(path.join(a, "CLAUDE.md")),
          layout: exists(path.join(a, "_layout.md")),
        },
        layout, dataFiles,
        wechatAlias: meta.wechat_alias || id,
        wechatAuthor: meta.wechat_author || "",
        wechatAppId: this.wechatCred(meta.wechat_alias || id).appId,
        wechatReady: this.wechatReady(meta.wechat_alias || id),
        articles: [...seen.values()].sort((x, y) => y.reads - x.reads),
        lastImport: Math.max(0, ...dataFiles.map((f) => mtime(this.abs(f)))),
      });
    }
    return out;
  }

  account(id) { return this.accounts.find((a) => a.id === id); }

  // ---------- 调研 ----------
  scanResearch() {
    const out = [];
    for (const d of listDir(this.abs(RESEARCH_DIR))) {
      if (!d.isDirectory()) continue;
      const dir = `${RESEARCH_DIR}/${d.name}`, a = this.abs(dir);
      const st = walkStats(a, { maxDepth: 3, maxEntries: 3000, skip: ["research.md", ".DS_Store"] });
      const names = listDir(a).map((x) => x.name);
      const index = names.find((n) => /^00-?索引|索引\.md$|^index\.md$/i.test(n));
      const rmd = readText(path.join(a, "research.md"));
      const { fm, body } = splitFrontmatter(rmd || "");
      const links = (body.match(/https?:\/\/\S+/g) || []).length;
      const done = (body.match(/\[x\]/gi) || []).length;
      const pending = pendingCount(body);
      let status = "素材";
      if (index || names.includes("kb")) status = "已提炼";
      else if (rmd) status = links && done < links ? "建库中" : "待提炼";
      const fmCreated = fm.created ? new Date(String(fm.created)).getTime() : 0;
      let born = 0; try { born = fs.statSync(a).birthtimeMs; } catch {}
      const created = st.earliest || fmCreated || born || mtime(a);
      out.push({ name: d.name, dir, files: st.files, latest: st.latest || created, created, index: index ? `${dir}/${index}` : null,
        researchMd: rmd ? `${dir}/research.md` : null, links, done, pending, status, origin: fm.origin || "",
        readme: names.find((n) => /^readme\.md$/i.test(n)) ? `${dir}/${names.find((n) => /^readme\.md$/i.test(n))}` : null });
    }
    return out.sort((x, y) => y.latest - x.latest);
  }

  // ---------- 选题卡 ----------
  scanTopics() {
    const out = [];
    for (const d of listDir(this.abs(TOPICS_DIR))) {
      if (!d.isFile() || !d.name.endsWith(".md") || /^readme\.md$/i.test(d.name)) continue;
      const rel = `${TOPICS_DIR}/${d.name}`;
      const { fm, body } = splitFrontmatter(readText(this.abs(rel)));
      out.push({ path: rel, title: fm.title || d.name.replace(/\.md$/, ""), kind: fm.kind || "idea", account: fm.account || "",
        scores: fm.scores || null, status: fm.status || "open", research: asList(fm.research), projects: asList(fm.projects),
        source: fm.source || "", created: fm.created || "", series: fm.series || "", body: body.trim(), mtime: mtime(this.abs(rel)) });
    }
    return out.sort((x, y) => y.mtime - x.mtime);
  }

  // ---------- 系列 ----------
  // 系列沿用账号目录下的 Series/{系列}/_plan.md；篇目从计划表或「## 第 N 篇」标题里读
  scanSeries() {
    const out = [];
    for (const acc of this.accounts) {
      const parent = `${acc.dir}/Series`;
      for (const d of listDir(this.abs(parent))) {
        if (!d.isDirectory()) continue;
        const dir = `${parent}/${d.name}`, a = this.abs(dir);
        const planPath = exists(path.join(a, "_plan.md")) ? `${dir}/_plan.md` : null;
        const { fm, body } = splitFrontmatter(planPath ? readText(this.abs(planPath)) : "");
        const s = { dir, folder: d.name, name: fm.series || fm.title || d.name, account: acc.id, accountName: acc.name,
          total: fm.total || null, status: fm.status || "", research: asList(fm.research).map((r) => String(r).replace(/\/$/, "")),
          planPath, desc: (body.match(/^#\s+.+\n+([^\n|#][^\n]*)/m) || [])[1] || "" };
        s.rows = parsePlanRows(body);
        const entries = listDir(a);
        s.files = entries.filter((e) => e.isFile() && e.name.endsWith(".md") && !e.name.startsWith("_")).map((e) => `${dir}/${e.name}`);
        s.subdirs = entries.filter((e) => e.isDirectory() && !["Pipeline", "assets", "references", "Published", "_reference-articles"].includes(e.name)).map((e) => e.name);
        out.push(s);
      }
    }
    for (const s of out) this.resolveSeries(s);
    return out;
  }

  resolveSeries(s) {
    const projects = this.projects.filter((p) => p.series === s.dir);
    const topics = this.topics.filter((t) => t.series === s.dir);
    const used = new Set();
    const match = (title) => {
      const k = titleKey(title);
      if (!k) return null;
      const pk = titleKey(`${s.name}：${title}`);
      const same = (x) => { const xk = titleKey(x); return xk && (xk === k || xk === pk || (k.length >= 8 && xk.length >= 8 && (xk.includes(k) || k.includes(xk)))); };
      return projects.find((p) => !used.has(p.dir) && same(p.title)) || topics.find((t) => !used.has(t.path) && same(t.title));
    };
    const members = [];
    for (const r of s.rows) {
      let hit = match(r.title);
      let m = { no: r.no, title: r.title, rowStatus: r.status, kind: "row" };
      if (hit?.dir) { used.add(hit.dir); m = { ...m, kind: "project", project: hit, status: hit.status }; }
      else if (hit?.path) { used.add(hit.path); m = { ...m, kind: "topic", topic: hit, status: hit.status === "adopted" ? "已立项" : "选题卡" }; }
      else {
        const pre = String(r.no).padStart(2, "0") + "-";
        const f = s.files.find((x) => path.basename(x).startsWith(pre)) || (r.slug && s.subdirs.includes(r.slug) ? `${s.dir}/${r.slug}` : null) || s.subdirs.filter((x) => x.startsWith(pre)).map((x) => `${s.dir}/${x}`)[0];
        if (f) m = { ...m, kind: "file", file: f };
        m.status = r.status || (f ? "已写" : "待写");
      }
      members.push(m);
    }
    for (const p of projects) if (!used.has(p.dir)) members.push({ no: p.fm.order || "", title: p.title, kind: "project", project: p, status: p.status });
    for (const t of topics) if (!used.has(t.path)) members.push({ no: "", title: t.title, kind: "topic", topic: t, status: t.status === "adopted" ? "已立项" : "选题卡" });
    s.members = members;
    const done = (m) => /已发布|已发|✅/.test(m.status || m.rowStatus || "") || m.project?.published;
    s.progress = { total: Math.max(members.length, Number(s.total) || 0), done: members.filter(done).length,
      writing: members.filter((m) => !done(m) && (m.kind === "project" || m.kind === "file")).length };
  }

  seriesOf(dir) { return this.series.find((x) => x.dir === dir); }

  // ---------- 项目 ----------
  scanProjects() {
    const out = [];
    for (const acc of this.accounts) {
      for (const [sub, published] of [["Drafts", false], ["Published", true]]) {
        const parent = `${acc.dir}/${sub}`;
        const entries = listDir(this.abs(parent));
        const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);
        for (const name of dirs) out.push(this.readProject(acc, `${parent}/${name}`, name, published, entries));
      }
    }
    // 重复检测：同账号下名字前缀高度相同
    for (const p of out) {
      if (p.published) continue;
      const k = p.slug.toLowerCase().replace(/[^a-z0-9一-龥]/g, "");
      const twin = out.find((q) => q !== p && !q.published && q.account === p.account && (() => {
        const k2 = q.slug.toLowerCase().replace(/[^a-z0-9一-龥]/g, "");
        if (k2 === k) return false;
        if (k2.startsWith(k) || k.startsWith(k2)) return true;
        let i = 0; while (i < k.length && k[i] === k2[i]) i++;
        // 系列编号不同（如 xxx-1-… 和 xxx-2-…）不算重复
        if (/\d/.test(k[i] || "") && /\d/.test(k2[i] || "")) return false;
        return i >= 9;
      })());
      if (twin) p.health.push({ level: "warn", text: `可能和 ${twin.slug} 重复` });
    }
    return out;
  }

  readProject(acc, dir, slug, published, siblings) {
    const a = this.abs(dir);
    const pmd = path.join(a, "project.md");
    const hasProjectMd = exists(pmd);
    const { fm, body } = splitFrontmatter(hasProjectMd ? readText(pmd) : "");
    const statuses = this.config.settings.statuses;
    const p = {
      id: dir, dir, abs: a, slug, account: fm.account || acc.id, accountName: acc.name, fm, body, hasProjectMd, published,
      research: asList(fm.research), topic: fm.topic || "", tags: asList(fm.tags), owner: fm.owner || "", series: fm.series || "",
      contextDirs: asList(fm.context_dirs).map((c) => (typeof c === "string" ? { path: c } : c)),
      briefFiles: listDir(path.join(a, "_brief")).filter((f) => f.isFile() && f.name !== "要求清单.md").map((f) => f.name),
      health: [], moduleStates: {},
    };
    p.receipts = this.readReceipts(p);
    // 标题
    let title = fm.title;
    if (!title) title = firstHeading(hasProjectMd ? readText(pmd) : null);
    if (!title && p.topic) title = readFm(this.abs(p.topic)).title;
    if (!title) for (const f of ["Pipeline/05-final.md", "Pipeline/03-edited.md", "Pipeline/01-draft.md", "05-final.md", "01-draft.md"]) {
      const h = firstHeading(readText(path.join(a, f)));
      if (h) { title = h; break; }
    }
    p.title = title || slug;
    // 我的想法（每个模块一份记录）
    p.notes = this.scanNotes(p);
    p.draftLocked = fm.draft_locked || null;
    // 模块状态
    for (const m of this.config.modules) p.moduleStates[m.id] = this.moduleState(p, m);
    for (const m of this.config.modules) {
      const s = p.moduleStates[m.id];
      if (s.state === "empty" || !s.out || m.hidden || published) continue;
      // 初稿还在讨论（没定稿）时，评分改稿不跟着初稿变
      const talking = !p.draftLocked && asList(fm.modules).includes("draft");
      const inputs = (m.reads || []).map((r) => (r === "draft" && talking ? 0 : r.startsWith("@") ? this.specialInput(p, r) : p.moduleStates[r]?.out || 0));
      s.inMtime = Math.max(0, ...inputs);
      if (s.inMtime > s.out + STALE_MARGIN) {
        s.state = "stale";
        const src = (m.reads || []).find((r, i) => inputs[i] === s.inMtime);
        s.staleBy = src;
      }
      const nt = p.notes[m.id]?.mtime || 0;
      if (nt > s.out + STALE_MARGIN) { s.state = "stale"; s.staleBy = "@notes"; }
    }
    const running = this.plugin.runner?.runningFor(dir) || [];
    for (const r of running) if (p.moduleStates[r.module]) p.moduleStates[r.module].state = "live";
    // 模块列表
    const declared = asList(fm.modules);
    p.modules = declared.length ? declared : this.config.modules.filter((m) => !m.hidden && (p.moduleStates[m.id].state !== "empty" || m.id === "draft" || m.id === "write")).map((m) => m.id);
    // 状态
    if (published) p.status = statuses[statuses.length - 1];
    else if (fm.status) p.status = fm.status;
    else {
      const has = (f) => exists(path.join(a, f));
      const html = (listDir(path.join(a, "Pipeline")).some((x) => x.name.endsWith(".html"))) || listDir(a).some((x) => x.name.endsWith(".html"));
      if (has("Pipeline/05-final.md") || has("05-final.md") || html) p.status = statuses[Math.min(2, statuses.length - 1)];
      else if (["01-draft", "02-critique", "03-edited", "04-score"].some((n) => has(`Pipeline/${n}.md`) || has(`${n}.md`))) p.status = statuses[Math.min(1, statuses.length - 1)];
      else p.status = statuses[0];
      p.statusInferred = true;
    }
    // 健康检查
    const root = listDir(a);
    const loose = root.filter((x) => x.isFile() && x.name !== "project.md" && !x.name.endsWith(".md")).length + root.filter((x) => x.isFile() && x.name.endsWith(".md") && x.name !== "project.md").length;
    if (loose > 3) p.health.push({ level: "warn", text: `根目录散落 ${loose} 个文件` });
    if (!exists(path.join(a, "Pipeline")) && !published && root.length <= 2) p.health.push({ level: "warn", text: "没有 Pipeline" });
    const pl = (n) => exists(path.join(a, "Pipeline", n)) || exists(path.join(a, n));
    if (pl("03-edited.md") && !pl("02-critique.md")) p.health.push({ level: "warn", text: "跳过了审稿" });
    if (siblings.some((s) => s.isFile() && s.name === `${slug}.zip`)) p.health.push({ level: "warn", text: "同名 zip 和目录并存" });
    if (!hasProjectMd) p.health.push({ level: "info", text: "没有 project.md，状态靠推断" });
    // 时间线
    p.timeline = this.timeline(p);
    // 数据
    p.reads = fm.reads || null;
    return p;
  }

  // ---------- 账号写作规则：_rules.md 生效，_rules-inbox.md 是待确认的提案 ----------
  rulesPath(acc) { return `${ACCOUNTS_DIR}/${acc}/_rules.md`; }
  rulesInboxPath(acc) { return `${ACCOUNTS_DIR}/${acc}/_rules-inbox.md`; }
  accountRules(acc) {
    return { rules: parseRules(readText(this.abs(this.rulesPath(acc)))), inbox: parseRuleInbox(readText(this.abs(this.rulesInboxPath(acc)))) };
  }
  // 加提案：和已生效、已在收件箱里的重复就跳过；返回加了几条
  addRuleProposals(acc, list) {
    const { rules, inbox } = this.accountRules(acc);
    const fresh = list.filter((p) => p.rule && !rules.some((r) => sameRule(r.replace(/（来源.*?）$/, ""), p.rule)) && !inbox.some((x) => sameRule(x.rule, p.rule)));
    if (!fresh.length) return 0;
    const f = this.abs(this.rulesInboxPath(acc));
    const cur = readText(f) || `# 写作规则提案（待确认）\n\n从后台数据和作者的改稿里提炼的，在工作台账号页确认后才写进 _rules.md。\n`;
    writeText(f, `${cur.trimEnd()}\n\n${fresh.map((p) => formatRuleEntry(p, nowStamp())).join("\n")}`);
    return fresh.length;
  }
  acceptRule(acc, p) {
    const f = this.abs(this.rulesPath(acc));
    const cur = readText(f) || `# 写作规则\n\n作者确认过的规则。AI 对话、后台运行写这个号的稿子时都会遵守。一行一条，可以直接改。\n`;
    writeText(f, `${cur.trimEnd()}\n- ${p.rule}（来源：${p.source} · ${today()}）\n`);
    this.dropRule(acc, p);
  }
  dropRule(acc, p) {
    const f = this.abs(this.rulesInboxPath(acc));
    writeText(f, (readText(f) || "").replace(p.raw, "").replace(/\n{3,}/g, "\n\n"));
  }
  removeRule(acc, line) {
    const f = this.abs(this.rulesPath(acc));
    writeText(f, (readText(f) || "").split("\n").filter((l) => l.replace(/^-\s+/, "").trim() !== line).join("\n"));
  }
  rulesText(acc) { const r = this.accountRules(acc).rules; return r.length ? r.map((x) => `- ${x.replace(/（来源.*?）$/, "")}`).join("\n") : ""; }

  // 作者改过 AI 稿的地方：AI 对话每一步留的改动记录（after）和现在的文件比
  editDigest(acc, maxFiles = 8) {
    const out = [];
    for (const p of this.projects.filter((x) => x.account === acc)) {
      const dir = path.join(p.abs, "_chat/_undo");
      const seen = new Set();
      for (const d of listDir(dir).filter((x) => x.name.endsWith(".json")).map((x) => x.name).sort().reverse()) {
        let rec; try { rec = JSON.parse(readText(path.join(dir, d))); } catch { continue; }
        for (const f of rec.files || []) {
          if (!f.after || seen.has(f.rel) || !/\.md$/.test(f.rel)) continue;
          seen.add(f.rel);
          const now = readText(this.abs(f.rel));
          if (now == null || now === f.after) continue;
          const A = new Set(f.after.split("\n").map((l) => l.trim()).filter(Boolean)), N = new Set(now.split("\n").map((l) => l.trim()).filter(Boolean));
          const removed = [...A].filter((l) => !N.has(l)).slice(0, 12), added = [...N].filter((l) => !A.has(l)).slice(0, 12);
          if (removed.length || added.length) out.push({ project: p.dir, file: f.rel, removed, added });
          if (out.length >= maxFiles) return out;
        }
      }
    }
    return out;
  }

  // ---------- 我的想法：{项目}/_notes/{模块}.md，一条一个「## 时间」小节 ----------
  notesPath(p, id) { return `${p.dir}/_notes/${id}.md`; }

  readNotes(p, id) {
    const t = readText(this.abs(this.notesPath(p, id)));
    if (!t) return [];
    return splitFrontmatter(t).body.split(/^## /m).slice(1).map((part) => {
      const [head, ...rest] = part.split("\n");
      return { at: head.trim(), text: rest.join("\n").trim() };
    }).filter((x) => x.text);
  }

  scanNotes(p) {
    const out = {};
    for (const d of listDir(path.join(p.abs, "_notes"))) {
      if (!d.isFile() || !d.name.endsWith(".md")) continue;
      const id = d.name.replace(/\.md$/, "");
      const list = this.readNotes(p, id);
      if (list.length) out[id] = { count: list.length, last: list[list.length - 1], mtime: mtime(path.join(p.abs, "_notes", d.name)) };
    }
    return out;
  }

  // 操作日志：写进项目 _runs/log.md，时间线从这里读
  logAction(p, module, text) {
    try {
      const f = path.join(p.abs, "_runs/log.md");
      const cur = readText(f) || "# 运行日志\n\n";
      writeText(f, `${cur.trimEnd()}\n- ${nowStamp()} | ${module} | 工作台 | ${String(text).replace(/\n/g, " ").slice(0, 300)}\n`);
    } catch (e) { console.warn("[写作工作台] 写日志失败", e); }
  }

  addNote(p, id, text) {
    const rel = this.notesPath(p, id), f = this.abs(rel);
    const name = this.config.modules.find((m) => m.id === id)?.name || id;
    const cur = readText(f) || `# ${name} · 我的想法\n\n按时间记，越往后越优先。执行这个模块时会照这里做。\n`;
    writeText(f, `${cur.trimEnd()}\n\n## ${nowStamp()}\n\n${text.trim()}\n`);
    this.logAction(p, id, `记了想法：${text.trim().slice(0, 60)}`);
    return rel;
  }

  // 给提示词用：最近几条想法
  notesText(p, id, n = 6) {
    const list = this.readNotes(p, id);
    if (!list.length) return "";
    return list.slice(-n).map((x, i, a) => `${i === a.length - 1 ? "【最新】" : ""}${x.at}：${x.text}`).join("\n");
  }

  specialInput(p, key) {
    if (key === "@brief-files") return Math.max(0, ...p.briefFiles.map((f) => mtime(path.join(p.abs, "_brief", f))));
    if (key === "@context-dirs") return Math.max(0, walkStats(path.join(p.abs, "_context/files"), { maxDepth: 2 }).latest, ...p.contextDirs.map((c) => walkStats(expandHome(c.path), { maxDepth: 3, maxEntries: 2000, skip: ["node_modules", ".git"] }).latest));
    return 0;
  }

  moduleState(p, m) {
    const res = { state: "empty", out: 0, outputs: [] };
    for (const w of m.writes || []) {
      if (w === "@research") {
        if (p.research.length) {
          res.outputs.push(...p.research);
          res.out = Math.max(res.out, ...p.research.map((r) => walkStats(this.abs(r), { maxDepth: 2, maxEntries: 1500 }).latest));
        }
        continue;
      }
      if (w === "@topic") {
        if (p.topic) { res.outputs.push(p.topic); res.out = Math.max(res.out, mtime(this.abs(p.topic))); }
        // 只有标题、没挂选题卡时算「有选题」，但不参与「建议更新」的比较：project.md 改动很频繁（状态、模块、阅读数据），不代表选题变了
        else if (p.fm.title) res.outputs.push(`${p.dir}/project.md`);
        continue;
      }
      // 兼容老项目：Pipeline 文件也可能直接放在项目根目录
      const pats = w.startsWith("Pipeline/") && !w.includes("*") ? [w, w.slice(9)] : [w];
      for (const pat of pats) {
        for (const f of matchGlob(p.abs, pat)) {
          if (f === "project.md") continue;
          res.outputs.push(`${p.dir}/${f}`);
          const full = path.join(p.abs, f);
          res.out = Math.max(res.out, isDir(full) ? walkStats(full, { maxDepth: 2 }).latest : mtime(full));
        }
      }
    }
    // 回执里申报的产出：文件真的存在才算，兜住 skill 自己起名、放在别处的情况
    const recs = (p.receipts || []).filter((r) => r.module === m.id);
    for (const r of recs) for (const o of r.outputs) {
      const rel = o.replace(/^\/+/, "");
      const full = this.abs(rel);
      if (!exists(full) || res.outputs.includes(rel) || rel.includes("/_runs/")) continue;
      res.outputs.push(rel);
      res.out = Math.max(res.out, isDir(full) ? walkStats(full, { maxDepth: 2 }).latest : mtime(full));
    }
    if (recs.length) res.receipt = recs[recs.length - 1];
    res.outputs = [...new Set(res.outputs)];
    if (res.outputs.length) res.state = "done";
    if (m.id === "write" && res.outputs.length) {
      res.loop = res.outputs.map((o) => path.basename(o).replace(/\.md$/, ""));
      const score = readText(path.join(p.abs, "Pipeline/04-score.md")) || readText(path.join(p.abs, "04-score.md"));
      const sm = score && (score.match(/总分[：:\s*]*(\d{1,3})/) || score.match(/(\d{1,3})\s*\/\s*100/) || score.match(/(?:得分|分数)[：:\s*]*(\d{1,3})/));
      if (sm) res.score = parseInt(sm[1], 10);
    }
    return res;
  }

  readReceipts(p) {
    const out = [];
    for (const f of listDir(path.join(p.abs, "_runs"))) {
      if (!f.isFile() || !f.name.endsWith(".receipt.md")) continue;
      const full = path.join(p.abs, "_runs", f.name);
      const { fm, body } = splitFrontmatter(readText(full));
      if (!fm.module) continue;
      const clean = (v) => asList(v).map(String).filter((x) => x && x !== "无" && !x.startsWith("路径") && !x.startsWith("例如"));
      out.push({ file: `${p.dir}/_runs/${f.name}`, module: fm.module, skill: fm.skill || "", status: fm.status || "done",
        outputs: clean(fm.outputs), needs: clean(fm.needs_user), summary: body.trim().split("\n")[0] || "", t: mtime(full) });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  timeline(p) {
    const ev = [];
    for (const r of p.receipts || []) ev.push({ t: r.t, module: r.module, text: `${{ done: "完成", partial: "做了一部分", failed: "没做成" }[r.status] || r.status}：${r.summary}${r.needs.length ? `（待你处理 ${r.needs.length} 项）` : ""}`, kind: "run", receipt: r.file });
    const log = readText(path.join(p.abs, "_runs/log.md"));
    // 日志只精确到分钟：同一分钟里后写的排前面（按行号补几毫秒）
    if (log) log.split("\n").forEach((line, i) => {
      const m = line.match(/^-\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})\s*\|\s*([^|]+)\|\s*([^|]*)\|\s*(.*)$/);
      if (m) ev.push({ t: new Date(m[1].replace(" ", "T")).getTime() + i, module: m[2].trim(), text: m[4].trim(), kind: "run" });
    });
    for (const m of this.config.modules) {
      const s = p.moduleStates[m.id];
      if (!s || !s.outputs) continue;
      for (const o of s.outputs) {
        if (!o.startsWith(p.dir)) continue;
        const full = this.abs(o);
        if (isDir(full)) continue;
        const t = mtime(full);
        if (t) ev.push({ t, module: m.id, text: `${m.name}：${path.basename(o)}`, kind: "file" });
      }
    }
    // 同一模块前后 2 分钟内有回执的，日志里那行就不重复显示了
    const rec = ev.filter((e) => e.receipt);
    const dedup = ev.filter((e) => e.receipt || e.kind !== "run" || !rec.some((r) => r.module === e.module && Math.abs(r.t - e.t) < 120000));
    return dedup.sort((a, b) => b.t - a.t).slice(0, 120);
  }

  // ---------- skill 和记忆 ----------
  skillDir(name) {
    if (!name || name.startsWith("@")) return null;
    if (this._skillCache.has(name)) return this._skillCache.get(name);
    const cands = [path.join(this.base, ".agents/skills", name), path.join(this.base, ".claude/skills", name), path.join(os.homedir(), ".claude/skills", name)];
    let found = null;
    for (const c of cands) { try { const r = fs.realpathSync(c); if (isDir(r)) { found = r; break; } } catch {} }
    this._skillCache.set(name, found);
    return found;
  }

  // 用户自己的 skill 记忆目录（库内相对路径）
  skillMemoryRel(name) { return `${SKILL_MEMORY_DIR}/${name}`; }
  skillInboxRel(name) { return `${this.skillMemoryRel(name)}/inbox.md`; }

  memoryStats(name) {
    const d = this.skillDir(name);
    if (!d) return { exists: false };
    const mine = this.abs(this.skillMemoryRel(name));
    const count = (t) => (t ? (t.match(/^## L\d+/gm) || []).length : 0);
    const accounts = {};
    for (const f of listDir(path.join(mine, "accounts"))) if (f.name.endsWith(".md")) accounts[f.name.replace(/\.md$/, "")] = count(readText(path.join(mine, "accounts", f.name)));
    return { exists: true, memory: true, builtin: count(readText(path.join(d, "memory", "LESSONS.md"))), lessons: count(readText(path.join(mine, "LESSONS.md"))), accounts, inbox: this.parseInbox(name).length };
  }

  parseInbox(name) {
    // 新位置在写作库里；旧版本写在 skill 目录的 memory/inbox.md，也一起读
    const d = this.skillDir(name);
    const text = [readText(this.abs(this.skillInboxRel(name))), d ? readText(path.join(d, "memory", "inbox.md")) : ""].filter(Boolean).join("\n");
    if (!text) return [];
    const parts = text.split(/^## /m).slice(1);
    const out = [];
    parts.forEach((raw, i) => {
      const [head, ...rest] = raw.split("\n");
      const scope = (head.match(/scope:\s*(\S+)/) || [])[1] || "general";
      const body = rest.join("\n").trim();
      const get = (k) => ((body.match(new RegExp(`^-\\s*${k}[:：]\\s*(.+)$`, "m")) || [])[1] || "").trim();
      if (get("经验")) { out.push({ skill: name, index: i, head: head.trim(), scope, lesson: get("经验"), reason: get("依据"), project: get("项目"), raw: "## " + raw.trimEnd() }); return; }
      // 没按格式写的：标题下面每个「- 」算一条
      for (const line of rest) {
        if (!/^-\s+\S/.test(line)) continue;
        out.push({ skill: name, index: i, head: head.trim(), scope, lesson: line.replace(/^-\s+/, "").trim(), reason: head.replace(/scope:\s*\S+/, "").trim(), project: "", raw: "## " + raw.trimEnd(), line });
      }
    });
    return out.filter((x) => x.lesson);
  }

  // 本机装了的全部 skill（库里 .agents/.claude 和用户目录）
  installedSkills() {
    const names = new Set();
    for (const d of [path.join(this.base, ".agents/skills"), path.join(this.base, ".claude/skills"), path.join(os.homedir(), ".claude/skills")])
      for (const x of listDir(d)) if (exists(path.join(d, x.name, "SKILL.md"))) names.add(x.name);
    return [...names].sort();
  }

  allSkills() {
    const names = new Set(this.config.modules.flatMap((m) => [m.skill, ...(m.loop || [])]).filter((s) => s && !s.startsWith("@")));
    for (const a of this.accounts) if (a.layout?.skill) names.add(a.layout.skill);
    return [...names];
  }
}

// 计划表：找表头里有「标题」的 markdown 表格；没有表格就读「## 第 N 篇：标题」
export function parsePlanRows(body) {
  const rows = [];
  const lines = (body || "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!/^\|/.test(l) || !/标题/.test(l)) continue;
    const head = l.split("|").slice(1, -1).map((x) => x.trim());
    const iNo = head.findIndex((h) => h === "#" || h === "序号" || h === "篇");
    const iTitle = head.findIndex((h) => h.includes("标题") && !h.includes("副"));
    const iStatus = head.findIndex((h) => h.includes("状态"));
    const iSlug = head.findIndex((h) => h.toLowerCase() === "slug");
    for (let j = i + 2; j < lines.length && /^\|/.test(lines[j]); j++) {
      const c = lines[j].split("|").slice(1, -1).map((x) => x.trim());
      const title = (c[iTitle] || "").replace(/\*\*/g, "").replace(/【.*?】/g, "").trim();
      if (!title) continue;
      rows.push({ no: iNo >= 0 ? c[iNo] : String(rows.length + 1), title, status: iStatus >= 0 ? (c[iStatus] || "").replace(/【.*?】/g, "").trim() : "", slug: iSlug >= 0 ? c[iSlug] || "" : "" });
    }
    if (rows.length) return rows;
  }
  for (const l of lines) {
    const m = l.match(/^#{2,3}\s*第\s*(\d+)\s*篇[：:\s]*(.+)$/);
    if (m) rows.push({ no: m[1], title: m[2].trim(), status: "", slug: "" });
  }
  return rows;
}
