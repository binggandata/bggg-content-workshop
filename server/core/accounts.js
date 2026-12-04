// 新建 / 修改公众号账号：一个账号一个文件夹 01_Accounts/{id}/，信息都写在 _account.md 的 frontmatter 里。
import { fs, path, exists, readText, writeText, splitFrontmatter, joinFrontmatter } from "./util.js";
import { ACCOUNTS_DIR } from "./config.js";

export const ACCOUNT_SUBDIRS = ["Drafts", "Published", "Ideas", "Series", "Assets", "_reference-articles", "_inspiration", "_data"];
// 蒸馏人设的两类素材：自己写过的文章（定这个号的口吻）、喜欢的作者的文章（只学写法，按作者分子目录）
export const OWN_DIR = "_reference-articles";
export const INSPIRATION_DIR = "_inspiration";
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
详细的风格规则在 \`_style-guide.md\`。在工作台「设置 → 账号」放几篇自己写过的文章（存进 \`_reference-articles/\`）或喜欢的作者的文章（存进 \`_inspiration/{作者}/\`），点「生成风格指南」会蒸馏出人设和写法。
`;
}

const STYLE_PLACEHOLDER = `---
generated: false
---

# 风格指南（还没生成）

在工作台「设置 → 账号」里放素材，再点「生成风格指南」：

- 自己写过的文章（存进 \`_reference-articles/\`）：定这个号的口吻，越多越准，最好 10 篇以上。
- 喜欢的作者的文章（存进 \`_inspiration/{作者}/\`）：只学写法（结构、开头、节奏、标题），不照搬原文。

两样都没有的新号：先把 \`CLAUDE.md\` 里的人格、语气、内容边界写清楚，写过几篇以后再生成。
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

const ARTICLE_RE = /\.(md|txt|html?)$/i;
const countFiles = (dir) => { try { return fs.readdirSync(dir).filter((f) => ARTICLE_RE.test(f)).length; } catch { return 0; } };

// 自己的文章有几篇（生成风格指南前看一眼）
export function referenceCount(base, id) { return countFiles(path.join(base, ACCOUNTS_DIR, id, OWN_DIR)); }

// 两类素材的数量；喜欢的作者按子目录列出来
export function materialCounts(base, id) {
  const insp = path.join(base, ACCOUNTS_DIR, id, INSPIRATION_DIR);
  let authors = [];
  try { authors = fs.readdirSync(insp, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => ({ name: e.name, count: countFiles(path.join(insp, e.name)) })).filter((a) => a.count); } catch {}
  const loose = countFiles(insp);
  if (loose) authors.push({ name: "未署名", count: loose });
  return { own: referenceCount(base, id), inspiration: authors.reduce((n, a) => n + a.count, 0), authors };
}

// 文件名：去掉路径和危险字符；粘贴的文字用第一行当名字
export function materialFileName(name, text, i = 0) {
  const clean = (x) => String(x || "").split(/[\\/]/).pop().replace(/[\\/:*?"<>|#^[\]]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 60);
  let n = clean(String(name || "").replace(ARTICLE_RE, ""));
  if (!n) n = clean((String(text || "").split("\n").find((l) => l.trim()) || "").replace(/^#+\s*/, "")).slice(0, 30);
  return `${n || `文章-${Date.now()}-${i + 1}`}.md`;
}

// 存素材：kind 是 own（自己写的）或 inspiration（喜欢的作者，author 是作者名）；返回存好的库内路径
export function saveMaterials(base, accDir, { kind = "own", author = "", files = [], text = "" }) {
  const sub = kind === "inspiration" ? `${INSPIRATION_DIR}/${materialFileName(author || "未署名").replace(/\.md$/, "")}` : OWN_DIR;
  const list = [...files];
  if (String(text || "").trim()) list.push({ name: "", content: text });
  const saved = [];
  list.forEach((f, i) => {
    const content = String(f.content || "");
    if (!content.trim()) return;
    if (content.length > 2_000_000) throw new Error(`${f.name || "粘贴的文字"} 太大了`);
    let rel = `${accDir}/${sub}/${materialFileName(f.name, content, i)}`;
    if (exists(path.join(base, rel))) rel = rel.replace(/\.md$/, `-${Date.now()}.md`);
    writeText(path.join(base, rel), content);
    saved.push(rel);
  });
  return saved;
}

// 生成风格指南的提示词：自己的文章定口吻，喜欢的作者只学写法
export function stylePrompt(acc, counts, receiptRel) {
  const L = [];
  L.push(`用 init-account skill 给账号 ${acc.dir}/ 蒸馏人设和写作风格。`);
  if (counts.own) L.push(`- 自己写过的文章：${acc.dir}/${OWN_DIR}/ 下 ${counts.own} 篇（还有 _data/ 下的后台数据，如果有）。这是这个号真实的口吻，人设、语气、用词、句子长短、怎么开头收尾，都以它为准。`);
  if (counts.inspiration) {
    L.push(`- 喜欢的作者的文章：${acc.dir}/${INSPIRATION_DIR}/ 下 ${counts.inspiration} 篇（${counts.authors.map((a) => `${a.name} ${a.count} 篇`).join("、")}）。这些只用来学写法：结构怎么搭、开头怎么抓人、节奏怎么推、标题怎么起、怎么举例和讲故事（拆解写法时可以参考 bggg-creator-mimic 的方法）。`);
    L.push("  规矩：风格指南里不写这些作者的名字，不摘抄他们的原句，只写成可复用的手法；不让这个号冒充他们说话。和自己文章的口吻冲突时，以自己的为准。");
  }
  if (!counts.own) L.push("- 这个号还没有自己的文章：人设以 CLAUDE.md 和 _account.md 里写的定位、受众为准，风格指南以学来的写法为主，开头注明「等写满 5 到 10 篇后用自己的文章重新生成」。");
  L.push(`生成完整的 ${acc.dir}/_style-guide.md（覆盖现在的文件，frontmatter 写 generated: true、生成日期、用了几篇自己的文章和几篇参考文章），分「人设与口吻」「写法」两大块，每条规则尽量附一个从自己文章里摘的短例子。`);
  L.push(`再对照 ${acc.dir}/CLAUDE.md：人格、语气、常用表达、不会说的话、内容边界还是空的或者和文章对不上的，补全或修正。`);
  L.push("不要改别的账号，不要改 _account.md，不要动素材文件。");
  L.push(`做完写一份回执到 ${receiptRel}，frontmatter 有 module: init-account、status（done/partial/failed）、outputs（改过的文件）、needs_user，正文一两句总结蒸馏出了什么。`);
  return L.join("\n");
}

// ---------- 用链接当素材：一批公众号、小红书、知乎、网页链接，后台让 Agent 抓成 Markdown ----------
const LINK_RE = /https?:\/\/[^\s<>"'）)」』，。；]+/g;
export function extractLinks(text) {
  return [...new Set((String(text || "").match(LINK_RE) || []).map((u) => u.replace(/[.,;:!?]+$/, "")))].slice(0, 100);
}

export function materialDir(accDir, kind, author) {
  return kind === "inspiration" ? `${accDir}/${INSPIRATION_DIR}/${materialFileName(author || "未署名").replace(/\.md$/, "")}` : `${accDir}/${OWN_DIR}`;
}

// 链接先记进素材目录的 _links.md（抓完由 Agent 打勾），这样抓到一半断了也知道还剩哪些
export function saveLinkQueue(base, dirRel, links) {
  const f = path.join(base, dirRel, "_links.md");
  const old = readText(f) || "# 待抓取的链接\n\n工作台交给写作 Agent 抓成 Markdown，抓好的打勾，抓不了的写原因。\n";
  const have = new Set(extractLinks(old));
  const add = links.filter((u) => !have.has(u));
  if (add.length) writeText(f, `${old.trimEnd()}\n${add.map((u) => `- [ ] ${u}`).join("\n")}\n`);
  return { file: `${dirRel}/_links.md`, added: add.length };
}

export function linkPrompt({ dirRel, kind, links, queueRel }) {
  return [
    `把下面 ${links.length} 个链接逐个抓成 Markdown，存进 ${dirRel}/（一篇一个 .md，文件名用文章标题；开头写上标题、作者、发布时间、原链接）。这些是${kind === "inspiration" ? "喜欢的作者的文章，用来学写法" : "这个号自己写过的文章，用来定口吻"}。`,
    "",
    ...links.map((u) => `- ${u}`),
    "",
    "怎么抓：",
    "- 这台电脑上装了 wechat-article-to-markdown、baoyu-url-to-markdown 这类转 Markdown 的 skill 就优先用它们。",
    "- 公众号文章（mp.weixin.qq.com）：先用手机浏览器的 User-Agent 直接请求页面取正文；遇到要验证的，用浏览器打开（bggg-creator-research 的 CDP 方式）。",
    "- 小红书、抖音、微博、知乎等要登录的平台：用 bggg-creator-research 的 CDP 方式在用户已登录的浏览器里打开，按它 references/site-patterns/ 下对应站点的做法取正文；图片笔记只取文字，视频取标题和简介。",
    "- 其他网页：直接取正文，去掉导航、广告、推荐阅读。",
    "- 只存正文，不要改写、不要总结。",
    `抓好一篇就在 ${queueRel} 里把那一行的 [ ] 改成 [x]；抓不了的（要付费、被删、反爬）改成 [!] 并在行尾写原因，接着抓下一个，不要停下来问。`,
    "最后用一两句话说抓到了几篇、哪些没抓到。",
  ].join("\n");
}
