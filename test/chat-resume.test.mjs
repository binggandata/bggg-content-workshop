// 换模型续聊：Claude → Codex → Claude，Claude 接回自己原来的会话，只补 Codex 做的那几轮；存档来回不丢会话表
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { pathToFileURL, fileURLToPath } from "url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cw-chat-"));
const out = path.join(tmp, "chat.mjs");
await build({ entryPoints: [path.join(root, "server/core/chat.js")], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "silent",
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" } });
const { ChatManager } = await import(pathToFileURL(out).href);

const base = path.join(tmp, "vault");
fs.mkdirSync(base, { recursive: true });
const dir = "01_Accounts/TechNotes/Drafts/demo";
const p = { dir, abs: path.join(base, dir) };
const plugin = {
  settings: { cli: {} },
  mcp: { url: "http://127.0.0.1:1/mcp/t" },
  store: { base, abs: (r) => path.join(base, r) },
  harness: { systemPrompt: () => "系统提示词", brief: () => "【稿件现状】示例" },
  agyBridgeReady: () => true,
  models: { agyId: (m) => m },
};
const chat = new ChatManager(plugin);
const R = (provider, id) => ({ info: { provider, id }, effort: { value: "high" }, permission: { value: "yolo" } });
const cfg = (provider, id) => ({ ai: {}, proj: {}, r: R(provider, id) });
const u = (text) => ({ role: "user", text }), a = (text) => ({ role: "assistant", text });
const lastArg = (args) => args[args.length - 1];
const argAfter = (args, flag) => args[args.indexOf(flag) + 1];

test("Claude → Codex → Claude：各接各的会话，只补没看到的几轮", () => {
  const s = chat.fresh(dir);
  s.messages = [u("写初稿，3000 字以内"), a("写好了"), u("用 codex 出封面"), a("")];
  s.sessions = { claude: { id: "claude-1", upto: 2 } };
  // 第一次换到 Codex：没有它的会话，带上前面全部对话 + 系统提示词
  let [, args] = chat.buildCmd(s, p, "用 codex 出封面", cfg("codex", "gpt"));
  assert.ok(!args.includes("resume"));
  assert.match(lastArg(args), /^系统提示词[\s\S]*前面的对话[\s\S]*3000 字以内[\s\S]*现在：\n用 codex 出封面$/);

  // Codex 做完了；再换回 Claude：--resume 原来的会话，只补 Codex 那一轮
  s.messages = [u("写初稿，3000 字以内"), a("写好了"), u("用 codex 出封面"), a("封面在 assets/cover.png"), u("把封面插进终稿"), a("")];
  s.sessions.codex = { id: "codex-1", upto: 4 };
  [, args] = chat.buildCmd(s, p, "把封面插进终稿", cfg("claude", "opus"));
  assert.equal(argAfter(args, "--resume"), "claude-1");
  const msg = argAfter(args, "-p");
  assert.match(msg, /你上次回复之后/);
  assert.ok(msg.includes("封面在 assets/cover.png") && !msg.includes("3000 字以内"), "Claude 自己看过的不再重复");

  // 再到 Codex：resume 它自己的线程，补一行稿件现状
  s.messages[5] = a("插好了");
  s.messages.push(u("再出一版"), a(""));
  s.sessions.claude = { id: "claude-1", upto: 6 };
  [, args] = chat.buildCmd(s, p, "再出一版", cfg("codex", "gpt"));
  assert.ok(args.includes("resume") && args.includes("codex-1"));
  assert.match(lastArg(args), /^【稿件现状】示例[\s\S]*插好了[\s\S]*现在：\n再出一版$/);
});

test("作者手改提醒放在消息最前面", () => {
  const s = chat.fresh(dir);
  s.messages = [u("改一下"), a("")];
  s.sessions = { claude: { id: "c", upto: 0 } };
  s._lead = "【你上一轮之后，这些文件被改过（多半是作者手改的）：Pipeline/05-final.md（+2 −1 行）】";
  const [, args] = chat.buildCmd(s, p, "继续", cfg("claude", "opus"));
  assert.match(argAfter(args, "-p"), /^【你上一轮之后[\s\S]*\n\n继续$/);
});

test("存档：会话表写进去、读得回来；旧存档只有 session_id 也认", () => {
  const s = chat.fresh(dir);
  s.messages = [u("你好"), a("在")];
  s.sessions = { claude: { id: "c-9", upto: 2 }, codex: { id: "x-1", upto: 1 } };
  s.cliProvider = "claude"; s.cliSession = "c-9";
  chat.save(s);
  const back = chat.load(dir, s.file.split("/").pop());
  assert.deepEqual(back.sessions, s.sessions);
  const old = path.join(base, dir, "_chat", "20200101-000000.md");
  fs.writeFileSync(old, "---\ntitle: 旧\nprovider: codex\nsession_id: th-1\n---\n\n### 我 · 01-01\n\n嗨\n\n### AI · 01-01\n\n嗨\n");
  assert.deepEqual(chat.load(dir, "20200101-000000.md").sessions, { codex: { id: "th-1", upto: 2 } });
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
