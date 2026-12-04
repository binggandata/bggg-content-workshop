// 从 1.0 插件搬过来的纯函数测试（规则、链接、$ 能力）
// 纯函数测试：node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import { proposeFromData, parseRuleInbox, formatRuleEntry, parseRules, diffStat, formOf, median } from "../server/core/rules.js";

test("proposeFromData：样本够才提，带依据", () => {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push({ title: `${i + 3} 个方法让你快`, reads: 3000 + i * 10, time: "2026/10/29 20:06", form: "短文" });
  for (let i = 0; i < 8; i++) rows.push({ title: "一个很长很长的关于人工智能和跨境电商的标题没有任何数字", reads: 1000 + i * 10, time: "2026/10/28 10:00", form: "长文" });
  const ps = proposeFromData(rows);
  const keys = ps.map((p) => p.key);
  assert.ok(keys.includes("data:number:yes"));
  assert.ok(keys.includes("data:short-form:yes"));
  assert.ok(ps.every((p) => p.evidence.includes("中位阅读")));
  assert.deepEqual(proposeFromData(rows.slice(0, 5)), []);
});

test("规则收件箱格式能读回来", () => {
  const e = formatRuleEntry({ source: "改稿", rule: "开头不超过 3 句", evidence: "改了 4 次开头", confidence: "高", project: "p/x" }, "2026-11-11 14:00");
  const [p] = parseRuleInbox("# 收件箱\n\n" + e);
  assert.equal(p.rule, "开头不超过 3 句"); assert.equal(p.source, "改稿"); assert.equal(p.confidence, "高"); assert.equal(p.project, "p/x");
  assert.deepEqual(parseRules("# 规则\n\n- 一\n- 二\n说明"), ["一", "二"]);
});

test("diffStat 和 formOf", () => {
  assert.deepEqual(diffStat("a\nb\nc", "a\nB\nc\nd"), { added: 2, removed: 1 });
  assert.equal(formOf("字".repeat(3000)).form, "长文");
  assert.equal(median([3, 1, 2]), 2);
});

import { parseLinks, linkLine, existingUrls } from "../server/core/links.js";

test("parseLinks 认出不带 https 的链接，上一行当标题", () => {
  const t = "这批 11 条全部围绕 REA\n一、REA 本体：热度\n软件完蛋了吗？REA 三天狂揽 12 万星（15:04）\nmp.weixin.qq.com/s?__biz=MjM5&mid=26&idx=1&sn=b9c9\n二、上手教程\n教你用 REA 复刻一切软件（15:04）\nmp.weixin.qq.com/s?__biz=MjM5OD&mid=2649&idx=1&sn=2ee9\n";
  const r = parseLinks(t);
  assert.equal(r.length, 2);
  assert.equal(r[0].url, "https://mp.weixin.qq.com/s?__biz=MjM5&mid=26&idx=1&sn=b9c9");
  assert.equal(r[0].title, "软件完蛋了吗？REA 三天狂揽 12 万星（15:04）");
  assert.equal(r[1].title, "教你用 REA 复刻一切软件（15:04）");
});

test("parseLinks 同行标题、去重、不把文件名当链接", () => {
  const r = parseLinks("看这个：https://x.com/a/status/1。\nhttps://x.com/a/status/1\n见 Pipeline/01-draft.md 和 v4.1 版本\n- 视频 www.youtube.com/watch?v=abc");
  assert.deepEqual(r.map((x) => x.url), ["https://x.com/a/status/1", "https://www.youtube.com/watch?v=abc"]);
  assert.equal(r[0].title, "看这个");
  assert.equal(linkLine({ url: "https://a.com/x", title: "标题" }), "- [ ] [标题](https://a.com/x)");
  assert.ok(existingUrls("- [x] [t](https://a.com/x)\n").has("https://a.com/x"));
});

import { insertLinks, pendingCount } from "../server/core/links.js";

