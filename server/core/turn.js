// 每轮发给模型的那条消息怎么拼：换模型时的续聊衔接、作者在两轮之间手改了稿子、上一轮被停了、命令行失败的说法。
// 纯函数，不碰文件，有测试（test/turn.test.mjs）。
import { diffStat } from "./rules.js";

export const ROLE_HEAD = { user: "我", assistant: "AI" };

// 不算对话内容的占位回复
const PLACEHOLDER = /^（(已停止|没有文字回复)）$|^出错了（退出码|^启动失败：/;
export const isPlaceholder = (t) => PLACEHOLDER.test(String(t || "").trim());

// ---------- 每家模型各自的会话 ----------
// 存档 frontmatter 里一行：「claude:会话id@12 codex:线程id@20」，@ 后面是这家模型上次回完时对话有几条消息
export function parseSessions(str) {
  const out = {};
  for (const part of String(str || "").split(/\s+/).filter(Boolean)) {
    const m = part.match(/^([a-z][\w-]*):(.+?)(?:@(\d+))?$/);
    if (m) out[m[1]] = { id: m[2], upto: m[3] ? Number(m[3]) : 0 };
  }
  return out;
}

export function formatSessions(map) {
  return Object.entries(map || {}).filter(([, v]) => v?.id).map(([k, v]) => `${k}:${v.id}@${Number(v.upto) || 0}`).join(" ");
}

