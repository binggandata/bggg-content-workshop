import test from "node:test";
import assert from "node:assert/strict";
import { markdownText, htmlText, countText, countDoc, calibrate } from "../server/core/wordcount.js";

test("markdownText 去掉格式符号和图片，保留链接文字", () => {
  const md = "---\ntitle: x\n---\n# 标题\n\n用 **Claude** 写了 [一篇](https://a.com) 文章。\n\n![](a.png)\n\n- 第一条\n> 引用\n\n| A | B |\n|---|---|\n| 1 | 2 |\n";
  assert.equal(markdownText(md), "标题\n用 Claude 写了 一篇 文章。\n第一条\n引用\nA B\n1 2");
  assert.equal(markdownText("正文\n\n![Gemini 定价表（图源：APPSO）](a.png)\n\n下一段"), "正文\nGemini 定价表（图源：APPSO）\n下一段");
});

test("htmlText 去标签、解实体、块级换行", () => {
  assert.equal(htmlText('<section style="x"><p>你好&nbsp;<b>AI</b></p><p>二&amp;三</p></section>'), "你好 AI\n二&三");
});

test("countText 各口径", () => {
  const c = countText("Gemini 4 很强，2026 年！\nOK");
  assert.equal(c.cjk, 3); assert.equal(c.latin, 8); assert.equal(c.digit, 5); assert.equal(c.punct, 2);
  assert.equal(c.space, 3); assert.equal(c.newline, 1);
  assert.equal(c.rules.wechat, 18);
  assert.equal(c.rules.wechat_space, 21);
  assert.equal(c.rules.word, 3 + 2 + 2 + 2);
  assert.equal(c.rules.no_punct, 16);
});

test("countDoc 默认公众号口径，calibrate 挑出对得上的口径", () => {
  const d = countDoc("# 标题\n\n用 AI 写稿，很快。", {});
  assert.equal(d.total, 2 + 1 + 2 + 2 + 1 + 2 + 1);
  const cal = calibrate(d, d.rules.wechat_space);
  assert.equal(cal.exact, true);
  assert.ok(["wechat_space", "wechat_all"].includes(cal.rule));
});

test("代码块和行内代码里的字原样算，不被当成列表或强调去掉", () => {
  const md = "说明：\n\n```json\n- \"allow\": [\"a/*\", \"b|c\"]\n```\n\n设 `PYTHONUTF8=1` 和 `a*b*c`。";
  const t = markdownText(md);
  assert.ok(t.includes('- "allow": ["a/*", "b|c"]'), t);
  assert.ok(t.includes("PYTHONUTF8=1") && t.includes("a*b*c"), t);
});
