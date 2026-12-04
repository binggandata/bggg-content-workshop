// 新建 / 修改公众号账号：一个账号一个文件夹 01_Accounts/{id}/，信息都写在 _account.md 的 frontmatter 里。
import { fs, path, exists, readText, writeText, splitFrontmatter, joinFrontmatter } from "./util.js";
import { ACCOUNTS_DIR } from "./config.js";

export const ACCOUNT_SUBDIRS = ["Drafts", "Published", "Ideas", "Series", "Assets", "_reference-articles", "_data"];
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;

export function validAccountId(id) { return ID_RE.test(String(id || "")); }

// 「a、b，c」「a, b」或数组都行
export function splitWords(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return String(v || "").split(/[、,，;；\n]+/).map((x) => x.trim()).filter(Boolean);
}

// 表单里的「不提哪些词 / 必须提哪些词」变成 _account.md 的 checks
export function checksFromForm({ forbid, forbidLabel, require: req, requireLabel } = {}) {
  const out = [];
  const f = splitWords(forbid), r = splitWords(req);
  if (f.length) out.push({ label: forbidLabel || `不提 ${f.join(" / ")}`, forbid: f });
  if (r.length) out.push({ label: requireLabel || `要提到 ${r.join(" / ")}`, require: r });
  return out;
}

export function accountFm(input) {
  const fm = { name: String(input.name || "").trim() };
  if (input.audience) fm.audience = String(input.audience).trim();
  if (input.positioning) fm.positioning = String(input.positioning).trim();
  const aliases = splitWords(input.aliases);
  if (aliases.length) fm.aliases = aliases;
  const checks = input.checks || checksFromForm(input);
  if (checks.length) fm.checks = checks;
  if (input.wechat_alias) fm.wechat_alias = String(input.wechat_alias).trim();
  if (input.wechat_author) fm.wechat_author = String(input.wechat_author).trim();
  return fm;
}

const ACCOUNT_BODY = `
账号名称、受众和定位。工作台从这里读。

- \`aliases\`：平时怎么叫这个号，首页说「发 XX 号」也能认出来。
- \`checks\`：提交前按这个号查的规矩（\`forbid\` 提到就提醒，\`require\` 一个都没提到就提醒）。
- \`wechat_alias\`：公众号凭证的名字（AppID / AppSecret 存在本机，不进写作库）；\`wechat_author\`：发布时的作者名。
`;

function personaMd(fm) {
  return `# ${fm.name}

> 这个号的人格和写作风格。写这个号的稿子时，Agent 先读这里，再读 \`_style-guide.md\` 和 \`_rules.md\`。

## 定位
${fm.positioning || "（这个号是干什么的、和别的号有什么不同）"}

## 写给谁
${fm.audience || "（读者是谁、他们关心什么、读完想得到什么）"}

## 人格
- 以谁的身份说话：（比如「一个每天折腾 AI 工具的工程师」）
- 语气：（比如「像跟朋友聊天，直接、不端着」）
- 常用的表达：
- 不会说的话：

## 内容边界
- 写什么：
- 不写什么：

## 风格指南
详细的风格规则在 \`_style-guide.md\`。把这个号的历史文章放进 \`_reference-articles/\`（一篇一个 md），在工作台「设置 → 账号」点「生成风格指南」，会自动分析生成。
`;
}

const STYLE_PLACEHOLDER = `---
generated: false
---

# 风格指南（还没生成）

把这个号的历史文章放进同目录的 \`_reference-articles/\`（一篇一个 md，越多越准，至少 3 篇），然后在工作台「设置 → 账号」点「生成风格指南」。

没有历史文章的新号：先把 \`CLAUDE.md\` 里的人格、语气、内容边界写清楚，写过几篇以后再生成。
`;

// 建账号：文件夹、子目录、_account.md、CLAUDE.md（人格）、_style-guide.md（占位）。已存在就报错，不覆盖。
export function createAccount(base, input) {
  const id = String(input.id || "").trim();
  if (!validAccountId(id)) throw new Error("文件夹名要用英文字母开头，只能有字母、数字、- 和 _，2 到 40 个字符");
  const fm = accountFm(input);
  if (!fm.name) throw new Error("要填账号名称");
  const dir = `${ACCOUNTS_DIR}/${id}`, abs = path.join(base, dir);
  if (exists(abs)) throw new Error(`${dir} 已经有了`);
  for (const d of ACCOUNT_SUBDIRS) fs.mkdirSync(path.join(abs, d), { recursive: true });
  writeText(path.join(abs, "_account.md"), joinFrontmatter(fm, ACCOUNT_BODY));
  writeText(path.join(abs, "CLAUDE.md"), personaMd(fm));
  writeText(path.join(abs, "_style-guide.md"), STYLE_PLACEHOLDER);
  if (input.layout_skill || input.layout_theme) writeText(path.join(abs, "_layout.md"), joinFrontmatter({ skill: input.layout_skill || "", theme: input.layout_theme || "" }, `\n# ${fm.name} 排版配置\n`));
  return { id, dir };
}

// 改账号信息：只改 frontmatter 里给了的字段，正文不动
export function updateAccount(base, id, input) {
  const p = path.join(base, ACCOUNTS_DIR, id, "_account.md");
  const { fm, body } = splitFrontmatter(readText(p) || "");
  const next = { ...fm };
  for (const k of ["name", "audience", "positioning", "wechat_alias", "wechat_author"]) if (input[k] !== undefined) { const v = String(input[k]).trim(); if (v) next[k] = v; else delete next[k]; }
  if (input.aliases !== undefined) { const a = splitWords(input.aliases); if (a.length) next.aliases = a; else delete next.aliases; }
  if (input.checks !== undefined || input.forbid !== undefined || input.require !== undefined) {
    const c = input.checks || checksFromForm(input);
    if (c.length) next.checks = c; else delete next.checks;
  }
  if (!next.name) throw new Error("要填账号名称");
  writeText(p, joinFrontmatter(next, body || ACCOUNT_BODY));
  return { id };
}

// 历史文章有几篇（生成风格指南前看一眼）
export function referenceCount(base, id) {
  try { return fs.readdirSync(path.join(base, ACCOUNTS_DIR, id, "_reference-articles")).filter((f) => /\.(md|txt|html?)$/i.test(f)).length; } catch { return 0; }
}
