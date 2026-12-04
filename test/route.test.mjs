import test from "node:test";
import assert from "node:assert/strict";
import { routeIntent, guessAccount, guessTitle, researchPaths, matchProject, parseTitle, titlePrompt } from "../server/core/route.js";

const accounts = [
  { id: "TechNotes", name: "技术笔记", aliases: ["大号"] },
  { id: "GrowthLab", name: "增长实验室", aliases: ["增长号"] },
  { id: "VideoLab", name: "视频实验室", aliases: ["视频号"] },
];

const projects = [
  { dir: "01_Accounts/TechNotes/Drafts/gemini-omni", title: "Gemini Omni 1.2 Flash 测评" },
  { dir: "01_Accounts/TechNotes/Drafts/deepseek-harness", title: "DeepSeek Harness 上手指南：为什么全网吹爆的开源框架，刚装上却不如 WorkBuddy 好用？" },
];

test("新稿件：认出《标题》、资料目录和篇幅", () => {
  const r = routeIntent("基于调研资料 02_Research/Gemini4与antigravity/\n写一篇关于 Gemini 4 与 Antigravity 的文章，选题是这样《美国大豆包翻身！Gemini 4追平Claude》\n我想法是，先讲……", { projects });
  assert.equal(r.kind, "new");
  assert.equal(r.title, "美国大豆包翻身！Gemini 4追平Claude");
  assert.deepEqual(r.research, ["02_Research/Gemini4与antigravity"]);
});

test("新稿件：没有书名号就不猜标题（交给模型），认出账号", () => {
  const r = routeIntent("帮我写一篇关于 Seedance 2.5 长镜头的短文，发增长号", { projects, accounts });
  assert.equal(r.kind, "new");
  assert.equal(r.title, "");
  assert.equal(r.account, "GrowthLab");
  assert.equal(r.length, "短文");
});

test("旧稿件：说到已有标题就去那篇", () => {
  const r = routeIntent("Gemini Omni 1.2 Flash 测评那篇，第三节再补个案例", { projects });
  assert.equal(r.kind, "existing");
  assert.equal(r.project.dir, "01_Accounts/TechNotes/Drafts/gemini-omni");
  assert.equal(matchProject("DeepSeek Harness 上手指南：为什么全网吹爆的那篇改下标题", projects)?.dir, "01_Accounts/TechNotes/Drafts/deepseek-harness");
});

test("排期、选题、资料、闲聊", () => {
  assert.equal(routeIntent("这周三短两长还差几篇", { projects }).kind, "schedule");
  assert.equal(routeIntent("给三个号各出 3 个选题", { projects }).kind, "topics");
  assert.equal(routeIntent("把这几个链接收进资料库 https://a.com/x", { projects }).kind, "library");
  assert.equal(routeIntent("Gemini 4 和 Claude 哪个写中文更好？", { projects }).kind, "chat");
});

test("guessTitle / researchPaths", () => {
  assert.equal(guessTitle("选题是「AI 代充的黑幕」"), "AI 代充的黑幕");
  assert.deepEqual(researchPaths("看 02_Research/a，和 02_Research/b/。"), ["02_Research/a", "02_Research/b"]);
});

test("同事的稿子要润色：是写作任务，不是资料（就算带了链接）", () => {
  const r = routeIntent("这是同事写的稿子 https://example.feishu.cn/wiki/AbCdEf123456\n你可以用飞书cli下载到本地，然后重新按 增长实验室 的风格，润色一下文章", { projects, accounts });
  assert.equal(r.kind, "new");
  assert.equal(r.mode, "rewrite");
  assert.equal(r.confidence, "high");
  assert.equal(r.account, "GrowthLab");
  assert.deepEqual(r.sources, ["https://example.feishu.cn/wiki/AbCdEf123456"]);
});

test("选了账号的标签也算写稿信号；只丢链接说收进资料库才去资料", () => {
  assert.equal(routeIntent("帮我看看这篇 https://a.com/x", { projects, account: "VideoLab" }).kind, "new");
  const lib = routeIntent("把这几个链接收进资料库 https://a.com/x https://b.com/y", { projects });
  assert.equal(lib.kind, "library"); assert.equal(lib.confidence, "high");
});

test("拿不准的交给模型：既要入库又要写、或者只有一个链接", () => {
  const both = routeIntent("这几个链接先收进资料库，后面写一篇 https://a.com/x", { projects });
  assert.equal(both.confidence, "low");
  assert.equal(routeIntent("https://a.com/x", { projects }).confidence, "low");
});

test("没明说标题时不拿开头几个字当标题，交给模型起", () => {
  const t = "这是甲方给我的需求brief https://bytedance.larkoffice.com/wiki/abc\n附件是我做的case的截图\n这是我写的初稿，你理解一下我在做什么";
  assert.equal(guessTitle(t), "");
  assert.match(titlePrompt(t, { attach: ["case.png"] }), /附件：case\.png/);
  assert.deepEqual(parseTitle('{"title":"","reason":"内容都在链接里"}'), { title: "", reason: "内容都在链接里" });
  assert.equal(parseTitle('好的 {"title":"「用 Seedance 做品牌片」","reason":"x"}').title, "用 Seedance 做品牌片");
  assert.equal(parseTitle("不是 JSON"), null);
  assert.equal(parseTitle('{"title":"咖啡品牌30秒广告片"}').title, "咖啡品牌 30 秒广告片");
  assert.equal(guessTitle("帮我写一篇稿子，讲咖啡广告片"), "");
});

test("账号从 _account.md 的名字和别名认出来，长名字优先", () => {
  assert.equal(guessAccount("发到增长实验室", accounts), "GrowthLab");
  assert.equal(guessAccount("这篇给视频号", accounts), "VideoLab");
  assert.equal(guessAccount("发 technotes", accounts), "TechNotes");
  assert.equal(guessAccount("随便写写", accounts), "");
  assert.equal(guessAccount("发增长号", []), "");
});
