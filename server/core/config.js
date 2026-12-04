// 默认配置。初始化时写进 00_Dashboard/_workbench/，之后以文件为准，可以手动改。
import { path, listDir, readText, splitFrontmatter, joinFrontmatter, writeText, exists } from "./util.js";

export const WB_DIR = "00_Dashboard/_workbench";
export const TOPICS_DIR = "00_Topics";
export const CANVAS_PATH = "00_Topics/选题画布.canvas";
export const ACCOUNTS_DIR = "01_Accounts";
export const RESEARCH_DIR = "02_Research";
// 用户自己的 skill 记忆（内置 skill 只读，升级会整个替换）：{skill}/LESSONS.md、accounts/{账号}.md、inbox.md
export const SKILL_MEMORY_DIR = `${WB_DIR}/skill-memory`;

export const PROVIDERS = {
  claude: { label: "Claude", models: ["opus", "sonnet", "haiku"] },
  antigravity: { label: "Gemini", models: ["gemini-4-argon", "gemini-3.8-flash"] },
  codex: { label: "Codex", models: ["gpt-6.1-sol", "gpt-6.1-terra"] },
  none: { label: "人 / 脚本", models: [""] },
};

export const MODE_LABEL = { chat: "对话", background: "后台", human: "人", script: "脚本" };

