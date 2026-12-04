// 提交前自查：能用程序判断的规矩，不靠人记。纯函数，有测试。
import { countDoc } from "./wordcount.js";
// level：ok 通过 / warn 提醒（不拦） / block 拦住（改完才能提交） / info 需要人或 Agent 看

const SKIP_SECTIONS = ["修辞禁止", "标点禁止", "排版禁止", "使用规则"];

// 从 03_Resources/Global-Forbidden-Words.md 读禁止词：开头禁句只查开头，结尾禁句只查结尾，其余全文查
export function parseForbidden(md) {
  const out = { opening: [], ending: [], anywhere: [] };
  let sec = "";
  for (const line of String(md || "").split("\n")) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) { sec = h[1].trim(); continue; }
    const b = line.match(/^\s*-\s+(.+)$/);
    if (!b || SKIP_SECTIONS.some((s) => sec.includes(s))) continue;
    const raw = b[1].replace(/（[^）]*）|\([^)]*\)/g, "").trim();
    for (let w of raw.split("/")) {
      w = w.trim();
      if (w.length < 2 || /XX|\bN\b|：|:/.test(w) || w.length > 16) continue;
      const bucket = sec.includes("开头") ? out.opening : sec.includes("结尾") ? out.ending : out.anywhere;
      if (!bucket.includes(w)) bucket.push(w);
    }
  }
  return out;
}

// 去掉 frontmatter、代码、链接地址、图片，只留正文文字
export function plainBody(md) {
  return String(md || "")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function hits(text, words) {
  const out = [];
  for (const w of words) {
    let i = text.indexOf(w);
    if (i < 0) continue;
    out.push(`「${w}」：…${text.slice(Math.max(0, i - 10), i + w.length + 10).replace(/\s+/g, " ")}…`);
  }
  return out;
}

export function countChars(md) {
  return plainBody(md).replace(/[#>*_\-\s|]/g, "").length;
}

// input: { final, finalName, critique, score, scoreValue, length, account, forbidden, html, brief, models }
export function runGates(input) {
  const g = [];
  const add = (id, label, level, detail = "", examples = []) => g.push({ id, label, level, detail, examples: examples.slice(0, 5) });
  const final = input.final || "";
  if (!final.trim()) {
    add("final", "有终稿", "block", "还没有终稿（05-final.md 或 03-edited.md）。先在「审改」阶段跑一轮。");
    return g;
  }
  const text = plainBody(final);

  // 1 流水线
  const missing = [!input.critique && "审稿 02-critique.md", !input.score && "打分 04-score.md"].filter(Boolean);
  if (missing.length) add("pipeline", "审稿和打分跑过", "block", `缺${missing.join("、")}。流水线不允许跳过 Critic。`);
  else add("pipeline", "审稿和打分跑过", "ok", input.scoreValue != null ? `评分 ${input.scoreValue}` : "");

  // 2 写审不同模型
  const m = input.models || {};
  if (m.draft && m.review) add("models", "写和审不是同一个模型", m.draft === m.review ? "warn" : "ok", m.draft === m.review ? `初稿和审稿都是 ${m.draft}` : `初稿 ${m.draft}，审稿 ${m.review}`);
  else add("models", "写和审不是同一个模型", "info", "运行记录里没找到是哪个模型写的，人工确认一下");

  // 3 禁止词和标点
  const fb = input.forbidden || { opening: [], ending: [], anywhere: [] };
  const head = text.replace(/^\s*#.*\n/, "").slice(0, 200), tail = text.slice(-300);
  const bad = [...hits(head, fb.opening), ...hits(tail, fb.ending), ...hits(text, fb.anywhere)];
  add("words", "没有禁止词", bad.length ? "block" : "ok", bad.length ? `${bad.length} 处` : "", bad);
  const quotes = (text.match(/[“”]/g) || []).length;
  add("quotes", "引号用「」", quotes ? "block" : "ok", quotes ? `有 ${quotes} 个中文双引号` : "");
  const emoji = text.match(/\p{Extended_Pictographic}/gu) || [];
  add("emoji", "没有 emoji", emoji.length ? "block" : "ok", emoji.length ? `${emoji.length} 个：${[...new Set(emoji)].slice(0, 8).join(" ")}` : "");
  const hr = String(final).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/```[\s\S]*?```/g, "").match(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/gm) || [];
  add("hr", "没有 --- 分割线", hr.length ? "block" : "ok", hr.length ? `${hr.length} 条` : "");
  const sp = [];
  const re = /[一-鿿][A-Za-z]|[A-Za-z][一-鿿]/g;
  let mm;
  while ((mm = re.exec(text)) && sp.length < 20) sp.push(`…${text.slice(Math.max(0, mm.index - 6), mm.index + 8).replace(/\s+/g, " ")}…`);
  add("spacing", "中英文之间有空格", sp.length ? "warn" : "ok", sp.length ? `至少 ${sp.length} 处挨着` : "", sp);

  // 4 篇幅
  const wc = countDoc(final, { rule: input.wordRule || "wechat" });
  const chars = wc.total, form = wc.form;
  if (input.length) add("length", "篇幅符合任务单", input.length === form ? "ok" : "warn", `约 ${chars} 字，算${form}；任务单要${input.length}`);
  else add("length", "篇幅", "ok", `约 ${chars} 字，算${form}`);

  // 5 账号范围：每个号自己的规矩写在 _account.md 的 checks（见 data.js 的 normChecks）
  for (const c of input.accountChecks || []) {
    if (c.forbid?.length) {
      const off = hits(text, c.forbid);
      add("scope", c.label || `不提 ${c.forbid.join(" / ")}`, off.length ? "warn" : "ok", off.length ? c.note || `提到了 ${c.forbid.filter((w) => text.includes(w)).join(" / ")}，确认是不是主线` : "", off);
    }
    if (c.require?.length) {
      const has = c.require.some((w) => text.toLowerCase().includes(String(w).toLowerCase()));
      add("scope", c.label || `要提到 ${c.require.join(" / ")}`, has ? "ok" : "warn", has ? "" : c.note || `正文没提到 ${c.require.join(" / ")}`);
    }
  }

  // 6 来源、任务单、商单：交给人和 Agent
  add("sources", "数据和引述标了来源", "info", "数字和引用附近要有出处，让 Agent 逐条核一遍");
  if (input.brief) add("brief", "客户要求逐条核对", "info", "有 _brief/要求清单.md，提交前逐条对一遍");

  // 7 公众号 HTML（排过版才查）
  if (input.html) {
    const h = input.html;
    const issues = [];
    if (/data:image/.test(h)) issues.push("残留 data:image 内嵌图片");
    if (!/text-align/.test(h)) issues.push("没写 text-align，粘进后台会报对齐异常");
    const bare = (h.match(/<p>(?!\s*<\/p>)/g) || []).length;
    if (bare) issues.push(`${bare} 个没有样式的 <p>`);
    add("html", "公众号 HTML 能直接粘", /data:image/.test(h) ? "block" : issues.length ? "warn" : "ok", issues.join("；"));
  }
  return g;
}

export function gateSummary(g) {
  const block = g.filter((x) => x.level === "block").length, warn = g.filter((x) => x.level === "warn").length;
  return { ok: block === 0, block, warn };
}
