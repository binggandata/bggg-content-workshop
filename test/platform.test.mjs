import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { cmdShimEntry, findCli } from "../server/core/util.js";

test("从 npm 的 .cmd 外壳里找出真正的 js 入口（Windows 用）", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cw-shim-"));
  fs.mkdirSync(path.join(d, "node_modules/@x/cli"), { recursive: true });
  fs.writeFileSync(path.join(d, "node_modules/@x/cli/cli.js"), "");
  fs.writeFileSync(path.join(d, "claude.cmd"), '@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\@x\\cli\\cli.js" %*\r\n');
  assert.equal(cmdShimEntry(path.join(d, "claude.cmd")), path.join(d, "node_modules", "@x", "cli", "cli.js"));
  fs.writeFileSync(path.join(d, "other.cmd"), "@echo hi\r\n");
  assert.equal(cmdShimEntry(path.join(d, "other.cmd")), "");
});

test("findCli 找得到 PATH 里的程序，找不到返回空", () => {
  assert.notEqual(findCli("node"), "");
  assert.equal(findCli("surely-not-a-real-cli-xyz"), "");
});
