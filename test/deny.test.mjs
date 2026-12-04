import test from "node:test";
import assert from "node:assert/strict";
import { deniedPath } from "../server/core/deny.js";

test("稿件目录或文章名里带 token 照常能打开", () => {
  assert.equal(deniedPath("01_Accounts/TechNotes/Drafts/token/Pipeline/01-draft.md"), false);
  assert.equal(deniedPath("00_Dashboard/_workbench/_chat/m2/files/enterprise-token-optimizer-research.md"), false);
  assert.equal(deniedPath("02_Research/token优化/调研.md"), false);
});

test("密钥、凭据、隐藏文件照样拦", () => {
  for (const p of [".env", "a/.git/config", "a/credentials.json", "x/token.json", "x/client_secret.yaml", "x/api.key", "x/cert.pem", "x/github-token", "x/prod.env"]) assert.equal(deniedPath(p), true, p);
});