test("insertLinks 插进待入库，没有就新开一节", () => {
  const a = insertLinks("# X\n\n## 已有资料\n\n- [x] a.md\n\n## 待入库\n", ["- [ ] https://a.com/1"]);
  assert.equal(a, "# X\n\n## 已有资料\n\n- [x] a.md\n\n## 待入库\n\n- [ ] https://a.com/1\n");
  const b = insertLinks("# X\n\n## 来源\n\n- [ ] https://a.com/1\n\n## 备注\n\n随便\n", ["- [ ] https://a.com/2"]);
  assert.equal(b, "# X\n\n## 来源\n\n- [ ] https://a.com/1\n- [ ] https://a.com/2\n\n## 备注\n\n随便\n");
  assert.ok(insertLinks("# X\n", ["- [ ] https://a.com/3"]).endsWith("## 待入库\n\n- [ ] https://a.com/3\n"));
  assert.equal(pendingCount(b), 2);
});

import { skillMeta, dollarToken, rankCaps, mentionedCaps, applyCaps } from "../server/core/caps.js";

test("skillMeta 读多行 description", () => {
  assert.deepEqual(skillMeta("---\nname: imagegen\ndescription: >\n  Generate images\n  with gpt-image\n---\n# x"), { name: "imagegen", description: "Generate images with gpt-image" });
  assert.equal(skillMeta('---\ndescription: "单行说明"\n---').description, "单行说明");
});

test("dollarToken 只认开头或空白后的 $", () => {
  assert.deepEqual(dollarToken("帮我 $ima", 7), { start: 3, query: "ima" });
  assert.deepEqual(dollarToken("$", 1), { start: 0, query: "" });
  assert.equal(dollarToken("价格 a$b", 6), null);
  assert.equal(dollarToken("$imagegen 画", 11), null);
  assert.deepEqual(dollarToken("用￥配", 3), { start: 1, query: "配" });
});

test("rankCaps 名字优先，中文搜说明", () => {
  const items = [{ name: "baoyu-article-illustrator", desc: "为文章配图" }, { name: "imagegen", desc: "Generate images" }, { name: "image-cleanup", desc: "" }];
  assert.deepEqual(rankCaps(items, "ima").map((x) => x.name), ["imagegen", "image-cleanup"]);
  assert.deepEqual(rankCaps(items, "配图").map((x) => x.name), ["baoyu-article-illustrator"]);
  assert.deepEqual(rankCaps(items, "ill").map((x) => x.name), ["baoyu-article-illustrator"]);
});

test("applyCaps 按模型翻译 $名字", () => {
  const items = [{ name: "imagegen", kind: "skill", path: "/s/imagegen/SKILL.md" }, { name: "Explore", kind: "agent" }];
  const c = applyCaps("codex", "$imagegen 画一张封面", items);
  assert.ok(c.text.startsWith("$imagegen 画一张封面") && c.text.includes("/s/imagegen/SKILL.md"));
  const a = applyCaps("claude", "$imagegen 画一张，$Explore 查资料", items);
  assert.ok(a.text.startsWith("/imagegen 画一张") && a.text.includes("Skill 工具") && a.text.includes("子 agent「Explore」"));
  assert.equal(applyCaps("claude", "价格 $5 左右", items).hits.length, 0);
  assert.equal(mentionedCaps("$imagegen，然后", items).length, 1);
  assert.equal(mentionedCaps("先用$imagegen画", items).length, 0);
  assert.equal(mentionedCaps("先用$imagegen 画", items).length, 1);
});

test("中文输入法打出的 ¥ ￥ 也算点名，价格不动", () => {
  const items = [{ name: "imagegen", kind: "skill", path: "/s/imagegen/SKILL.md" }];
  const c = applyCaps("codex", "¥imagegen 画一张封面", items);
  assert.ok(c.text.startsWith("$imagegen 画一张封面") && c.hits.length === 1);
  assert.ok(applyCaps("claude", "先用￥imagegen 画，预算 ¥5 左右", items).text.startsWith("先用$imagegen 画，预算 ¥5 左右"));
  assert.ok(applyCaps("antigravity", "￥imagegen 画", items).text.startsWith("/imagegen 画"));
  assert.equal(applyCaps("claude", "大概 ¥200", items).hits.length, 0);
});
