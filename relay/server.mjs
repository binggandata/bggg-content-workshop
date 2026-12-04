#!/usr/bin/env node
/**
 * wechat-relay — 公众号发布中转服务
 *
 * 部署在一台固定 IP 的服务器上，把这台服务器的 IP 加进每个公众号的 IP 白名单。
 * 同事本地的工作台把 HTML 和图片连同公众号 alias 一起发过来，由这里调微信接口建草稿。
 * AppID / AppSecret 只放在服务器上，同事电脑上不用再存。
 *
 * 零依赖，Node 20+（用内置 fetch / FormData / Blob）。
 *
 * 服务：  node server.mjs serve
 * 管理：  node server.mjs user add <名字> <账号1,账号2|*>
 *         node server.mjs user list | user remove <名字> | user reset <名字> | user set <名字> <账号...>
 *         node server.mjs accounts            列出服务器上配了凭证的号
 *         node server.mjs check [账号]        测一下能不能拿到 access_token（白名单对不对）
 *         node server.mjs log [条数]          最近的发布记录
 *
 * 文件（RELAY_HOME，默认本文件所在目录）：
 *   accounts.env        公众号凭证，格式同工作台的 wechat.env：WECHAT_{ALIAS}_APP_ID / WECHAT_{ALIAS}_APP_SECRET
 *                       可选 WECHAT_{ALIAS}_NAME（显示名）；不写就取 APP_ID 上一行的「# 名字」注释
 *   data/users.json     同事和他们能发的号（只存令牌的 sha256）
 *   data/publish.jsonl  发布记录
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOME = process.env.RELAY_HOME || path.dirname(fileURLToPath(import.meta.url));
const ACCOUNTS_FILE = path.join(HOME, "accounts.env");
const DATA_DIR = path.join(HOME, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const LOG_FILE = path.join(DATA_DIR, "publish.jsonl");
const HOST = process.env.RELAY_HOST || "127.0.0.1";
const PORT = Number(process.env.RELAY_PORT || 9440);
const PUBLIC_IP = process.env.RELAY_PUBLIC_IP || "";
const MAX_BODY = 120 * 1024 * 1024;
const MAX_BODY_IMAGE = 1024 * 1024;
const WX = "https://api.weixin.qq.com/cgi-bin";
const VERSION = "1.0.0";

// ─── 小工具 ───

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const normAlias = (a) => String(a || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "_");
const now = () => new Date().toISOString();

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf-8")); } catch { return fallback; }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}

// ─── 账号凭证 ───

function loadAccounts() {
  const out = {};
  let text = "";
  try { text = fs.readFileSync(ACCOUNTS_FILE, "utf-8"); } catch { return out; }
  const lines = text.split(/\r?\n/);
  const env = {};
  const commentBefore = {};
  let lastComment = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { lastComment = ""; continue; }
    if (line.startsWith("#")) {
      const c = line.replace(/^#+\s*/, "");
      if (!/[=]/.test(c)) lastComment = c.replace(/[（(].*$/, "").trim();
      continue;
    }
    const i = line.indexOf("=");
    if (i <= 0) continue;
    const key = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    env[key] = v;
    if (key.endsWith("_APP_ID") && lastComment) commentBefore[key] = lastComment;
  }
  for (const key of Object.keys(env)) {
    const m = key.match(/^WECHAT_(.+)_APP_ID$/);
    if (!m) continue;
    const alias = normAlias(m[1]);
    const appId = env[key];
    const appSecret = env[`WECHAT_${m[1]}_APP_SECRET`];
    if (!appId || !appSecret) continue;
    out[alias] = { alias, appId, appSecret, name: env[`WECHAT_${m[1]}_NAME`] || commentBefore[key] || alias };
  }
  return out;
}

// ─── 同事和令牌 ───

function loadUsers() { return readJson(USERS_FILE, { users: [] }); }

function findUserByToken(token) {
  if (!token) return null;
  const h = sha256(token);
  const hb = Buffer.from(h);
  for (const u of loadUsers().users) {
    const ub = Buffer.from(u.tokenHash || "");
    if (ub.length === hb.length && crypto.timingSafeEqual(ub, hb) && !u.disabled) return u;
  }
  return null;
}

function canUse(user, alias) {
  return user.accounts.includes("*") || user.accounts.includes(alias);
}

