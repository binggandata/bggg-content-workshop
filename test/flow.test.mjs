// 2.0 新增的纯函数：阶段、状态、提交前自查
import test from "node:test";
import assert from "node:assert/strict";
import { stageState, stagesOf, articleStatus, nextStep, legacyStatus, draftProgress, weekRange } from "../server/core/flow.js";
import { parseForbidden, runGates, gateSummary, countChars } from "../server/core/gates.js";

const ms = (o) => Object.fromEntries(Object.entries(o).map(([k, state]) => [k, { state }]));

test("stageState：进行中优先，其次该更新，全完成才算完成", () => {
  assert.equal(stageState(ms({ topic: "done", plan: "live" }), ["topic", "plan"]), "live");
  assert.equal(stageState(ms({ topic: "done", plan: "stale" }), ["topic", "plan"]), "stale");
  assert.equal(stageState(ms({ topic: "done", plan: "done" }), ["topic", "plan"]), "done");
  assert.equal(stageState(ms({ topic: "done", plan: "empty" }), ["topic", "plan"], ["plan"]), "live");
  assert.equal(stageState(ms({ topic: "empty" }), ["topic"]), "empty");
});

test("stagesOf：初稿定了才算完成", () => {
  const modules = [{ id: "draft", name: "想法与初稿" }, { id: "write", name: "评分改稿" }];
  const p = { moduleStates: ms({ draft: "done", write: "empty" }), modules: ["draft", "write"] };
  assert.equal(stagesOf(p, modules).find((s) => s.id === "draft").state, "live");
  assert.equal(stagesOf({ ...p, draftLocked: "2026-11-19 10:00" }, modules).find((s) => s.id === "draft").state, "done");
});

test("articleStatus：stage 优先，旧 status 能映射，两步自动推进", () => {
  assert.equal(articleStatus({ fm: { status: "构思" }, moduleStates: {} }), "待开始");
  assert.equal(articleStatus({ fm: { status: "构思" }, moduleStates: ms({ draft: "done" }) }), "在写");
  assert.equal(articleStatus({ fm: { stage: "待审", status: "在写" }, moduleStates: ms({ draft: "done" }) }), "待审");
  assert.equal(articleStatus({ fm: { status: "待发" }, moduleStates: {} }), "待发");
  assert.equal(articleStatus({ fm: { stage: "待发", publish_at: "2026-11-01" }, uploaded: true, moduleStates: {} }, { today: "2026-11-19" }), "已发");
  assert.equal(articleStatus({ fm: { stage: "待发", publish_at: "2026-11-30" }, uploaded: true, moduleStates: {} }, { today: "2026-11-19" }), "待发");
  assert.equal(articleStatus({ published: true, fm: {} }), "已发");
});

test("nextStep：按钮只给该动手的人", () => {
  assert.equal(nextStep("待审", { isReviewer: true }).action, "去审");
  assert.equal(nextStep("待审", { isWriter: true }).action, null);
  assert.match(nextStep("要改", { isWriter: true, comments: 3 }).text, /3 条意见/);
  assert.equal(legacyStatus("待审", ["构思", "在写", "待发", "已发"]), "在写");
  assert.equal(legacyStatus("已发", ["构思", "在写", "待发", "已发"]), "已发");
});

test("draftProgress 数节和待写", () => {
  assert.deepEqual(draftProgress("# 标题\n\n## 一\n\n写了\n\n## 二\n\n（待写）\n\n## 三\n"), { total: 3, written: 1 });
});

test("weekRange 周一到周日", () => {
  assert.deepEqual(weekRange(new Date(2026, 10, 19)), { from: "2026-11-16", to: "2026-11-22" });
});

const FORBIDDEN = `# 全局禁止词表
## 开头禁句
- 在当今快速发展的时代
- 随着 XX 技术的不断进步
- 前言/引言/导读
## 结尾禁句
- 综上所述
- 以上 N 点（重复正文要点的总结式结尾）
## AI 味重灾区词汇
- 赋能
- 对齐（alignment 除外）
## 过度营销
- 革命性的
## 修辞禁止
- 比喻/隐喻：不写「像XX一样」
## 标点禁止
- 中文双引号 ""：统一使用直角引号「」`;

