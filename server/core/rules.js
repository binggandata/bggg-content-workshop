// 写作规则：从公众号后台数据、作者对 AI 稿的修改里提炼「规则提案」，作者确认后才写进账号的 _rules.md。
// 纯函数，不依赖 Obsidian。思路参考 dsh-media-desk 的 learn.js：样本不够就不提，不凑数。

export function median(xs) {
  const a = [...xs].sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}

const fmt = (n) => Number(n).toLocaleString("en-US");

function parseTime(s) {
  const m = String(s || "").match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
}

// 每个特征：命中的一组 vs 没命中的一组，比中位阅读
const FEATURES = [
  { key: "short-title", test: (a) => a.title.length <= 20, yes: "标题控制在 20 个字以内", no: "标题可以写长一点，把信息说全（20 个字以上）", label: ["标题 ≤20 字", "标题 >20 字"] },
  { key: "number", test: (a) => /\d/.test(a.title), yes: "标题里放具体数字（金额、天数、条数）", no: "标题少堆数字，用一句话说清结论", label: ["标题带数字", "标题不带数字"] },
  { key: "question", test: (a) => /[？?]/.test(a.title), yes: "标题用问句开题", no: "标题直接给结论，不用问句", label: ["问句标题", "非问句标题"] },
  { key: "named", test: (a) => /[A-Za-z]{2,}/.test(a.title), yes: "标题点名具体的工具或产品名", no: "标题先讲事情和结果，工具名放正文", label: ["标题有英文名", "标题没有英文名"] },
  { key: "colon", test: (a) => /[：:「」|｜]/.test(a.title), yes: "标题用冒号或引号分成两段（话题 + 看点）", no: "标题写成一整句，不用冒号切段", label: ["标题分两段", "标题一整句"] },
  { key: "short-form", test: (a) => a.form === "短文", only: (a) => !!a.form, yes: "多写纯文字短文", no: "多写图文长文", label: ["纯文字短文", "图文长文"] },
  { key: "evening", test: (a) => { const d = parseTime(a.time); return d && d.getHours() >= 19; }, only: (a) => !!parseTime(a.time), yes: "晚上 7 点以后发", no: "白天发（晚上 7 点前）", label: ["晚上发", "白天发"] },
  { key: "weekend", test: (a) => { const d = parseTime(a.time); return d && (d.getDay() === 0 || d.getDay() === 6); }, only: (a) => !!parseTime(a.time), yes: "周末发", no: "工作日发", label: ["周末发", "工作日发"] },
];

// articles: [{ title, reads, time, form }]；返回 [{ key, rule, evidence, confidence, source }]
export function proposeFromData(articles, { minEach = 4, ratio = 1.3 } = {}) {
  const rows = articles.filter((a) => a.title && a.reads > 0);
  if (rows.length < 8) return [];
  const out = [];
  for (const f of FEATURES) {
    const pool = f.only ? rows.filter(f.only) : rows;
    const yes = pool.filter(f.test), no = pool.filter((a) => !f.test(a));
    if (yes.length < minEach || no.length < minEach) continue;
    const my = median(yes.map((a) => a.reads)), mn = median(no.map((a) => a.reads));
    if (!my || !mn) continue;
    const r = my / mn;
    if (r < ratio && r > 1 / ratio) continue;
    const better = r >= ratio;
    const nMin = Math.min(yes.length, no.length), lift = better ? r : 1 / r;
    const confidence = nMin >= 10 && lift >= 1.6 ? "高" : nMin >= 6 ? "中" : "低";
    out.push({
      key: `data:${f.key}:${better ? "yes" : "no"}`,
      rule: better ? f.yes : f.no,
      evidence: `${f.label[0]} ${yes.length} 篇，中位阅读 ${fmt(my)}；${f.label[1]} ${no.length} 篇，中位阅读 ${fmt(mn)}（差 ${lift.toFixed(1)} 倍）`,
      confidence, source: "数据",
    });
  }
  const order = { 高: 0, 中: 1, 低: 2 };
  return out.sort((a, b) => order[a.confidence] - order[b.confidence]);
}

// ---------- 提案收件箱 _rules-inbox.md ----------
// ## 2026-11-11 14:00 | 来源：数据
// - 规则：…
// - 依据：…
// - 可信度：中
export function parseRuleInbox(text) {
  const out = [];
  for (const part of String(text || "").split(/^## /m).slice(1)) {
    const [head, ...rest] = part.split("\n");
    const body = rest.join("\n");
    const get = (k) => (body.match(new RegExp(`^-\\s*${k}[：:]\\s*(.+)$`, "m")) || [])[1]?.trim() || "";
    const rule = get("规则");
    if (!rule) continue;
    const [at, src] = head.split("|").map((x) => x.trim());
    out.push({ at, source: (src || "").replace(/^来源[：:]\s*/, "") || "其他", rule, evidence: get("依据"), confidence: get("可信度") || "中", project: get("项目"), raw: "## " + part.trimEnd() });
  }
  return out;
}

export function formatRuleEntry(p, stamp) {
  return `## ${stamp} | 来源：${p.source || "其他"}\n- 规则：${p.rule}\n- 依据：${p.evidence || ""}\n- 可信度：${p.confidence || "中"}${p.project ? `\n- 项目：${p.project}` : ""}\n`;
}

// _rules.md 里生效的规则：「- 」开头的行
export function parseRules(text) {
  return String(text || "").split("\n").filter((l) => /^-\s+\S/.test(l)).map((l) => l.replace(/^-\s+/, "").trim());
}

export function sameRule(a, b) { return String(a).replace(/[\s，。,.（）()]/g, "") === String(b).replace(/[\s，。,.（）()]/g, ""); }

// ---------- 改动统计：两版文字差了多少行 ----------
export function diffStat(before, after) {
  const count = (t) => { const m = new Map(); for (const l of String(t || "").split("\n")) { const k = l.trim(); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };
  const a = count(before), b = count(after);
  let added = 0, removed = 0;
  for (const [k, n] of b) added += Math.max(0, n - (a.get(k) || 0));
  for (const [k, n] of a) removed += Math.max(0, n - (b.get(k) || 0));
  return { added, removed };
}

// 「三短两长」：按字数判断短文 / 长文
export function formOf(text) {
  const n = String(text || "").replace(/^---[\s\S]*?---/, "").replace(/!\[.*?\]\(.*?\)|\[\[.*?\]\]|<[^>]+>|[#>*`\-\s]/g, "").length;
  return { chars: n, form: n >= 2500 ? "长文" : "短文" };
}