function newToken() { return "cwr_" + crypto.randomBytes(24).toString("base64url"); }

// ─── 微信接口 ───

class WxError extends Error {
  constructor(errcode, errmsg, step) {
    super(`${step ? step + "：" : ""}微信接口报错 ${errcode}: ${errmsg}`);
    this.errcode = errcode;
    this.errmsg = errmsg;
    this.step = step;
  }
}

function hintFor(errcode, errmsg, alias) {
  if (errcode === 40164 || errcode === 61004) {
    const ip = (String(errmsg).match(/invalid ip ([0-9a-f.:]+)/i) || [])[1] || PUBLIC_IP;
    return `中转服务器的 IP ${ip} 不在「${alias}」的 IP 白名单里：公众号后台 → 设置与开发 → 基本配置 → IP 白名单，加上这个 IP`;
  }
  if (errcode === 40125 || errcode === 40013 || errcode === 40001) return `「${alias}」的 AppID / AppSecret 不对或已重置，请管理员更新服务器上的 accounts.env`;
  if (errcode === 40009) return "图片太大：正文图要在 1MB 以内，封面在 10MB 以内";
  if (errcode === 45009) return "今天调用这个接口的次数用完了，明天再试";
  if (errcode === 48001) return "这个公众号没有草稿箱接口权限（需要认证过的号）";
  return "";
}

const tokenCache = new Map(); // alias -> { token, exp }
const tokenInflight = new Map();

