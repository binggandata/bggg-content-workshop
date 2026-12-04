import test from "node:test";
import assert from "node:assert/strict";
import { parseSessions, formatSessions, carryOver, authorEdits, editsNote, stoppedNote, explainFailure, chatModulePrompt, isPlaceholder } from "../server/core/turn.js";

const u = (text) => ({ role: "user", text });
const a = (text) => ({ role: "assistant", text });

test("每家模型的会话：存档一行来回不丢", () => {
  const m = parseSessions("claude:abc-123@12 codex:01a2-b3@20 antigravity:conv_9");
  assert.deepEqual(m, { claude: { id: "abc-123", upto: 12 }, codex: { id: "01a2-b3", upto: 20 }, antigravity: { id: "conv_9", upto: 0 } });
  assert.deepEqual(parseSessions(formatSessions(m)), m);
  assert.equal(formatSessions({ claude: { id: "" } }), "");
  assert.deepEqual(parseSessions(undefined), {});
});

test("续聊衔接：接回自己的会话时只补它没看到的几轮", () => {
  const msgs = [u("写初稿"), a("写好了"), u("用 codex 出封面"), a("封面出好了，在 assets/cover.png"), u("控制在 3000 字以内")];
  const c = carryOver(msgs, { from: 2, resumed: true });
  assert.match(c, /你上次回复之后/);
  assert.ok(!c.includes("写初稿"), "它自己看过的不再带");
  assert.ok(c.includes("【我】用 codex 出封面") && c.includes("【AI】封面出好了") && c.includes("3000 字以内"));
  assert.equal(carryOver(msgs, { from: msgs.length, resumed: true }), "", "没有漏掉的就不加");
});

test("续聊衔接：占位回复不算，预算不够时丢最早的并指向完整记录", () => {
  const long = "很长的要求".repeat(200);
  const msgs = [u("第一条要求"), a("（已停止）"), u(long), a("出错了（退出码 1）"), u(long), a("好的".repeat(800)), u("最后一条")];
  const c = carryOver(msgs, { budget: 2000, file: "x/_chat/1.md" });
  assert.ok(!c.includes("已停止") && !c.includes("退出码"));
  assert.ok(c.includes("最后一条"));
  assert.ok(!c.includes("第一条要求"));
  assert.match(c, /更早的 \d+ 条没带上，完整记录在 `x\/_chat\/1\.md`/);
  assert.ok(c.length < 4000);
});

test("续聊衔接：作者的话留得比 AI 的旧回复长", () => {
  const ask = "开头要有冲突，".repeat(60);
  const msgs = [u(ask), a("第一版思路\n后面很多细节".repeat(50)), u("再改"), a("第二版"), u("第三次"), a("第三版")];
  const c = carryOver(msgs, {});
  assert.ok(c.includes(ask.slice(0, 300)));
  assert.ok(c.includes("【AI】第一版思路") && !c.includes("后面很多细节后面"), "更早的 AI 回复只留第一行");
});

test("作者在两轮之间改过的文件", () => {
  const seen = new Map([["d/Pipeline/05-final.md", "一\n二\n三"], ["d/_runs/log.md", "x"], ["d/old.md", "旧"]]);
  const now = new Map([["d/Pipeline/05-final.md", "一\n二改了\n三\n四"], ["d/_runs/log.md", "x\ny"], ["d/notes.md", "新"]]);
  const e = authorEdits(seen, now);
  assert.deepEqual(e.find((x) => x.rel === "d/Pipeline/05-final.md"), { rel: "d/Pipeline/05-final.md", added: 2, removed: 1 });
  assert.ok(e.find((x) => x.rel === "d/notes.md").created);
  assert.ok(e.find((x) => x.rel === "d/old.md").deleted);
  const note = editsNote(e, "d");
  assert.match(note, /Pipeline\/05-final\.md（\+2 −1 行）/);
  assert.ok(!note.includes("_runs"), "工作台自己的记录不提醒");
  assert.equal(authorEdits(null, now).length, 0, "服务刚启动、没有上一轮的记录：不猜");
  assert.equal(editsNote([{ rel: "d/_runs/log.md", added: 1, removed: 0 }], "d"), "");
});

test("上一轮被停了才提醒", () => {
  assert.match(stoppedNote([u("写"), a("（已停止）")]), /中途停掉/);
  assert.equal(stoppedNote([u("写"), a("写好了")]), "");
  assert.equal(stoppedNote([]), "");
  assert.ok(isPlaceholder("（没有文字回复）") && isPlaceholder("启动失败：x") && !isPlaceholder("好的"));
});

test("命令行失败给作者看得懂的说法", () => {
  assert.match(explainFailure("claude", "Failed to authenticate: OAuth session expired and could not be refreshed"), /登录过期.*`claude`.*放回输入框/);
  assert.match(explainFailure("codex", '"code": "token_expired", "status": 401'), /Codex.*登录过期/);
  assert.match(explainFailure("antigravity", "spawn agy ENOENT"), /找不到 Antigravity/);
  assert.match(explainFailure("claude", "API Error: 529 overloaded"), /限流/);
  assert.match(explainFailure("claude", "prompt is too long: 220000 tokens"), /新对话/);
  assert.equal(explainFailure("claude", "改好了 1401 行"), "");
});

test("模块提示词放进有工具的对话：去掉手写回执和日志那段", () => {
  const p = "使用 skill x。\n\n## 任务\n写初稿\n\n## 做完后交回工作台（必须照做，工作台靠这些判断任务有没有完成）\n\n1. 产出…\n2. 回执…\n3. 在 _runs/log.md 追加一行";
  const t = chatModulePrompt(p, { mcp: true });
  assert.ok(t.includes("写初稿") && t.includes("submit_receipt"));
  assert.ok(!t.includes("追加一行") && !t.includes("必须照做"));
  assert.equal(chatModulePrompt(p, { mcp: false }), p, "没有工具时照旧手写回执");
  assert.equal(chatModulePrompt("普通的一句话", { mcp: true }), "普通的一句话");
});
