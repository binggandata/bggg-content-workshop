#!/usr/bin/env node
// 从 awesome-content-skills.json 渲染 README.md。纯 Node，无依赖。
// 用法：node catalog/render-readme.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const c = JSON.parse(fs.readFileSync(path.join(dir, "awesome-content-skills.json"), "utf8"));

const RISK = {
  "persona-real-person": "真人蒸馏",
  "auto-publish": "自动发布",
  "detector-score": "刷检测分",
  "unverified-stars": "星数存疑",
  "promo": "带推广",
  "copyright-source": "版权素材",
};
const RISK_DESC = {
  "persona-real-person": "蒸馏在世真人的言论、作品或风格，涉及姓名权、肖像权和著作权",
  "auto-publish": "靠浏览器自动化或 Cookie 自动发布，平台可能判定为托管运营，有封号风险",
  "detector-score": "以降低某个 AI 检测器的分数为目标，检测器一升级就失效",
  "unverified-stars": "星数和仓库体量、活跃度对不上，未核实",
  "promo": "README 带引流、赞助或付费推广",
  "copyright-source": "基于版权书籍、付费课程或他人全文",
};
const KIND_SHORT = { permissive: "", copyleft: "Copyleft", noncommercial: "非商业", custom: "自定义", none: "" };

const fmtStars = (n) => Number(n || 0).toLocaleString("en-US");
const link = (repo) => `[${repo}](https://github.com/${repo})`;
const lic = (it) => {
  if (it.licenseKind === "none") return "未声明";
  const k = KIND_SHORT[it.licenseKind];
  return k ? `${it.license}（${k}）` : it.license;
};
const risks = (it) => (it.risks || []).map((r) => RISK[r] || r).join("、");
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const anchor = (k) => `cat-${k.toLowerCase()}`;

const items = [...c.items].sort((a, b) => b.stars - a.stars || a.repo.localeCompare(b.repo));
const cats = Object.entries(c.categories);
const byPrimary = Object.fromEntries(cats.map(([k]) => [k, items.filter((i) => i.primary === k)]));
const alsoIn = Object.fromEntries(cats.map(([k]) => [k, items.filter((i) => i.primary !== k && i.categories.includes(k))]));
const picks = items.filter((i) => (i.picks || []).length);

const out = [];
const p = (...lines) => out.push(...lines);

p(
  "# awesome 内容创作 skill",
  "",
  `给内容创作者用的 Agent Skill 精选目录：选题、素材、写作、改稿、去 AI 味、标题、审核、排版、配图、发布、复盘，一共 ${items.length} 个仓库。`,
  "",
  "## 先看这里",
  "",
  "- **只放链接和元数据。** 这里不复制任何第三方 skill 的代码或文字，一句话介绍和要点都是我们根据各仓库公开的 README、SKILL.md 自己写的，以原仓库为准。",
  "- **按需安装。** 在写作工作台里打开「设置 → 技能库」，可以从这份目录挑着装，装好后也在那里检查更新和卸载。工作台会用每条的 `namePatterns` 认出你本机已经装了哪个仓库的 skill。",
  `- **数据时间。** 星数、最近提交和许可证是 ${c.updated} 从 GitHub 取的，之后会变。`,
  "- **用前自己看清协议。** 下面的许可证分类只是方便筛选，不是法律意见。商用、二次分发、改了再发布之前，请打开每个仓库的 LICENSE 原文确认。",
  "",
  "### 许可证分类",
  "",
  "| 分类 | 含义 |",
  "|---|---|",
  ...Object.entries(c.licenseKinds).map(([k, v]) => `| \`${k}\` | ${cell(v)} |`),
  "",
  "表里「协议」一栏写许可证名，非宽松协议在括号里注明类别；「未声明」表示仓库里没有 LICENSE 文件，默认保留全部版权，要复用得先联系作者。",
  "",
  "### 风险标记",
  "",
  "| 标记 | 含义 |",
  "|---|---|",
  ...Object.keys(RISK).map((k) => `| ${RISK[k]}（\`${k}\`） | ${RISK_DESC[k]} |`),
  "",
  "有标记不等于不能用，只是提醒你用之前想清楚。明确以规避论文或 AIGC 检测为目的的仓库没有收录；拿检测器分数当效果指标的，标了「刷检测分」。",
  "",
);

p("## 推荐", "", `从调研里挑出的 ${picks.length} 个，按星数排序。`, "", "| 仓库 | ★ | 推荐用途 | 一句话 | 协议 | 风险 |", "|---|---|---|---|---|---|");
for (const it of picks) p(`| ${link(it.repo)} | ${fmtStars(it.stars)} | ${cell(it.picks.join("、"))} | ${cell(it.summary)} | ${cell(lic(it))} | ${cell(risks(it))} |`);
p("");

p("## 分类目录", "");
p(cats.map(([k, v]) => `[${v}](#${anchor(k)})（${byPrimary[k].length}）`).join(" · "), "");

for (const [k, name] of cats) {
  p(`<a id="${anchor(k)}"></a>`, "", `## ${name}`, "");
  const list = byPrimary[k];
  if (list.length) {
    p("| 仓库 | ★ | 一句话 | 协议 | 风险 |", "|---|---|---|---|---|");
    for (const it of list) p(`| ${link(it.repo)} | ${fmtStars(it.stars)} | ${cell(it.summary)} | ${cell(lic(it))} | ${cell(risks(it))} |`);
    p("");
  } else {
    p("这一类暂时没有以它为主的仓库。", "");
  }
  if (alsoIn[k].length) p(`另见：${alsoIn[k].map((it) => link(it.repo)).join("、")}`, "");
}

p(
  "## 维护",
  "",
  "- 数据源是同目录的 `awesome-content-skills.json`，改完运行 `node catalog/render-readme.mjs` 重新生成本文件，不要手改 README。",
  "- 每条按主类放进一个分类，兼有的分类列在该节的「另见」里。",
  "- 想推荐新仓库或报告失效链接，欢迎提 issue 或 PR。",
  "",
);

fs.writeFileSync(path.join(dir, "README.md"), out.join("\n"));
console.log(`README.md 已生成：${items.length} 个仓库，推荐 ${picks.length} 个`);
