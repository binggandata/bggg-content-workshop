import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { pathToFileURL } from "url";
import * as hub from "../server/core/skillhub.js";

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `cw-hub-${p}-`));
const g = (cwd, ...a) => execFileSync("git", a, { cwd, stdio: "pipe", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).toString().trim();
const write = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };

test("读 SKILL.md：frontmatter 的 name 和 description", () => {
  assert.deepEqual(hub.parseSkillMd("---\nname: a-b\ndescription: 做点事\n---\n# x\n正文"), { name: "a-b", description: "做点事" });
  assert.equal(hub.parseSkillMd("# 标题\n\n第一段").description, "第一段");
});

test("按 namePatterns 认出本机 skill 来自哪个仓库：前缀和全名，长的优先", () => {
  const cat = { items: [{ repo: "a/pack", namePatterns: ["baoyu-"] }, { repo: "b/one", namePatterns: ["baoyu-post-to-x"] }, { repo: "c/x", namePatterns: ["humanizer"] }] };
  assert.equal(hub.matchCatalog("baoyu-comic", cat).repo, "a/pack");
  assert.equal(hub.matchCatalog("baoyu-post-to-x", cat).repo, "b/one");
  assert.equal(hub.matchCatalog("humanizer-zh", cat), null);
  assert.equal(hub.matchCatalog("humanizer", cat).repo, "c/x");
});

test("名字和仓库校验：挡住路径穿越", () => {
  assert.equal(hub.validRepo("owner/name"), true);
  assert.equal(hub.validRepo("../x"), false);
  assert.equal(hub.validRepo("a/b/c"), false);
  assert.equal(hub.validSkillName("../etc"), false);
  assert.equal(hub.validSkillName("good-name_1"), true);
});

test("从仓库装 skill、检查更新、更新时保留 .env、卸载进回收站", async () => {
  // 假的上游仓库：两个 skill
  const up = tmp("up");
  g(up, "init", "-q", "-b", "main");
  write(path.join(up, "skills/alpha/SKILL.md"), "---\nname: alpha\ndescription: A\n---\nv1");
  write(path.join(up, "skills/beta/SKILL.md"), "---\nname: beta\ndescription: B\n---\n");
  write(path.join(up, "node_modules/x/SKILL.md"), "---\nname: junk\n---\n");
  g(up, "add", "-A"); g(up, "commit", "-qm", "v1");

  const dataDir = tmp("data"), base = tmp("vault");
  const info = await hub.inspectRepo(dataDir, "owner/up", { url: pathToFileURL(up).href });
  assert.deepEqual(info.skills.map((s) => s.name), ["alpha", "beta"]);

  const done = await hub.installSkills({ dataDir, base, repo: "owner/up", paths: ["skills/alpha"], reserved: (n) => n === "beta" });
  assert.equal(done[0].name, "alpha");
  assert.ok(fs.existsSync(path.join(base, ".claude/skills/alpha/SKILL.md")));
  assert.ok(fs.existsSync(path.join(base, ".agents/skills/alpha/SKILL.md")));
  await assert.rejects(hub.installSkills({ dataDir, base, repo: "owner/up", paths: ["skills/beta"], reserved: (n) => n === "beta" }), /内置/);

  // 扫描能认出是从技能库装的
  const local = hub.scanLocal({ base, appSkills: tmp("app"), managed: hub.managedDir(dataDir), catalog: { items: [] }, home: tmp("home") });
  const a = local.find((s) => s.name === "alpha");
  assert.equal(a.origin, "catalog"); assert.equal(a.catalogRepo, "owner/up");
  assert.deepEqual(a.visibleTo.sort(), ["antigravity", "claude", "codex"]);

  // 用户往 skill 里放了 .env
  write(path.join(hub.managedDir(dataDir), "alpha/.env"), "KEY=1");
  let chk = await hub.checkUpdates(dataDir);
  assert.equal(chk[0].updatable, false);

  // 上游改了 alpha
  write(path.join(up, "skills/alpha/SKILL.md"), "---\nname: alpha\ndescription: A\n---\nv2");
  g(up, "commit", "-qam", "v2");
  chk = await hub.checkUpdates(dataDir);
  assert.equal(chk[0].updatable, true);
  await hub.updateSkill({ dataDir, base, name: "alpha" });
  assert.match(fs.readFileSync(path.join(base, ".claude/skills/alpha/SKILL.md"), "utf8"), /v2/);
  assert.equal(fs.readFileSync(path.join(hub.managedDir(dataDir), "alpha/.env"), "utf8"), "KEY=1");
  assert.equal((await hub.checkUpdates(dataDir))[0].updatable, false);

  // 本机自己的同名 skill 和上游逐文件对比
  const mine = path.join(tmp("mine"), "beta"); write(path.join(mine, "SKILL.md"), "---\nname: beta\ndescription: B\n---\n改过");
  const cmp = await hub.compareWithUpstream({ dataDir, localDir: mine, repo: "owner/up", name: "beta" });
  assert.equal(cmp.same, false); assert.deepEqual(cmp.changed, ["SKILL.md"]);

  // 卸载：链接断开，目录进 trash
  const r = hub.removeSkill({ dataDir, base, name: "alpha" });
  assert.ok(fs.existsSync(r.trash));
  assert.ok(!fs.existsSync(path.join(base, ".claude/skills/alpha")));
  assert.throws(() => hub.removeSkill({ dataDir, base, name: "alpha" }), /不是从技能库装的/);
});

test("SKILL.md 在仓库根目录的 skill：path 是空字符串也能装", async () => {
  const up = tmp("root");
  g(up, "init", "-q", "-b", "main");
  write(path.join(up, "SKILL.md"), "---\nname: rooty\ndescription: R\n---\n");
  write(path.join(up, "scripts/a.js"), "1");
  g(up, "add", "-A"); g(up, "commit", "-qm", "v1");
  const dataDir = tmp("data2"), base = tmp("vault2");
  const info = await hub.inspectRepo(dataDir, "owner/rooty", { url: pathToFileURL(up).href });
  assert.deepEqual(info.skills.map((s) => [s.name, s.path]), [["rooty", ""]]);
  await hub.installSkills({ dataDir, base, repo: "owner/rooty", paths: [""] });
  assert.ok(fs.existsSync(path.join(base, ".claude/skills/rooty/scripts/a.js")));
  assert.equal((await hub.checkUpdates(dataDir))[0].updatable, false);
});
