import test from "node:test";
import assert from "node:assert/strict";
import { lineDiff, foldDiff } from "../web/src/diff.js";

test("lineDiff 标出增删，公共行保留", () => {
  const d = lineDiff("a\nb\nc\nd", "a\nB\nc\nd\ne");
  assert.deepEqual(d.map((x) => x.t + x.s), ["samea", "delb", "addB", "samec", "samed", "adde"]);
});

test("foldDiff 只留改动附近", () => {
  const a = Array.from({ length: 20 }, (_, i) => `l${i}`).join("\n");
  const b = a.replace("l10", "X");
  const f = foldDiff(lineDiff(a, b), 1);
  assert.equal(f[0].t, "fold");
  assert.ok(f.some((x) => x.t === "add" && x.s === "X"));
  assert.equal(f[f.length - 1].t, "fold");
});
