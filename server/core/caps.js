// AI 对话里「$」能力候选的纯函数部分：读 SKILL.md 的说明、找输入框里正在打的 $词、打分筛选、发送前把 $名字 翻译成各家模型听得懂的说法。
// 不依赖 Obsidian，有测试。

// SKILL.md 开头 frontmatter 里的 name / description（description 可能是 > 或 | 多行）
export function skillMeta(text) {
  const m = String(text || "").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const lines = m[1].split(/\r?\n/);
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^(name|description):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^[>|][+-]?$/.test(v) || v === "") {
      const buf = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === "")) buf.push(lines[++i].trim());
      v = buf.filter(Boolean).join(" ");
    }
    out[kv[1]] = v.replace(/^["']|["']$/g, "");
  }
  return out;
}

// 光标前正在打的「$词」：$ 要在开头、空白、汉字或中文标点后面（英文字母后面不算，免得 a$b 也弹）；中文输入法打出来的 ￥ 也算；返回 { start, query } 或 null
export function dollarToken(value, caret) {
  const before = String(value || "").slice(0, caret);
  const m = before.match(/(^|[\s\u3000-\u303f\u4e00-\u9fff\uff00-\uffef])[$￥¥]([^\s$￥¥]*)$/);
  if (!m) return null;
  return { start: before.length - m[2].length - 1, query: m[2] };
}

// 打分：名字开头命中 > 名字包含 > 分组或说明包含；中文也能搜说明（$配图 → 配图类 skill）
export function rankCaps(items, query, limit = 60) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return items.slice(0, limit);
  const parts = q.split(/[\s]+/).filter(Boolean);
  const scored = [];
  for (const it of items) {
    const name = it.name.toLowerCase(), desc = (it.desc || "").toLowerCase(), grp = (it.group || "").toLowerCase();
    let score = 0, ok = true;
    for (const w of parts) {
      if (name === w) score += 0;
      else if (name.startsWith(w)) score += 1;
      else if (name.split(/[-_:]/).some((x) => x.startsWith(w))) score += 2;
      else if (name.includes(w)) score += 3;
      else if (desc.includes(w) || grp.includes(w)) score += 6;
      else { ok = false; break; }
    }
    if (ok) scored.push([score, it]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name)).slice(0, limit).map((x) => x[1]);
}

const MENTION = /(^|[\s　-〿一-鿿＀-￯])[$￥¥]([^\s$￥¥，。、；：）」]+)/g;

// 中文输入法打 $ 出来的是 ¥ 或 ￥：点名了候选里有的能力，统一换回 $（「¥5 左右」这种不在候选里，不动）
export function normalizeCaps(text, items) {
  const names = new Set(items.map((it) => it.name.toLowerCase()));
  return String(text || "").replace(MENTION, (all, pre, name) => (names.has(name.toLowerCase()) ? `${pre}$${name}` : all));
}

// 消息里点名的 $名字（必须在候选里；¥ ￥ 也算）
export function mentionedCaps(text, items) {
  const byName = new Map(items.map((it) => [it.name.toLowerCase(), it]));
  const out = [];
  for (const m of String(text || "").matchAll(MENTION)) {
    const it = byName.get(m[2].toLowerCase());
    if (it && !out.includes(it)) out.push(it);
  }
  return out;
}

// 发送前：把点名的能力翻译成这家模型的用法，追加在消息末尾；Claude / agy 以 $skill 开头时换成原生的 /skill
export function applyCaps(provider, text, items) {
  const hits = mentionedCaps(text, items);
  if (!hits.length) return { text, hits };
  let body = normalizeCaps(text, items);
  const lead = body.match(/^\$([^\s$]+)/);
  if (lead && provider !== "codex") {
    const it = hits.find((h) => h.name.toLowerCase() === lead[1].toLowerCase());
    if (it && (it.kind === "skill" || it.kind === "command")) body = "/" + body.slice(1);
  }
  const say = hits.map((it) => {
    if (provider === "codex") return `- $${it.name}：用 skill「${it.name}」${it.path ? `（${it.path}）` : ""}，先读它的 SKILL.md 再照做`;
    if (it.kind === "agent") return `- $${it.name}：用 Task 工具交给子 agent「${it.name}」去做`;
    if (it.kind === "command") return `- $${it.name}：执行命令 /${it.name}${it.path ? `（${it.path}）` : ""}`;
    if (it.kind === "mcp") return `- $${it.name}：用 MCP 服务「${it.name}」的工具`;
    if (provider === "claude") return `- $${it.name}：用 Skill 工具调用「${it.name}」，按它的说明做`;
    return `- $${it.name}：用 skill「${it.name}」${it.path ? `（${it.path}）` : ""}，先读它的 SKILL.md 再照做`;
  });
  return { text: `${body}\n\n这条消息点名要用的能力：\n${say.join("\n")}`, hits };
}
