// 首页发来的一句话：先判断是哪类事，再决定去哪处理。纯函数，本地算，几毫秒出结果。
// 不是按关键词先到先得，而是按「意图」打分：写作动作（写、润色、改写、审稿、排版……）和选了账号最能说明是写稿；
// 链接只是来源，单独出现时才算「资料」；明确说「入库、收进资料」才去资料页。
// 拿不准（几类都有、或者信号太弱）时 confidence = "low"，服务端再请一个快模型判断。
//
// 新稿件 → 建项目、打开稿件页、交给这篇的 Agent（带着来源链接）；旧稿件 → 跳过去在那篇里做；
// 排期 / 选题 / 资料 / 团队 → 跳到对应页面，对话留在右边；其余 → 就在右边聊。

const key = (s) => String(s || "").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");

const URL_RE = /https?:\/\/\S+|mp\.weixin\.qq\.com\/\S+|feishu\.cn\/\S+|larksuite\.com\/\S+/gi;
const NEW_RE = /(写|出|来|做|起)(一|个|篇)+(篇|个)?(关于)?|立(个)?项|起稿|新(文章|稿)|开(个|一)?新(稿|项目|文章)|帮我写|写篇/;
const REWRITE_RE = /润色|改写|重写|改稿|洗稿|扩写|缩写|精简|校对|二创|仿写|按.{1,12}(的)?风格|改成.{1,12}(的)?(风格|口吻|调性)|优化(一下)?(这篇|文章|稿子|标题)/;
const WRITE_RE = /审(一下|稿)|排版|配图|封面|成稿|定稿|出初稿|写初稿|改一下(文章|稿子)/;
const ARTICLE_NOUN = /稿子|文章|初稿|推文|长文|短文|原稿|草稿/;
const LIBRARY_RE = /入库|收进|存进|存到资料|放进资料|资料库|调研库|收集资料|攒资料|建(个|一个)?资料/;
const SCHEDULE_RE = /排期|日历|这周|下周|本周|三短两长|哪天发|发布时间|还差几篇|排一下/;
const TOPIC_RE = /选题|出(几|\d+|十|五|三)?个?题|打分|拆成系列|选题会/;
const TEAM_RE = /团队|谁(手上|最忙)|进度|派(给|活)/;

// 账号从 _account.md 来：id、name 和 aliases（「大号」「视频号」这类叫法）都能认出这个号。
// accounts: [{ id, name, aliases }]；越长的叫法越先比，免得长名字被更短的别名抢走
function accountHints(accounts = []) {
  const out = [];
  for (const a of accounts || []) {
    for (const w of [a.id, a.name, ...(a.aliases || [])]) {
      const k = String(w || "").trim();
      if (k.length >= 2) out.push({ id: a.id, word: k.toLowerCase() });
    }
  }
  return out.sort((x, y) => y.word.length - x.word.length);
}

export const PAGES = { schedule: "articles", topics: "topics", library: "library", team: "team" };

// 标题：只认作者明说的——《…》，或「标题是「…」」。其余一律交给模型读懂这段话再起（titlePrompt），
// 不从「写一篇 X」里截字：截出来的常是「稿子」「这个」或半句话
export function guessTitle(text) {
  const t = String(text || "");
  const m1 = t.match(/《([^》]{2,80})》/);
  if (m1) return m1[1].trim();
  const m2 = t.match(/(?:标题|选题|题目)(?:是|叫|：|:)?\s*[「“"]([^」”"]{2,80})[」”"]/);
  if (m2) return m2[1].trim();
  return "";
}

export function guessAccount(text, accounts = []) {
  const t = String(text || "").toLowerCase();
  return accountHints(accounts).find((h) => t.includes(h.word))?.id || "";
}

export function researchPaths(text) {
  return [...new Set((String(text || "").match(/02_Research\/[^\s，。、；）)」]+/g) || []).map((p) => p.replace(/\/+$/, "")))];
}

export function sourceLinks(text) {
  return [...new Set((String(text || "").match(URL_RE) || []).map((u) => u.replace(/[，。；！？)）」』\]]+$/, "")))];
}

// projects: [{ dir, title }]
export function matchProject(text, projects) {
  const t = String(text || "");
  const direct = projects.find((p) => t.includes(p.dir));
  if (direct) return direct;
  const k = key(t);
  let best = null, bestLen = 0;
  for (const p of projects) {
    const pk = key(p.title);
    if (pk.length < 6) continue;
    if (k.includes(pk) && pk.length > bestLen) { best = p; bestLen = pk.length; continue; }
    // 标题开头的 14 个字出现在话里也算（长标题大家只会说前半句）
    const head = pk.slice(0, Math.min(pk.length, 14));
    if (head.length >= 10 && k.includes(head) && head.length > bestLen) { best = p; bestLen = head.length; }
  }
  return best;
}

// 各类意图的分数，附上命中的理由
export function scoreIntent(text, { account = "", accounts = [] } = {}) {
  const t = String(text || "");
  const s = { write: 0, library: 0, schedule: 0, topics: 0, team: 0 };
  const why = [];
  const hit = (kind, re, n, label) => { if (re.test(t)) { s[kind] += n; why.push(label); } };
  hit("write", NEW_RE, 3, "要写一篇");
  hit("write", REWRITE_RE, 3, "要润色或改写稿子");
  hit("write", WRITE_RE, 3, "是写作流程里的一步");
  hit("write", ARTICLE_NOUN, 1, "说到了稿子 / 文章");
  if (account || guessAccount(t, accounts)) { s.write += 2; why.push(account ? "选了发哪个号" : "点了账号"); }
  hit("library", LIBRARY_RE, 3, "要存进资料库");
  if (sourceLinks(t).length) { s.library += 1; why.push("带了链接"); }
  hit("schedule", SCHEDULE_RE, 3, "和排期有关");
  hit("topics", TOPIC_RE, 3, "和选题有关");
  hit("team", TEAM_RE, 3, "和团队进度有关");
  return { scores: s, why };
}