async function getAccessToken(acc) {
  const c = tokenCache.get(acc.alias);
  if (c && c.exp > Date.now()) return c.token;
  if (tokenInflight.has(acc.alias)) return tokenInflight.get(acc.alias);
  const p = (async () => {
    // stable_token：不会让别处正在用的 token 失效（工作台直连、其他工具可以同时用）
    const res = await fetch(`${WX}/stable_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "client_credential", appid: acc.appId, secret: acc.appSecret, force_refresh: false }),
    });
    const data = await res.json();
    if (data.errcode) throw new WxError(data.errcode, data.errmsg, "获取 access_token");
    if (!data.access_token) throw new Error("获取 access_token：响应里没有 access_token");
    const ttl = Math.max(60, (Number(data.expires_in) || 7200) - 300);
    tokenCache.set(acc.alias, { token: data.access_token, exp: Date.now() + ttl * 1000 });
    return data.access_token;
  })();
  tokenInflight.set(acc.alias, p);
  try { return await p; } finally { tokenInflight.delete(acc.alias); }
}

// 调一个要 access_token 的接口；token 失效时清缓存重拿一次
async function wxCall(acc, step, makeRequest) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(acc);
    const res = await makeRequest(token);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error(`${step}：微信返回的不是 JSON（HTTP ${res.status}）`); }
    if (data.errcode && [40001, 42001, 40014].includes(data.errcode) && attempt === 0) {
      tokenCache.delete(acc.alias);
      continue;
    }
    if (data.errcode && data.errcode !== 0) throw new WxError(data.errcode, data.errmsg, step);
    return data;
  }
  throw new Error(`${step}：access_token 反复失效`);
}

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".bmp": "image/bmp", ".webp": "image/webp" };

function extOf(name, mime) {
  const e = path.extname(name || "").toLowerCase();
  if (MIME[e]) return e;
  const m = String(mime || "").toLowerCase();
  if (m.includes("jpeg") || m.includes("jpg")) return ".jpg";
  if (m.includes("gif")) return ".gif";
  if (m.includes("webp")) return ".webp";
  return ".png";
}

function haveImageMagick() {
  for (const cmd of ["magick", "convert"]) {
    const r = spawnSync(cmd, ["-version"], { stdio: "pipe" });
    if (!r.error && r.status === 0) return cmd;
  }
  return null;
}
const IM = haveImageMagick();

// 转成 JPEG，压到 limit 以内。webp 微信不收，也走这里
function toJpeg(buf, ext, limit) {
  if (!IM) return null;
  const stamp = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const inp = path.join(os.tmpdir(), `wxr-${stamp}${ext}`);
  const out = path.join(os.tmpdir(), `wxr-${stamp}.jpg`);
  try {
    fs.writeFileSync(inp, buf);
    for (const [w, q] of [[1600, 82], [1280, 75], [1024, 70], [800, 60]]) {
      try { fs.unlinkSync(out); } catch {}
      // [0]：动图只取第一帧；flatten：透明底填白
      spawnSync(IM, [`${inp}[0]`, "-background", "white", "-flatten", "-resize", `${w}x>`, "-quality", String(q), out], { stdio: "pipe" });
      if (!fs.existsSync(out)) return null;
      const b = fs.readFileSync(out);
      if (b.length <= limit) return b;
    }
    return fs.readFileSync(out);
  } finally {
    try { fs.unlinkSync(inp); } catch {}
    try { fs.unlinkSync(out); } catch {}
  }
}

// kind: body（正文图，uploadimg，1MB，jpg/png）| material（封面，add_material，10MB）
function prepareImage(img, kind, warnings) {
  let { buf, name, mime } = img;
  let ext = extOf(name, mime);
  const limit = kind === "body" ? MAX_BODY_IMAGE : 10 * 1024 * 1024;
  const okExt = kind === "body" ? [".jpg", ".jpeg", ".png", ".gif"] : [".jpg", ".jpeg", ".png", ".gif", ".bmp"];
  if (buf.length > limit || !okExt.includes(ext)) {
    const j = toJpeg(buf, ext, limit);
    if (j) {
      warnings.push(`${name}：${(buf.length / 1024).toFixed(0)}KB${okExt.includes(ext) ? "" : "、格式 " + ext} → 转成 JPEG ${(j.length / 1024).toFixed(0)}KB`);
      buf = j; ext = ".jpg";
    } else if (buf.length > limit) {
      warnings.push(`${name}：超过 ${limit / 1024 / 1024}MB，服务器上没有 ImageMagick 压不了，原图硬传`);
    }
  }
  const base = path.basename(name || "image", path.extname(name || "")) || "image";
  return { buf, name: `${base.replace(/[^\w.-]/g, "_").slice(0, 40) || "image"}${ext}`, mime: MIME[ext] || "image/png" };
}

async function uploadImage(acc, img, kind) {
  const url = kind === "body" ? `${WX}/media/uploadimg` : `${WX}/material/add_material`;
  return wxCall(acc, kind === "body" ? `上传正文图 ${img.name}` : `上传封面 ${img.name}`, (token) => {
    const fd = new FormData();
    fd.append("media", new Blob([img.buf], { type: img.mime }), img.name);
    return fetch(`${url}?access_token=${token}&type=image`, { method: "POST", body: fd });
  });
}

// ─── 发草稿 ───

const IMG_REF = /relay-img:\/\/([A-Za-z0-9_-]+)/g;
const DATA_URI = /src=(["'])data:(image\/[a-z+]+);base64,([^"']+)\1/gi;

function cleanContent(html) {
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let c = body ? body[1].trim() : html;
  return c
    .replace(/<div(\s|>)/gi, "<section$1").replace(/<\/div>/gi, "</section>")
    .replace(/<figure(\s|>)/gi, "<section$1").replace(/<\/figure>/gi, "</section>")
    .replace(/<figcaption(\s|>)/gi, "<section$1").replace(/<\/figcaption>/gi, "</section>")
    .replace(/text-align:\s*start/gi, "text-align:left")
    .replace(/text-align:\s*end/gi, "text-align:right");
}

async function createDraft(acc, form) {
  const warnings = [];
  const str = (k) => { const v = form.get(k); return typeof v === "string" ? v : ""; };
  let content = str("content");
  const title = str("title").trim();
  if (!title) throw Object.assign(new Error("缺标题（title）"), { status: 400 });
  if (!content.trim()) throw Object.assign(new Error("缺正文（content）"), { status: 400 });
  content = cleanContent(content);

  // 收集上传的图片文件：img_<key>
  const files = new Map();
  for (const [k, v] of form.entries()) {
    if (typeof v === "string") continue;
    const m = k.match(/^img_([A-Za-z0-9_-]+)$/);
    if (m) files.set(m[1], { buf: Buffer.from(await v.arrayBuffer()), name: v.name || `${m[1]}.png`, mime: v.type });
  }

  // 正文里残留的 base64 图片也一并处理
  let n64 = 0;
  content = content.replace(DATA_URI, (_all, q, mime, data) => {
    const key = `b64_${++n64}`;
    files.set(key, { buf: Buffer.from(data, "base64"), name: `inline-${n64}${extOf("", mime)}`, mime });
    return `src=${q}relay-img://${key}${q}`;
  });

  // 按出现顺序上传正文图
  const order = [];
  for (const m of content.matchAll(IMG_REF)) if (!order.includes(m[1])) order.push(m[1]);
  const urls = new Map();
  let firstPrepared = null;
  for (const key of order) {
    const f = files.get(key);
    if (!f) { warnings.push(`正文引用了 relay-img://${key}，但没收到这个文件`); continue; }
    const img = prepareImage(f, "body", warnings);
    const r = await uploadImage(acc, img, "body");
    urls.set(key, String(r.url || "").replace(/^http:\/\//i, "https://"));
    if (!firstPrepared) firstPrepared = f;
  }
  content = content.replace(IMG_REF, (all, key) => urls.get(key) || all);
  if (/relay-img:\/\//.test(content)) warnings.push("还有图片没换成微信地址，草稿里会显示不出来");
  if (/display:\s*flex/i.test(content)) warnings.push("含 display:flex，微信后台会拆成多行");
  if (/position:\s*absolute/i.test(content)) warnings.push("含 position:absolute，微信后台会剥掉定位");

  // 封面：cover 文件 > cover_ref 指定的正文图 > 正文第一张图
  let coverFile = form.get("cover");
  let cover = null;
  if (coverFile && typeof coverFile !== "string") cover = { buf: Buffer.from(await coverFile.arrayBuffer()), name: coverFile.name || "cover.png", mime: coverFile.type };
  else if (str("cover_ref") && files.get(str("cover_ref"))) cover = files.get(str("cover_ref"));
  else cover = firstPrepared;
  if (!cover) throw Object.assign(new Error("没有封面：传 cover 文件，或者正文里至少要有一张图"), { status: 400 });
  const coverResp = await uploadImage(acc, prepareImage(cover, "material", warnings), "material");

  let digest = str("digest").trim();
  if (digest.length > 120) digest = digest.slice(0, 117) + "...";
  const article = {
    article_type: "news",
    title,
    content,
    thumb_media_id: coverResp.media_id,
    need_open_comment: str("need_open_comment") === "0" ? 0 : 1,
    only_fans_can_comment: str("only_fans_can_comment") === "1" ? 1 : 0,
  };
  if (str("author").trim()) article.author = str("author").trim().slice(0, 16);
  if (digest) article.digest = digest;
  if (str("content_source_url").trim()) article.content_source_url = str("content_source_url").trim();

  const draft = await wxCall(acc, "创建草稿", (token) => fetch(`${WX}/draft/add?access_token=${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ articles: [article] }),
  }));
  return { media_id: draft.media_id, title, images: urls.size, warnings };
}

// ─── HTTP ───

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error(`请求太大（上限 ${MAX_BODY / 1024 / 1024}MB）`), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function clientIp(req) {
  return String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
}

function logPublish(entry) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + "\n", { mode: 0o600 });
  } catch (e) { console.error("[relay] 写发布记录失败", e.message); }
}

function resolveAccount(user, raw) {
  const alias = normAlias(raw);
  if (!alias) throw Object.assign(new Error("缺公众号（account）"), { status: 400 });
  const accounts = loadAccounts();
  const acc = accounts[alias];
  if (!acc) throw Object.assign(new Error(`服务器上没有「${raw}」这个号的凭证。现有：${Object.keys(accounts).join(", ") || "无"}`), { status: 404 });
  if (!canUse(user, alias)) throw Object.assign(new Error(`你（${user.name}）没有「${acc.name}」的发布权限，找管理员开`), { status: 403 });
  return acc;
}

async function handle(req, res) {
  const url = new URL(req.url, "http://relay");
  const p = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "GET" && (p === "/health" || p === "/")) return send(res, 200, { ok: true, service: "wechat-relay", version: VERSION, ip: PUBLIC_IP || undefined });

  const auth = String(req.headers.authorization || "");
  const user = findUserByToken(auth.startsWith("Bearer ") ? auth.slice(7).trim() : "");
  if (!user) return send(res, 401, { success: false, error: "令牌不对或已停用（WECHAT_RELAY_TOKEN）" });

  if (req.method === "GET" && p === "/v1/me") {
    const accounts = loadAccounts();
    const list = Object.values(accounts).filter((a) => canUse(user, a.alias)).map((a) => ({ alias: a.alias, name: a.name }));
    return send(res, 200, { success: true, user: user.name, accounts: list, ip: PUBLIC_IP || undefined });
  }

  const check = p.match(/^\/v1\/accounts\/([^/]+)\/check$/);
  if (req.method === "GET" && check) {
    const acc = resolveAccount(user, decodeURIComponent(check[1]));
    try {
      await getAccessToken(acc);
      return send(res, 200, { success: true, account: acc.alias, name: acc.name, message: "能拿到 access_token，白名单和凭证都没问题" });
    } catch (e) {
      return send(res, 200, { success: false, account: acc.alias, name: acc.name, errcode: e.errcode, error: e.message, hint: hintFor(e.errcode, e.errmsg, acc.name) || undefined });
    }
  }

  if (req.method === "POST" && p === "/v1/drafts") {
    const ct = String(req.headers["content-type"] || "");
    if (!ct.startsWith("multipart/form-data")) return send(res, 415, { success: false, error: "要用 multipart/form-data 上传" });
    const started = Date.now();
    const body = await readBody(req);
    const form = await new Response(body, { headers: { "content-type": ct } }).formData();
    const acc = resolveAccount(user, form.get("account"));
    try {
      const r = await createDraft(acc, form);
      logPublish({ time: now(), user: user.name, ip: clientIp(req), account: acc.alias, title: r.title, media_id: r.media_id, images: r.images, ms: Date.now() - started, ok: true });
      console.log(`[relay] ${user.name} → ${acc.alias} 《${r.title}》 media_id=${r.media_id} 图 ${r.images} 张 ${Date.now() - started}ms`);
      return send(res, 200, { success: true, account: acc.alias, account_name: acc.name, ...r });
    } catch (e) {
      const title = typeof form.get("title") === "string" ? form.get("title") : "";
      logPublish({ time: now(), user: user.name, ip: clientIp(req), account: acc.alias, title, ok: false, error: e.message, errcode: e.errcode });
      console.error(`[relay] ${user.name} → ${acc.alias} 失败：${e.message}`);
      return send(res, e.status || 502, { success: false, account: acc.alias, errcode: e.errcode, error: e.message, hint: hintFor(e.errcode, e.errmsg, acc.name) || undefined });
    }
  }

  // 拉回微信清洗后的草稿，核对排版
  if (req.method === "POST" && p === "/v1/drafts/get") {
    const body = JSON.parse((await readBody(req)).toString("utf-8") || "{}");
    const acc = resolveAccount(user, body.account);
    if (!body.media_id) return send(res, 400, { success: false, error: "缺 media_id" });
    const data = await wxCall(acc, "读取草稿", (token) => fetch(`${WX}/draft/get?access_token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media_id: body.media_id }),
    }));
    return send(res, 200, { success: true, account: acc.alias, ...data });
  }

  return send(res, 404, { success: false, error: `没有这个接口：${req.method} ${p}` });
}