test("parseForbidden 分开头、结尾、全文，跳过带 XX 的模板和规则说明", () => {
  const f = parseForbidden(FORBIDDEN);
  assert.ok(f.opening.includes("在当今快速发展的时代") && f.opening.includes("引言"));
  assert.ok(!f.opening.some((w) => w.includes("XX")));
  assert.deepEqual(f.ending, ["综上所述"]);
  assert.ok(f.anywhere.includes("赋能") && f.anywhere.includes("对齐") && f.anywhere.includes("革命性的"));
  assert.ok(!f.anywhere.some((w) => w.includes("比喻")));
});

test("runGates：缺流水线、禁止词、引号、emoji、分割线都拦住", () => {
  const g = runGates({ final: "# 标题\n\n这是“革命性的”工具😀\n\n---\n\n用AI做。\n\n综上所述，很好。", critique: false, score: true, forbidden: parseForbidden(FORBIDDEN), length: "短文", account: "TechNotes" });
  const lv = Object.fromEntries(g.map((x) => [x.id, x.level]));
  assert.equal(lv.pipeline, "block");
  assert.equal(lv.words, "block");
  assert.equal(lv.quotes, "block");
  assert.equal(lv.emoji, "block");
  assert.equal(lv.hr, "block");
  assert.equal(lv.spacing, "warn");
  assert.equal(lv.length, "ok");
  assert.equal(gateSummary(g).ok, false);
});

test("runGates：干净的稿子能过；代码块和链接里的不算", () => {
  const g = runGates({ final: "---\ntitle: x\n---\n# 标题\n\n用 Claude Code 写了一个脚本。\n\n```\n---\n“代码里”\n```\n\n[链接](https://a.com/赋能)", critique: true, score: true, scoreValue: 88, forbidden: parseForbidden(FORBIDDEN), account: "TechNotes" });
  assert.equal(gateSummary(g).ok, true, JSON.stringify(g.filter((x) => x.level === "block")));
});

test("runGates：没有终稿直接拦；HTML 残留 data:image 拦住", () => {
  assert.equal(runGates({ final: "" })[0].level, "block");
  const g = runGates({ final: "# t\n\n正文", critique: true, score: true, html: '<section style="text-align:left"><img src="data:image/png;base64,xx"></section>' });
  assert.equal(g.find((x) => x.id === "html").level, "block");
});

test("countChars 不算标点符号外的 markdown 记号", () => {
  assert.equal(countChars("# 标题\n\n- 一二三"), 5);
});

test("一鱼多吃是单独一个阶段，不再算进出品", () => {
  const modules = [{ id: "derive", name: "一鱼多吃" }, { id: "layout", name: "排版" }];
  const st = stagesOf({ moduleStates: { derive: { state: "done" }, layout: { state: "empty" } }, modules: ["derive", "layout"] }, modules);
  assert.deepEqual(st.map((s) => s.id), ["topic", "prep", "draft", "review", "ship", "derive"]);
  assert.equal(st.find((s) => s.id === "derive").state, "done");
  assert.ok(!st.find((s) => s.id === "ship").modules.some((m) => m.id === "derive"));
});

test("账号规矩来自 _account.md 的 checks：forbid 提到就提醒，require 没提到就提醒", () => {
  const checks = [{ label: "只写 TikTok", forbid: ["Shopify"], require: [] }, { label: "要带上自家产品", forbid: [], require: ["acme"] }];
  const g = runGates({ final: "# 标题\n\n今天聊聊 Shopify 开店。", critique: true, score: true, scoreValue: 90, forbidden: parseForbidden(""), accountChecks: checks });
  const scope = g.filter((x) => x.id === "scope");
  assert.equal(scope.length, 2);
  assert.equal(scope[0].level, "warn"); assert.match(scope[0].detail, /Shopify/);
  assert.equal(scope[1].level, "warn"); assert.match(scope[1].detail, /acme/);
  const ok = runGates({ final: "# 标题\n\n用 ACME 做了一条视频。", critique: true, score: true, scoreValue: 90, forbidden: parseForbidden(""), accountChecks: checks }).filter((x) => x.id === "scope");
  assert.deepEqual(ok.map((x) => x.level), ["ok", "ok"]);
});