export function routeIntent(text, { projects = [], account = "", accounts = [] } = {}) {
  const t = String(text || "").trim();
  if (!t) return { kind: "chat", confidence: "high" };
  const { scores, why } = scoreIntent(t, { account, accounts });
  const sources = sourceLinks(t);
  const mode = REWRITE_RE.test(t) ? "rewrite" : "write";
  const newArticle = (confidence) => ({
    kind: "new", mode, confidence, title: guessTitle(t), account: account || guessAccount(t, accounts), research: researchPaths(t), sources,
    length: /长文|深度|教程|实操/.test(t) ? "长文" : /短文/.test(t) ? "短文" : "",
    reason: why.filter((w) => w !== "带了链接").join("、") || "要写一篇",
  });

  // 话里点了一篇已有的稿件，又没说要另起一篇 → 去那篇
  const proj = matchProject(t, projects);
  const wantsNew = NEW_RE.test(t);
  if (proj && !(wantsNew && /《[^》]+》/.test(t) && !t.includes(proj.dir) && key(guessTitle(t)) !== key(proj.title))) {
    return { kind: "existing", confidence: "high", project: { dir: proj.dir, title: proj.title }, reason: "说到了已有的稿件" };
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [[top, best], [second, next]] = ranked;
  const strong = ranked.filter(([, v]) => v >= 3).map(([k]) => k);
  // 只有写作是强信号：写稿（链接、资料都只是来源）
  if (strong.length === 1 && top === "write") return newArticle("high");
  // 只有一类强信号、而且明显领先：去那一页
  if (strong.length === 1 && best - next >= 2) return { kind: top, page: PAGES[top], confidence: "high", reason: why.join("、") };
  // 几类都有强信号（比如「收进资料库，后面要写一篇」），或者只有弱信号（只有链接、只有账号）：拿不准，交给模型判断
  if (best > 0) {
    const guess = top === "write" ? newArticle("low") : { kind: top, page: PAGES[top], reason: why.join("、") };
    return { ...guess, confidence: "low", candidates: ranked.filter(([, v]) => v > 0).map(([k]) => k) };
  }
  return { kind: "chat", confidence: "high" };
}

// 给快模型的判断提示词：只要一行 JSON
export function classifyPrompt(text, { projects = [], account = "" } = {}) {
  const list = projects.slice(0, 40).map((p) => `- ${p.title}`).join("\n");
  return [
    "你是内容团队工作台的分诊员。作者在首页说了一句话，判断这件事该去哪里做。只输出一行 JSON，不要解释，不要代码块。",
    '格式：{"kind":"new|existing|schedule|topics|library|team|chat","project":"existing 时填已有稿件的标题原文，否则空","title":"new 时给一个暂定标题，看不出来就空","reason":"一句话理由"}',
    "",
    "kind 的含义：",
    "- new：要产出一篇稿子。包括从零写、拿到现成的稿子或链接要润色 / 改写 / 按某个号的风格重写、审稿、排版、配图。链接和资料只是素材来源，不改变这是写作任务。",
    "- existing：针对下面列出的某篇已有稿件做事。",
    "- library：只是要把链接、文件存进资料库或做调研，暂时不写稿。",
    "- schedule：排期、这周发几篇、三短两长。",
    "- topics：出选题、给选题打分、拆系列。",
    "- team：看团队进度、谁手上有几篇。",
    "- chat：问问题、闲聊，不需要去哪个页面。",
    account ? `\n作者在输入框上选了发哪个号：${account}（这通常说明是写稿）。` : "",
    list ? `\n已有的稿件（近期）：\n${list}` : "",
    "",
    `作者说：${text}`,
  ].filter((x) => x !== "").join("\n");
}

export function parseClassify(out) {
  const m = String(out || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    return ["new", "existing", "schedule", "topics", "library", "team", "chat"].includes(j.kind) ? j : null;
  } catch { return null; }
}

// 新稿件的暂定标题：交给快模型读懂这段话再起，不拿开头几个字凑。
// 话里看不出写什么（内容都在链接、附件里）就返回空，由 Agent 读完资料再定。
export function titlePrompt(text, { attach = [] } = {}) {
  return [
    "作者在内容工作台首页交代了一篇要写的公众号稿子。读懂这段话，给这篇稿子起一个暂定标题。只输出一行 JSON，不要解释，不要代码块。",
    '格式：{"title":"暂定标题，看不出写什么就空","reason":"一句话说你从哪看出来的"}',
    "",
    "要求：",
    "- 标题概括这篇要写的主题（写什么、给谁看），不是复述作者的话。不要用「这是甲方给我的需求」「帮我写一篇」这类交代任务的话当标题。",
    "- 30 个字以内，简体中文，中英文之间加空格，不用双引号。",
    "- 作者明确给了标题（《…》、「标题是…」）就原样用。",
    "- 主题只在链接、附件里，话里看不出写什么，title 就留空，不要猜。",
    attach.length ? `\n附件：${attach.join("、")}` : "",
    "",
    `作者说：${text}`,
  ].filter((x) => x !== "").join("\n");
}

export function parseTitle(out) {
  const m = String(out || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const title = String(j.title || "").replace(/^[《「“"]|[》」”"]$/g, "").replace(/\s+/g, " ")
      .replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, "$1 $2").replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, "$1 $2").trim().slice(0, 40);
    return { title, reason: String(j.reason || "") };
  } catch { return null; }
}