function serve() {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      console.error("[relay] 出错", e);
      if (!res.headersSent) send(res, e.status || 500, { success: false, errcode: e.errcode, error: e.message || String(e), hint: e.errcode ? hintFor(e.errcode, e.errmsg, "") || undefined : undefined });
    });
  });
  server.requestTimeout = 10 * 60 * 1000;
  server.listen(PORT, HOST, () => {
    console.log(`[relay] wechat-relay ${VERSION} 在 ${HOST}:${PORT}，账号 ${Object.keys(loadAccounts()).join(", ") || "无"}，ImageMagick ${IM || "没装"}`);
  });
}

// ─── 管理命令 ───

async function cli(argv) {
  const [cmd, sub, ...rest] = argv;
  if (!cmd || cmd === "serve") return serve();

  if (cmd === "accounts") {
    const accs = loadAccounts();
    if (!Object.keys(accs).length) console.log(`没有配凭证。编辑 ${ACCOUNTS_FILE}`);
    for (const a of Object.values(accs)) console.log(`${a.alias.padEnd(16)} ${a.name}  ${a.appId}`);
    return;
  }

  if (cmd === "check") {
    const accs = loadAccounts();
    const list = sub ? [accs[normAlias(sub)]].filter(Boolean) : Object.values(accs);
    if (!list.length) { console.log(sub ? `没有 ${sub}` : "没有配凭证"); process.exitCode = 1; return; }
    for (const a of list) {
      try { await getAccessToken(a); console.log(`✓ ${a.alias.padEnd(16)} ${a.name}`); }
      catch (e) { console.log(`✗ ${a.alias.padEnd(16)} ${a.name}  ${e.message}${hintFor(e.errcode, e.errmsg, a.name) ? "\n    → " + hintFor(e.errcode, e.errmsg, a.name) : ""}`); process.exitCode = 1; }
    }
    return;
  }

  if (cmd === "log") {
    let lines = [];
    try { lines = fs.readFileSync(LOG_FILE, "utf-8").trim().split("\n").filter(Boolean); } catch {}
    for (const l of lines.slice(-(Number(sub) || 20))) {
      const e = JSON.parse(l);
      const t = new Date(e.time).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" });
      console.log(`${t}  ${e.ok ? "✓" : "✗"} ${String(e.user).padEnd(8)} ${String(e.account).padEnd(14)} ${e.title || ""}  ${e.ok ? e.media_id : e.error}`);
    }
    return;
  }

  if (cmd === "user") {
    const db = loadUsers();
    const find = (name) => db.users.find((u) => u.name === name);
    const parseAccs = (args) => {
      const list = args.join(",").split(/[,\s]+/).filter(Boolean).map((a) => (a === "*" ? "*" : normAlias(a)));
      const known = loadAccounts();
      const unknown = list.filter((a) => a !== "*" && !known[a]);
      if (unknown.length) console.warn(`注意：服务器上还没有这些号的凭证：${unknown.join(", ")}`);
      return [...new Set(list)];
    };
    if (sub === "list" || !sub) {
      if (!db.users.length) console.log("还没有同事。node server.mjs user add <名字> <账号,...|*>");
      for (const u of db.users) console.log(`${u.name.padEnd(12)} ${u.disabled ? "[停用] " : ""}${u.accounts.join(",")}  创建于 ${u.created?.slice(0, 10) || "?"}`);
      return;
    }
    const [name, ...accArgs] = rest;
    if (!name) { console.error("要写名字"); process.exitCode = 1; return; }
    if (sub === "add") {
      if (find(name)) { console.error(`${name} 已经有了；换令牌用 user reset，改号用 user set`); process.exitCode = 1; return; }
      const accounts = parseAccs(accArgs);
      if (!accounts.length) { console.error("要写能发哪些号，比如 BINGGANAGI,SECONDCURVE 或 *（全部）"); process.exitCode = 1; return; }
      const token = newToken();
      db.users.push({ name, accounts, tokenHash: sha256(token), created: now() });
      writeJson(USERS_FILE, db);
      console.log(`已添加 ${name}，能发：${accounts.join(",")}\n令牌（只显示这一次，发给 ${name}）：\n${token}`);
      return;
    }
    const u = find(name);
    if (!u) { console.error(`没有 ${name}`); process.exitCode = 1; return; }
    if (sub === "reset") { const token = newToken(); u.tokenHash = sha256(token); u.disabled = false; writeJson(USERS_FILE, db); console.log(`${name} 的新令牌（旧的立即作废）：\n${token}`); return; }
    if (sub === "set") { u.accounts = parseAccs(accArgs); writeJson(USERS_FILE, db); console.log(`${name} 现在能发：${u.accounts.join(",")}`); return; }
    if (sub === "disable") { u.disabled = true; writeJson(USERS_FILE, db); console.log(`已停用 ${name}`); return; }
    if (sub === "enable") { u.disabled = false; writeJson(USERS_FILE, db); console.log(`已启用 ${name}`); return; }
    if (sub === "remove") { db.users = db.users.filter((x) => x !== u); writeJson(USERS_FILE, db); console.log(`已删除 ${name}`); return; }
  }

  console.log(`用法：
  node server.mjs serve
  node server.mjs accounts | check [账号] | log [条数]
  node server.mjs user list
  node server.mjs user add <名字> <账号,...|*>
  node server.mjs user set <名字> <账号,...|*>
  node server.mjs user reset|disable|enable|remove <名字>`);
}

await cli(process.argv.slice(2));