// reads 里以 @ 开头的是特殊输入，其余是其他模块的 id
export const DEFAULT_MODULES = [
  { id: "research", name: "调研", order: 1, skill: "bggg-creator-research", provider: "claude", model: "opus", mode: "background",
    reads: [], writes: ["@research"],
    task: "为这个项目补充调研：根据选题和已有调研库判断还缺什么资料，下载入库到 02_Research 对应目录（原文、图片、视频要点），更新 research.md。",
    desc: "挂一个或多个调研库，也可以在项目里新建" },
  { id: "topic", name: "选题", order: 2, skill: "bggg-creator-topic", provider: "claude", model: "opus", mode: "chat",
    reads: ["research"], writes: ["@topic"],
    task: "和我讨论这个项目的选题角度：标题、切入点、给谁看。结合账号的选题角度和历史数据，给出 3 个候选并打分。",
    desc: "标题、角度、给谁看，可以反复改" },
  { id: "brief", name: "客户要求", order: 3, skill: "", provider: "claude", model: "opus", mode: "background",
    reads: ["@brief-files"], writes: ["_brief/要求清单.md"],
    task: "解析 _brief/ 里的客户文件，生成 _brief/要求清单.md（必须提到的卖点、禁用词、品牌名写法、链接、交付格式、截止时间、其他硬要求）。",
    desc: "商单专用：客户文件和硬约束清单" },
  { id: "plan", name: "SOP / 大纲", order: 4, skill: "", provider: "claude", model: "opus", mode: "chat",
    reads: ["research", "topic", "brief", "practice", "context"], writes: ["Pipeline/00-plan.md"],
    task: "写或更新这个项目的 SOP / 大纲到 Pipeline/00-plan.md：先理顺逻辑，实操类给出逐步清单。如果实操或上下文有了新结果，按新结果修订并注明改了什么。",
    desc: "先把逻辑和步骤理顺，实操照着它跑" },
  { id: "draft", name: "想法与初稿", order: 4.5, skill: "bggg-creator-writer", provider: "claude", model: "opus", mode: "chat",
    reads: ["research", "topic", "brief", "plan", "context", "practice"], writes: ["Pipeline/01-draft.md"],
    task: "和作者一轮一轮把初稿聊出来：按作者的想法（_notes/draft.md，最新一条最优先）写或改 Pipeline/01-draft.md。每轮改完说清楚改了哪几处，再问 1 到 2 个还没定的点。这一阶段不跑审稿和打分，不要自作主张推翻作者定下的结构和观点。",
    desc: "先说想法、出初稿、按想法一轮轮改，满意了再定稿" },
  { id: "write", name: "评分改稿", order: 5, skill: "bggg-creator-critic", provider: "antigravity", model: "gemini-4-argon", mode: "chat",
    loop: ["bggg-creator-editor", "bggg-creator-scorer"],
    reads: ["draft", "research", "topic", "brief", "plan", "context", "practice"],
    writes: ["Pipeline/02-critique.md", "Pipeline/03-edited.md", "Pipeline/04-score.md", "Pipeline/05-final.md"],
    task: "初稿已经和作者讨论定了（Pipeline/01-draft.md）。从它开始走 critic → editor → scorer：审稿写 02-critique.md，按审稿改出 03-edited.md，打分写 04-score.md，达标后出 05-final.md。保留作者定下的结构、观点和例子；已有终稿时，基于最新一版和上游新输入修订。",
    desc: "定稿后的审稿、修改、打分，出终稿" },
  { id: "review_loop", name: "审稿一轮", order: 6, skill: "bggg-creator-critic", provider: "claude", model: "opus", mode: "background", hidden: true,
    reads: ["write"], writes: ["Pipeline/02-critique.md"],
    task: "对最新稿件跑一轮审稿（critic），有客户要求时逐条核对；然后按 editor、scorer 的流程修改并打分。",
    desc: "写和审用不同模型" },
  { id: "practice", name: "实操", order: 7, skill: "", provider: "none", model: "", mode: "human",
    reads: ["plan"], writes: ["assets/*", "Pipeline/assets/*", "_practice/*"],
    task: "按 Pipeline/00-plan.md 的实操清单跑 case，产出放进 assets/，过程记在 _practice/。",
    desc: "生图、生视频、做项目；人跑或 AI 跑" },
  { id: "context", name: "上下文", order: 8, skill: "", provider: "claude", model: "opus", mode: "background",
    reads: ["@context-dirs"], writes: ["_context/digest.md"],
    task: "读取 project.md 里的 context_dirs（需要时包括对应的 Claude Code 会话记录），写 _context/digest.md：过程、关键提示词、踩坑、最终做法和可引用的素材。",
    desc: "挂 Claude Code 等跑过的项目文件夹，随时加" },
  { id: "cover", name: "配图 / 封面", order: 9, skill: "bggg-creator-cover", provider: "codex", model: "gpt-6.1-sol", mode: "background",
    reads: ["write"], writes: ["Pipeline/05-illustration-plan.md", "Pipeline/prompts/cover.md", "assets/cover*"],
    task: "按账号的封面风格（_cover-style.md）为最新稿件做封面和配图方案，出图放进 assets/。",
    desc: "按账号的封面风格出图" },
  { id: "layout", name: "排版", order: 10, skill: "@account-layout", provider: "claude", model: "opus", mode: "background",
    reads: ["write"], writes: ["Pipeline/*.html", "*.html"],
    task: "用账号配置的排版 skill 和主题，把最终稿排成公众号 HTML，放进 Pipeline/。",
    desc: "用账号配置的排版 skill 和主题" },
  { id: "publish", name: "同步公众号", order: 11, skill: "bggg-creator-html2wechat", provider: "claude", model: "sonnet", mode: "background",
    reads: ["layout", "cover"], writes: ["Pipeline/06-wechat-upload.md"],
    task: "把排版好的公众号 HTML 同步到这个账号的公众号草稿箱：用 Pipeline/ 里最新的排版 HTML（不要用文件名带「预览」的那份）；assets/ 里有 cover 开头的图就当封面；--account 用账号配置的 wechat_alias，账号配了 wechat_author 就用 --author 传进去。上传后用 draft/get 拉回来核对一遍（裸 <p>、丢样式、残留 data:image）。结果写进 Pipeline/06-wechat-upload.md，frontmatter 写 status（uploaded / failed）、media_id、html、cover、date，正文记图片数、封面来源、报错和处理办法。视频、需要在后台手动补的东西写进回执的 needs_user。",
    desc: "上传到公众号后台草稿箱，记下 media_id" },
  { id: "derive", name: "一鱼多吃", order: 12, skill: "bggg-creator-x", provider: "antigravity", model: "gemini-4-argon", mode: "background",
    reads: ["write"], writes: ["Derivatives/*"],
    task: "基于最终稿做一鱼多吃：圈子完整版（提示词、SOP、skill）、小红书、X、视频口播稿，分别放进 Derivatives/ 下的子目录。",
    desc: "圈子包、小红书、X、视频口播" },
];

