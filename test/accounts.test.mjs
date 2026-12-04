import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { createAccount, updateAccount, checksFromForm, splitWords, validAccountId } from "../server/core/accounts.js";
import { initVault, linkSkills, replaceAccountMap, isVault } from "../server/core/vault.js";
import { adaptModules } from "../server/core/config.js";
import { splitFrontmatter } from "../server/core/util.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "cw-acc-"));

test("建账号：文件夹、子目录、_account.md 的字段和检查项", () => {
  const base = tmp();
  const r = createAccount(base, { id: "TechNotes", name: "技术笔记", audience: "开发者", positioning: "工具教程", aliases: "大号、技术号", forbid: "Shopify, 独立站", require: "" });
  assert.equal(r.dir, "01_Accounts/TechNotes");
  for (const d of ["Drafts", "Published", "_reference-articles"]) assert.ok(fs.statSync(path.join(base, r.dir, d)).isDirectory());
  const { fm } = splitFrontmatter(fs.readFileSync(path.join(base, r.dir, "_account.md"), "utf8"));
  assert.deepEqual(fm.aliases, ["大号", "技术号"]);
  assert.deepEqual(fm.checks, [{ label: "不提 Shopify / 独立站", forbid: ["Shopify", "独立站"] }]);
  assert.match(fs.readFileSync(path.join(base, r.dir, "CLAUDE.md"), "utf8"), /# 技术笔记/);
  assert.throws(() => createAccount(base, { id: "TechNotes", name: "x" }), /已经有了/);
  assert.throws(() => createAccount(base, { id: "技术", name: "x" }), /英文字母/);
  updateAccount(base, "TechNotes", { positioning: "改了", aliases: "" });
  const after = splitFrontmatter(fs.readFileSync(path.join(base, r.dir, "_account.md"), "utf8")).fm;
  assert.equal(after.positioning, "改了"); assert.equal(after.aliases, undefined); assert.equal(after.checks.length, 1);
});

test("表单小工具", () => {
  assert.deepEqual(splitWords("a、b，c, d\ne"), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(checksFromForm({ require: "acme" }), [{ label: "要提到 acme", require: ["acme"] }]);
  assert.equal(validAccountId("Ab"), true); assert.equal(validAccountId("1ab"), false);
});

test("新库从模板复制，已有文件不覆盖；技能链接只动自己的", () => {
  const tpl = tmp(), base = tmp(), skills = tmp();
  fs.writeFileSync(path.join(tpl, "CLAUDE.md"), "模板");
  fs.mkdirSync(path.join(tpl, "03_Resources")); fs.writeFileSync(path.join(tpl, "03_Resources/a.md"), "a");
  fs.writeFileSync(path.join(base, "CLAUDE.md"), "我自己的");
  initVault(base, tpl);
  assert.equal(fs.readFileSync(path.join(base, "CLAUDE.md"), "utf8"), "我自己的");
  assert.equal(fs.readFileSync(path.join(base, "03_Resources/a.md"), "utf8"), "a");
  assert.ok(isVault(base));
  for (const n of ["s1", "s2"]) { fs.mkdirSync(path.join(skills, n)); fs.writeFileSync(path.join(skills, n, "SKILL.md"), "x"); }
  fs.mkdirSync(path.join(base, ".claude/skills/s2"), { recursive: true });
  const r = linkSkills(base, skills);
  assert.ok(r.linked.includes(".claude/skills/s1") && r.linked.includes(".agents/skills/s2"));
  assert.ok(r.kept.includes(".claude/skills/s2"));
  assert.ok(fs.existsSync(path.join(base, ".claude/skills/s1/SKILL.md")));
  assert.equal(linkSkills(base, skills).linked.length, 0);
});

test("账号地图只改标记之间", () => {
  const t = "前\n<!-- accounts:start（自动） -->\n旧\n<!-- accounts:end -->\n后";
  const n = replaceAccountMap(t, [{ id: "A1", name: "甲", positioning: "p", audience: "q" }]);
  assert.match(n, /^前\n<!-- accounts:start（自动） -->\n\| 账号 \|/);
  assert.match(n, /\| 甲 \| 01_Accounts\/A1\/ \| p \| q \|\n<!-- accounts:end -->\n后$/);
  assert.equal(replaceAccountMap("没有标记", []), null);
});

test("没装的命令行：没改过的模块换成装了的那家，改过的不动", () => {
  const mods = [{ id: "a", provider: "antigravity", model: "x" }, { id: "b", provider: "claude", model: "opus" }, { id: "c", provider: "codex", model: "y", file: "m/c.md" }, { id: "d", provider: "none" }];
  const ch = adaptModules(mods, ["claude"]);
  assert.deepEqual(ch.map((c) => c.id), ["a"]);
  assert.equal(mods[0].provider, "claude"); assert.equal(mods[2].provider, "codex");
  assert.deepEqual(adaptModules(mods, []), []);
});

import { saveMaterials, materialCounts, stylePrompt, materialFileName } from "../server/core/accounts.js";

test("蒸馏素材：自己的文章和喜欢的作者分开放，粘贴的文字用第一行起名", () => {
  const base = tmp();
  createAccount(base, { id: "Lab", name: "实验室" });
  saveMaterials(base, "01_Accounts/Lab", { kind: "own", files: [{ name: "../../旧文一.txt", content: "# 旧文一\n正文" }], text: "## 粘贴的一篇\n内容" });
  saveMaterials(base, "01_Accounts/Lab", { kind: "inspiration", author: "某作者/../x", files: [{ name: "a.md", content: "x" }, { name: "空.md", content: "  " }] });
  const c = materialCounts(base, "Lab");
  assert.equal(c.own, 2); assert.equal(c.inspiration, 1);
  assert.equal(c.authors.length, 1); assert.ok(!c.authors[0].name.includes("/"));
  assert.ok(fs.existsSync(path.join(base, "01_Accounts/Lab/_reference-articles/旧文一.md")));
  assert.ok(fs.existsSync(path.join(base, "01_Accounts/Lab/_reference-articles/粘贴的一篇.md")));
  assert.equal(materialFileName("", "\n\n# 标题在这\n正文"), "标题在这.md");
});

test("蒸馏提示词：有自己的文章以它定口吻；只有参考文章时注明以后重新生成；不写作者名的规矩", () => {
  const acc = { dir: "01_Accounts/Lab" };
  const both = stylePrompt(acc, { own: 5, inspiration: 3, authors: [{ name: "甲", count: 3 }] }, "r.md");
  assert.match(both, /以它为准/); assert.match(both, /只用来学写法/); assert.match(both, /不写这些作者的名字/);
  assert.doesNotMatch(both, /还没有自己的文章/);
  const insp = stylePrompt(acc, { own: 0, inspiration: 2, authors: [{ name: "甲", count: 2 }] }, "r.md");
  assert.match(insp, /还没有自己的文章/);
});

import { extractLinks, saveLinkQueue, linkPrompt, materialDir } from "../server/core/accounts.js";

test("链接素材：认出一批链接、去重、记进 _links.md 不重复追加", () => {
  const t = "看这几篇：https://mp.weixin.qq.com/s/abc123，还有\nhttps://www.xiaohongshu.com/explore/xyz?x=1 和 https://mp.weixin.qq.com/s/abc123。";
  assert.deepEqual(extractLinks(t), ["https://mp.weixin.qq.com/s/abc123", "https://www.xiaohongshu.com/explore/xyz?x=1"]);
  const base = tmp();
  const dir = materialDir("01_Accounts/Lab", "inspiration", "某作者");
  assert.equal(dir, "01_Accounts/Lab/_inspiration/某作者");
  assert.equal(saveLinkQueue(base, dir, extractLinks(t)).added, 2);
  assert.equal(saveLinkQueue(base, dir, ["https://mp.weixin.qq.com/s/abc123", "https://a.com/n"]).added, 1);
  assert.match(fs.readFileSync(path.join(base, dir, "_links.md"), "utf8"), /- \[ \] https:\/\/a\.com\/n/);
  const p = linkPrompt({ dirRel: dir, kind: "inspiration", links: ["https://a.com/n"], queueRel: `${dir}/_links.md` });
  assert.match(p, /只存正文/); assert.match(p, /\[!\]/);
});