// ---------- 续聊衔接 ----------
// 这家模型没看到的那几轮（messages 是这一轮发出之前的全部消息，from 是它上次回完时的条数）。
// 预算内先保证作者的话（要求、纠正都在里面），AI 的回复只有最近两条留得长，更早的只留开头一句。
// 带不下的从最早的开始丢，并告诉模型完整记录在哪个文件。
export function carryOver(messages, { from = 0, budget = 6000, file = "", resumed = false } = {}) {
  const list = (messages || []).slice(Math.max(0, from)).filter((m) => (m.role === "user" || m.role === "assistant") && m.text && !isPlaceholder(m.text));
  if (!list.length) return "";
  const lastAi = list.map((m, i) => (m.role === "assistant" ? i : -1)).filter((i) => i >= 0).slice(-2);
  const clip = (t, n) => { const s = String(t).trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };
  const picked = [];
  let used = 0, dropped = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    const body = m.role === "user" ? clip(m.text, 1500) : lastAi.includes(i) ? clip(m.text, 1200) : clip(m.text.split("\n").find((l) => l.trim()) || "", 160);
    const line = `【${ROLE_HEAD[m.role]}】${body}`;
    if (used + line.length > budget && picked.length) { dropped = i + 1; break; }
    picked.unshift(line);
    used += line.length;
  }
  const head = resumed
    ? "你上次回复之后，这段对话里又有了下面这几轮（多半是作者换了别的模型做的；供参考，文件以现在磁盘上的为准，动手前先读）："
    : "这段对话之前是别的模型在做，下面是前面的对话（供参考；文件以现在磁盘上的为准，动手前先读）：";
  const tail = dropped ? `\n（更早的 ${dropped} 条没带上${file ? `，完整记录在 \`${file}\`，需要时自己读` : ""}。）` : "";
  return `${head}\n${picked.join("\n")}${tail}`;
}

// ---------- 作者在两轮之间手改了什么 ----------
// seen：上一轮结束时项目里文字文件的内容（Map 路径 → 内容）；now：这一轮发出前的。
// 只看两轮之间的变化，所以是作者（或别的工具）改的，不是 Agent 自己改的。
export function authorEdits(seen, now) {
  if (!seen || !now) return [];
  const out = [];
  for (const [rel, text] of now) {
    if (!seen.has(rel)) { out.push({ rel, created: true, added: 0, removed: 0 }); continue; }
    const before = seen.get(rel);
    if (before !== text) out.push({ rel, ...diffStat(before || "", text || "") });
  }
  for (const rel of seen.keys()) if (!now.has(rel)) out.push({ rel, deleted: true, added: 0, removed: 0 });
  return out.filter((x) => x.created || x.deleted || x.added || x.removed);
}

// 稿子、笔记这类作者会手改的文件才提醒；工作台自己写的记录不算
const NOISE = /(^|\/)(_runs|_chat|_review|_versions|\.trash)\/|(^|\/)project\.md$|\.receipt\.md$/;

export function editsNote(edits, dir = "") {
  const list = (edits || []).filter((e) => !NOISE.test(e.rel)).slice(0, 8);
  if (!list.length) return "";
  const short = (r) => (dir && r.startsWith(dir + "/") ? r.slice(dir.length + 1) : r);
  const what = list.map((e) => `${short(e.rel)}${e.created ? "（新建）" : e.deleted ? "（删了）" : `（+${e.added} −${e.removed} 行）`}`).join("、");
  return `【你上一轮之后，这些文件被改过（多半是作者手改的）：${what}】以现在这版为准：动手前先重新读这些文件，作者改过的句子不要改回去、不要再润色，除非作者这次点名要改。`;
}

// ---------- 上一轮被停 ----------
export function stoppedNote(messages) {
  const last = [...(messages || [])].reverse().find((m) => m.role === "assistant");
  if (!last || String(last.text || "").trim() !== "（已停止）") return "";
  return "【上一轮作者中途停掉了，可能只做了一半；先看看文件现在的状态，再按这条消息接着做】";
}

// ---------- 命令行失败：给作者看得懂的说法 ----------
const CLI_NAME = { claude: "Claude Code（claude）", codex: "Codex（codex）", antigravity: "Antigravity（agy）" };

export function explainFailure(provider, raw) {
  const t = String(raw || "");
  const cli = CLI_NAME[provider] || provider || "命令行";
  const bin = { claude: "claude", codex: "codex", antigravity: "agy" }[provider] || provider;
  if (/OAuth session expired|token_expired|refresh token|not logged in|Invalid API key|authentication_error|Failed to authenticate|\b401\b|Please run .*login/i.test(t))
    return `${cli} 的登录过期了。在终端运行 \`${bin}\` 按提示重新登录，然后点你上一条消息下面的「放回输入框」再发一次。`;
  if (/ENOENT|command not found|not recognized as an internal or external command|spawn .* ENOENT/i.test(t))
    return `找不到 ${cli}。先在终端里装好并能直接运行 \`${bin}\`，或者到设置里填它的完整路径。`;
  if (/rate.?limit|\b429\b|usage limit|quota|overloaded|\b529\b/i.test(t))
    return `${cli} 这会儿被限流或额度用完了。等一会再发，或者在输入框上面换一个模型。`;
  if (/prompt is too long|context.{0,20}(length|window).{0,20}(exceed|too)|maximum context/i.test(t))
    return "这段对话太长，模型装不下了。点「新对话」重开一段（稿子和记忆都在，不会丢），或者换一个上下文更大的模型。";
  return "";
}

// ---------- 模块提示词放进对话时 ----------
// 后台运行用的提示词末尾要求手写回执文件、往 _runs/log.md 记一行、往 skill 的 inbox 写经验；
// 对话里有工作台工具时这些都由 submit_receipt / add_lesson 做，留着会让 Agent 重复写日志、写错地方。
export const RECEIPT_TAIL = /\n+## 做完后交回工作台[\s\S]*$/;

export function chatModulePrompt(text, { mcp = false } = {}) {
  const t = String(text || "");
  if (!mcp || !RECEIPT_TAIL.test(t)) return t;
  return t.replace(RECEIPT_TAIL, "\n\n## 做完后\n\n调工作台的 submit_receipt 交回执（它会写回执文件、在 _runs/log.md 记一行，不用再手写）。这次出现了可以复用的做法，用 add_lesson 记成候选经验。");
}