export const DEFAULT_SETTINGS_DOC = {
  statuses: ["构思", "在写", "待发", "已发"],
  presets: {
    观点短文: ["topic", "draft", "write", "layout", "publish"],
    实操教程: ["research", "topic", "plan", "draft", "write", "practice", "context", "cover", "layout", "publish"],
    商单: ["brief", "research", "draft", "write", "cover", "layout", "publish"],
    系列: ["research", "topic", "draft", "write", "derive"],
  },
  default_modules: ["research", "topic", "plan", "draft", "write"],
};

// 账号的一切信息都写在各号自己的 01_Accounts/{id}/_account.md 里（name、audience、positioning、aliases、checks、wechat_alias、wechat_author），
// 程序里不写死任何账号。
export const ACCOUNT_FIELDS = ["name", "audience", "positioning", "aliases", "checks", "wechat_alias", "wechat_author"];

export const LAYOUT_SKILLS = ["bggg-creator-md2html", "bggg-creator-layout", "bggg-creator-html2wechat", "gzh-design", "wechat-format", "md2wechat", "baoyu-markdown-to-html"];

// 卡片在原生 Canvas 里的颜色（Canvas 预设色 1-6）
export const CARD_COLOR = { hot: "1", idea: "2", suggestion: "3", history: "4", research: "5", adopted: "6" };
export const CARD_LABEL = { hot: "热点", idea: "我的想法", suggestion: "skill 建议", history: "历史发布", research: "调研", adopted: "已立项" };

export function loadConfig(base) {
  const dir = path.join(base, WB_DIR);
  const mods = new Map(DEFAULT_MODULES.map((m) => [m.id, { ...m }]));
  for (const d of listDir(path.join(dir, "modules"))) {
    if (!d.isFile() || !d.name.endsWith(".md")) continue;
    const { fm, body } = splitFrontmatter(readText(path.join(dir, "modules", d.name)));
    const id = fm.id || d.name.replace(/\.md$/, "");
    mods.set(id, { ...(mods.get(id) || {}), ...fm, id, file: `${WB_DIR}/modules/${d.name}`, body });
  }
  const { fm } = splitFrontmatter(readText(path.join(dir, "workbench.md")));
  const settings = { ...DEFAULT_SETTINGS_DOC, ...fm };
  const modules = [...mods.values()].sort((a, b) => (a.order || 99) - (b.order || 99));
  return { modules, settings, initialized: exists(path.join(dir, "workbench.md")) };
}

// 没在库里改过的模块（没有 modules/{id}.md），如果默认用的命令行这台电脑上没装，换成装了的那家。
// available：装了的 provider，按优先顺序；返回换了哪些（给提示用）。
export function adaptModules(modules, available) {
  const changed = [];
  if (!available?.length) return changed;
  for (const m of modules) {
    if (m.file || !m.provider || m.provider === "none" || available.includes(m.provider)) continue;
    const p = available[0];
    changed.push({ id: m.id, from: `${m.provider}/${m.model}`, to: `${p}/${PROVIDERS[p]?.models?.[0] || ""}` });
    m.provider = p; m.model = PROVIDERS[p]?.models?.[0] || "";
  }
  return changed;
}

export function writeDefaults(base) {
  const dir = path.join(base, WB_DIR);
  const created = [];
  const wb = path.join(dir, "workbench.md");
  if (!exists(wb)) {
    writeText(wb, joinFrontmatter(DEFAULT_SETTINGS_DOC,
      "\n# 写作工作台配置\n\n- `statuses`：项目看板的列，按顺序。\n- `presets`：立项时的常用模块组合，只是起手建议。\n- `default_modules`：立项时默认勾选的模块。\n\n模块定义在 `modules/` 下，一个模块一个文件。改 skill、模型、读写路径都在那里改；也可以新建文件加新模块。\n"));
    created.push(`${WB_DIR}/workbench.md`);
  }
  for (const m of DEFAULT_MODULES) {
    const p = path.join(dir, "modules", `${m.id}.md`);
    if (exists(p)) continue;
    const { desc, ...fm } = m;
    writeText(p, joinFrontmatter(fm, `\n# ${m.name}\n\n${desc}\n\n- skill：\`${m.skill}\`\n- 读：${(m.reads || []).join("、") || "无"}\n- 写：${(m.writes || []).join("、")}\n`));
    created.push(`${WB_DIR}/modules/${m.id}.md`);
  }
  return created;
}
