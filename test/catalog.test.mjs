import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RISKS = new Set(["persona-real-person", "auto-publish", "detector-score", "unverified-stars", "promo", "copyright-source"]);

test("精选目录格式：字段齐全、类别和许可证合法、仓库不重复", () => {
  const c = JSON.parse(fs.readFileSync(path.join(root, "catalog/awesome-content-skills.json"), "utf8"));
  assert.ok(c.updated && c.items.length > 0);
  const seen = new Set();
  for (const it of c.items) {
    const where = it.repo;
    assert.match(it.repo, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, where);
    assert.ok(!seen.has(it.repo.toLowerCase()), `重复：${where}`); seen.add(it.repo.toLowerCase());
    assert.ok(c.licenseKinds[it.licenseKind], `licenseKind：${where}`);
    assert.ok(Array.isArray(it.categories) && it.categories.every((k) => c.categories[k]), `categories：${where}`);
    assert.ok(it.categories.includes(it.primary), `primary：${where}`);
    assert.ok(typeof it.summary === "string" && it.summary.length > 0, `summary：${where}`);
    for (const r of it.risks || []) assert.ok(RISKS.has(r), `risks：${where} ${r}`);
  }
});
