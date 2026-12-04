#!/usr/bin/env bun

/**
 * bggg-creator-html2wechat — 微信公众号草稿上传
 *
 * 将绿色主题 HTML 文章上传到微信公众号草稿箱。
 * 自动处理：access_token、正文图片上传替换、封面图上传、草稿创建。
 *
 * 用法: bun upload.ts <input.html> [--account <alias>] [--title <text>] [--cover <path>] [--dry-run] [--direct]
 *
 * 两种模式：
 *   中转（配了 WECHAT_RELAY_URL + WECHAT_RELAY_TOKEN 时默认走这个）：把正文和图片交给中转服务器，
 *     由它调微信接口建草稿。本机不用 AppSecret，也不用进公众号 IP 白名单。
 *   直连（没配中转，或传了 --direct）：本机直接调微信接口，要 AppID/AppSecret，本机出口 IP 要在白名单里。
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// ─── 类型定义 ───

interface AccessTokenResponse {
  access_token?: string;
  errcode?: number;
  errmsg?: string;
}

interface UploadResponse {
  media_id: string;
  url: string;
  errcode?: number;
  errmsg?: string;
}

interface PublishResponse {
  media_id?: string;
  errcode?: number;
  errmsg?: string;
}

interface AccountConfig {
  alias: string;
  name: string;
  appId: string;
  appSecret: string;
  defaultAuthor: string;
}

interface CliArgs {
  htmlPath: string;
  account?: string;
  title?: string;
  author?: string;
  summary?: string;
  cover?: string;
  dryRun: boolean;
  direct: boolean;
}

// ─── 常量 ───

const API_BASE = "https://api.weixin.qq.com/cgi-bin";
const TOKEN_URL = `${API_BASE}/token`;
const UPLOAD_BODY_IMG_URL = `${API_BASE}/media/uploadimg`;
const UPLOAD_MATERIAL_URL = `${API_BASE}/material/add_material`;
const DRAFT_URL = `${API_BASE}/draft/add`;
const MAX_BODY_IMAGE_SIZE = 1024 * 1024; // 1MB

// ─── 凭证和账号信息 ───
//
// 凭证按优先级（高 → 低）：
//   1. 进程环境变量
//   2. $CW_SECRETS_DIR/wechat.env（没设 CW_SECRETS_DIR 时是 ~/.content-workbench/secrets/wechat.env，工作台「设置 → 账号」写在这里）
//   3. 本 skill 目录的 .env（兼容旧用法，可选）
// 变量名：WECHAT_{ALIAS}_APP_ID / WECHAT_{ALIAS}_APP_SECRET；单账号时也可以用 WECHAT_APP_ID / WECHAT_APP_SECRET。

const SKILL_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function secretsDir(): string {
  return process.env.CW_SECRETS_DIR || path.join(os.homedir(), ".content-workbench", "secrets");
}

function loadEnvFile(envPath: string): Record<string, string> {
  const env: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return env;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    }
  }
  return env;
}

function loadCredentialEnv(): Record<string, string> {
  // 从低到高合并，后面的覆盖前面的
  const merged: Record<string, string> = {};
  Object.assign(merged, loadEnvFile(path.join(SKILL_DIR, ".env")));
  Object.assign(merged, loadEnvFile(path.join(secretsDir(), "wechat.env")));
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === "string" && v !== "") merged[k] = v;
  }
  return merged;
}

function prefixesFor(alias: string): string[] {
  const upper = alias.toUpperCase();
  const safe = upper.replace(/[^A-Z0-9]/g, "_");
  return [...new Set([`WECHAT_${upper}_`, `WECHAT_${safe}_`])];
}

// 从写作库的 01_Accounts/*/_account.md 找账号名和公众号作者名（wechat_author）
function readFrontmatter(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  const m = fs.readFileSync(file, "utf-8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const mm = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (mm && mm[2] !== "") out[mm[1]] = mm[2].replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

function findAccountsDir(startDirs: string[]): string | null {
  for (const start of startDirs) {
    let dir = path.resolve(start);
    while (true) {
      const candidate = path.join(dir, "01_Accounts");
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return candidate;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

function lookupAccountInfo(alias: string, startDirs: string[]): { name: string; author: string } {
  const accountsDir = findAccountsDir(startDirs);
  if (accountsDir) {
    for (const id of fs.readdirSync(accountsDir)) {
      const meta = readFrontmatter(path.join(accountsDir, id, "_account.md"));
      const wechatAlias = meta.wechat_alias || id;
      if (id === alias || wechatAlias === alias || wechatAlias.toUpperCase() === alias.toUpperCase()) {
        return { name: meta.name || id, author: meta.wechat_author || "" };
      }
    }
  }
  return { name: alias, author: "" };
}

function resolveCredentials(alias: string | undefined, startDirs: string[]): AccountConfig {
  const merged = loadCredentialEnv();

  // 指定了 alias：只认这个号的凭证
  if (alias) {
    for (const prefix of prefixesFor(alias)) {
      const appId = merged[`${prefix}APP_ID`];
      const appSecret = merged[`${prefix}APP_SECRET`];
      if (appId && appSecret) {
        const info = lookupAccountInfo(alias, startDirs);
        return { alias, appId, appSecret, name: info.name, defaultAuthor: info.author };
      }
    }
  }

  // 没指定：取第一个同时有 APP_ID 和 APP_SECRET 的号
  if (!alias) {
    for (const key of Object.keys(merged).sort()) {
      const m = key.match(/^WECHAT_(.+)_APP_ID$/);
      if (!m) continue;
      const a = m[1];
      const appSecret = merged[`WECHAT_${a}_APP_SECRET`];
      if (merged[key] && appSecret) {
        const info = lookupAccountInfo(a, startDirs);
        return { alias: a, appId: merged[key], appSecret, name: info.name, defaultAuthor: info.author };
      }
    }
  }

  // 最后尝试单账号的通用变量
  const appId = merged["WECHAT_APP_ID"];
  const appSecret = merged["WECHAT_APP_SECRET"];
  if (appId && appSecret) {
    const info = alias ? lookupAccountInfo(alias, startDirs) : { name: "default", author: "" };
    return { alias: alias || "default", appId, appSecret, name: info.name, defaultAuthor: info.author };
  }

  const varName = alias ? `WECHAT_${alias.toUpperCase()}_APP_ID / WECHAT_${alias.toUpperCase()}_APP_SECRET` : "WECHAT_{ALIAS}_APP_ID / WECHAT_{ALIAS}_APP_SECRET";
  throw new Error(
    `未找到${alias ? ` ${alias} 的` : ""}公众号凭证（${varName}）。\n` +
    `请在工作台的 设置 → 账号 里填 AppID 和 AppSecret；或者在 设置 → 我 里启用公众号发布中转（不用 AppSecret）。\n` +
    `（不用工作台时，也可以设成环境变量，或写进 ${path.join(secretsDir(), "wechat.env")}）`
  );
}

// ─── 发布中转 ───

function relayConfig(env: Record<string, string>): { url: string; token: string } | null {
  const url = (env.WECHAT_RELAY_URL || "").trim().replace(/\/+$/, "");
  const token = (env.WECHAT_RELAY_TOKEN || "").trim();
  return url && token ? { url, token } : null;
}

const MIME_BY_EXT: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".bmp": "image/bmp" };

// 正文里的 base64 和本地图片换成 relay-img://N，文件一起打包发给中转；超 1MB 的先在本机压一下（压不了就交给服务器压）
async function relayPublish(opts: {
  relay: { url: string; token: string };
  alias: string;
  title: string;
  author: string;
  digest: string;
  content: string;
  baseDir: string;
  cover?: string;
}): Promise<void> {
  const form = new FormData();
  let content = opts.content;
  let n = 0;
  const attach = async (buffer: Buffer, filename: string, mime: string): Promise<string> => {
    const key = String(++n);
    let buf = buffer, name = filename, type = mime;
    if (buf.length > MAX_BODY_IMAGE_SIZE && /\.(png|jpe?g)$/i.test(name)) {
      const c = await compressImage(buf, path.extname(name).toLowerCase());
      if (c.buffer.length < buf.length) { buf = c.buffer; name = name.replace(/\.[^.]+$/, ".jpg"); type = c.contentType; }
    }
    form.append(`img_${key}`, new Blob([buf], { type }), name);
    return `relay-img://${key}`;
  };

  // base64
  const b64 = extractBase64Images(content);
  for (let i = 0; i < b64.length; i++) {
    const img = b64[i]!;
    const ref = await attach(Buffer.from(img.data, "base64"), `inline-${i + 1}${img.ext}`, img.mimeType);
    content = content.replace(`data:${img.mimeType};base64,${img.data}`, ref);
  }

  // 本地文件
  const seen = new Map<string, string>();
  const localImgRegex = /<img[^>]*\ssrc="(?!https?:\/\/|data:|relay-img:)([^"]+)"[^>]*>/g;
  const tags = [...content.matchAll(localImgRegex)].map((m) => ({ fullTag: m[0]!, src: m[1]! }));
  for (const { fullTag, src } of tags) {
    const imagePath = path.resolve(opts.baseDir, decodeURI(src));
    if (!fs.existsSync(imagePath)) { console.error(`[upload] 本地图片不存在，跳过: ${imagePath}`); continue; }
    let ref = seen.get(imagePath);
    if (!ref) {
      const ext = path.extname(imagePath).toLowerCase();
      ref = await attach(fs.readFileSync(imagePath), path.basename(imagePath), MIME_BY_EXT[ext] || "image/png");
      seen.set(imagePath, ref);
    }
    content = content.replace(fullTag, fullTag.replace(`src="${src}"`, `src="${ref}"`));
  }

  if (opts.cover) {
    const coverPath = path.resolve(opts.cover);
    if (!fs.existsSync(coverPath)) throw new Error(`封面图不存在: ${coverPath}`);
    const ext = path.extname(coverPath).toLowerCase();
    form.append("cover", new Blob([fs.readFileSync(coverPath)], { type: MIME_BY_EXT[ext] || "image/png" }), path.basename(coverPath));
  } else if (n === 0) {
    throw new Error("无封面图。请通过 --cover 指定，或确保正文中有图片");
  }

  form.append("account", opts.alias);
  form.append("title", opts.title);
  form.append("content", content);
  if (opts.author) form.append("author", opts.author);
  if (opts.digest) form.append("digest", opts.digest);

  console.error(`[upload] 走发布中转 ${opts.relay.url}，${n} 张图一起上传...`);
  let res: Response;
  try {
    res = await fetch(`${opts.relay.url}/v1/drafts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.relay.token}` },
      body: form,
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
  } catch (err) {
    const e = err as { cause?: { code?: string }; message?: string };
    throw new Error(`连不上发布中转 ${opts.relay.url}：${e.cause?.code || e.message}。检查网络，或在工作台 设置 → 我 → 公众号发布中转 里核对地址`);
  }
  const data = (await res.json().catch(() => ({ success: false, error: `中转返回的不是 JSON（HTTP ${res.status}）` }))) as Record<string, any>;
  for (const w of data.warnings || []) console.error(`[upload] ⚠️ ${w}`);
  if (!data.success) {
    throw new Error(`${data.error || `中转报错 HTTP ${res.status}`}${data.hint ? `\n→ ${data.hint}` : ""}`);
  }
  console.log(JSON.stringify({ success: true, media_id: data.media_id, title: data.title, account: data.account, via: "relay" }, null, 2));
  console.error(`[upload] 草稿创建成功（${data.account_name || data.account}）! media_id: ${data.media_id}`);
}

// ─── 微信 API ───

async function fetchAccessToken(appId: string, appSecret: string): Promise<string> {
  const url = `${TOKEN_URL}?grant_type=client_credential&appid=${appId}&secret=${appSecret}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`获取 access_token 失败: HTTP ${res.status}`);
  const data = (await res.json()) as AccessTokenResponse;
  if (data.errcode) throw new Error(`access_token 错误 ${data.errcode}: ${data.errmsg}`);
  if (!data.access_token) throw new Error("响应中无 access_token");
  return data.access_token;
}

async function uploadImageBuffer(
  buffer: Buffer,
  filename: string,
  contentType: string,
  accessToken: string,
  type: "body" | "material"
): Promise<UploadResponse> {
  const boundary = `----FormBoundary${Date.now().toString(16)}`;
  const header = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="media"; filename="${filename}"`,
    `Content-Type: ${contentType}`,
    "",
    "",
  ].join("\r\n");
  const footer = `\r\n--${boundary}--\r\n`;

  const body = Buffer.concat([
    Buffer.from(header, "utf-8"),
    buffer,
    Buffer.from(footer, "utf-8"),
  ]);

  const uploadUrl = type === "body" ? UPLOAD_BODY_IMG_URL : UPLOAD_MATERIAL_URL;
  const res = await fetch(`${uploadUrl}?type=image&access_token=${accessToken}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` },
    body,
  });

  const data = (await res.json()) as UploadResponse;
  if (data.errcode && data.errcode !== 0) {
    throw new Error(`图片上传失败 ${data.errcode}: ${data.errmsg}`);
  }
  return data;
}

async function uploadLocalImage(
  imagePath: string,
  accessToken: string,
  type: "body" | "material"
): Promise<UploadResponse> {
  if (!fs.existsSync(imagePath)) throw new Error(`图片不存在: ${imagePath}`);
  const buffer = fs.readFileSync(imagePath);
  const ext = path.extname(imagePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
  };
  const contentType = mimeMap[ext] || "image/png";
  const filename = path.basename(imagePath);

  // body 图限制 1MB，超过则压缩（降分辨率为 JPEG）
  if (type === "body" && buffer.length > MAX_BODY_IMAGE_SIZE) {
    console.error(`[upload] 图片 ${filename} 超过 1MB (${(buffer.length / 1024 / 1024).toFixed(2)}MB)，尝试压缩...`);
    const compressed = await compressImage(buffer, ext);
    return uploadImageBuffer(compressed.buffer, compressed.filename, compressed.contentType, accessToken, type);
  }

  return uploadImageBuffer(buffer, filename, contentType, accessToken, type);
}

// 把图片转成 JPEG 并缩到最大宽度：macOS 用 sips，Windows 用 PowerShell + System.Drawing，Linux 用 ImageMagick
function convertToJpeg(input: string, output: string, maxWidth: number, quality: number): boolean {
  try { fs.unlinkSync(output); } catch {}
  if (process.platform === "darwin") {
    // 必须显式传 -s format jpeg，否则 PNG 输入不会被转码为 JPEG
    spawnSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", String(quality), "--resampleWidth", String(maxWidth), input, "--out", output], { stdio: "pipe" });
  } else if (process.platform === "win32") {
    const ps = [
      "Add-Type -AssemblyName System.Drawing",
      "$img=[System.Drawing.Image]::FromFile($env:CW_IMG_IN)",
      "$w=[Math]::Min([int]$env:CW_IMG_W,$img.Width); $h=[int]($img.Height*$w/$img.Width)",
      "$bmp=New-Object System.Drawing.Bitmap $w,$h",
      "$g=[System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::White)",
      "$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic",
      "$g.DrawImage($img,0,0,$w,$h)",
      "$codec=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }",
      "$ep=New-Object System.Drawing.Imaging.EncoderParameters 1",
      "$ep.Param[0]=New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality),([long]$env:CW_IMG_Q)",
      "$bmp.Save($env:CW_IMG_OUT,$codec,$ep); $g.Dispose(); $bmp.Dispose(); $img.Dispose()",
    ].join("; ");
    spawnSync("powershell.exe", ["-NoProfile", "-Command", ps], {
      stdio: "pipe",
      env: { ...process.env, CW_IMG_IN: input, CW_IMG_OUT: output, CW_IMG_W: String(maxWidth), CW_IMG_Q: String(quality) },
    });
  } else {
    for (const cmd of ["magick", "convert"]) {
      const r = spawnSync(cmd, [input, "-resize", `${maxWidth}x>`, "-quality", String(quality), output], { stdio: "pipe" });
      if (!r.error && fs.existsSync(output)) break;
    }
  }
  return fs.existsSync(output);
}

async function compressImage(
  buffer: Buffer,
  ext: string
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  // 正文图片接口限 1MB：先按 1600 宽、质量 82 转 JPEG，还超就按 1024 宽、质量 70 再转一次
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpInput = path.join(os.tmpdir(), `wechat-compress-${stamp}${ext}`);
  const tmpOutput = path.join(os.tmpdir(), `wechat-compress-${stamp}.jpg`);
  try {
    fs.writeFileSync(tmpInput, buffer);
    for (const [width, quality] of [[1600, 82], [1024, 70]] as const) {
      if (!convertToJpeg(tmpInput, tmpOutput, width, quality)) continue;
      const compressed = fs.readFileSync(tmpOutput);
      if (compressed.length <= MAX_BODY_IMAGE_SIZE || width === 1024) {
        return { buffer: compressed, filename: `compressed.jpg`, contentType: "image/jpeg" };
      }
    }
  } catch {
    // 落到下面的原图上传
  } finally {
    try { fs.unlinkSync(tmpInput); } catch {}
    try { fs.unlinkSync(tmpOutput); } catch {}
  }

  // 压缩工具都不可用：原样返回（让微信接口报错）
  console.error("[upload] 压缩失败，尝试原图上传（macOS 需要 sips，Windows 需要 PowerShell，Linux 需要 ImageMagick）");
  return { buffer, filename: `image${ext}`, contentType: "image/png" };
}

// ─── HTML 处理 ───

function extractBodyContent(html: string): string {
  // 提取 <body> 内的内容（我们的绿色主题容器）
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1]!.trim() : html;

  // 微信后台 ProseMirror 编辑器安全兜底检查与修复：
  // 1. 禁止 <div> / <figure> / <figcaption>（ProseMirror 会剥离 <div> 及其全部内联样式，降级成裸 <p>）
  if (/<\/?(div|figure|figcaption)(\s|>|\/)/i.test(body)) {
    console.error("[upload] ⚠️ 检测到 <div>/<figure>/<figcaption> 标签，自动替换为 <section> 以防微信 ProseMirror 剥离内联样式");
    body = body
      .replace(/<div(\s|>)/gi, "<section$1")
      .replace(/<\/div>/gi, "</section>")
      .replace(/<figure(\s|>)/gi, "<section$1")
      .replace(/<\/figure>/gi, "</section>")
      .replace(/<figcaption(\s|>)/gi, "<section$1")
      .replace(/<\/figcaption>/gi, "</section>");
  }
  // 2. 替换微信不支持的逻辑对齐属性 text-align:start/end
  body = body
    .replace(/text-align:\s*start/gi, "text-align:left")
    .replace(/text-align:\s*end/gi, "text-align:right");

  // 3. 告警容易被 ProseMirror 破坏的样式或空标签
  if (/display:\s*flex/i.test(body)) {
    console.error("[upload] ⚠️ 警告: HTML 包含 display:flex，微信后台编辑器会将其拆成多行 <p>，建议改用相邻 <section style=\"display:inline-block;vertical-align:middle;\">");
  }
  if (/position:\s*absolute/i.test(body)) {
    console.error("[upload] ⚠️ 警告: HTML 包含 position:absolute，微信后台编辑器会剥离定位属性，建议改用 inline-block 左右分栏");
  }
  if (/<span[^>]*>\s*<\/span>/i.test(body)) {
    console.error("[upload] ⚠️ 警告: HTML 包含空 <span></span> 标签（如纯 CSS 圆点），微信后台编辑器会直接删除空 span，建议填入 ● 等可见字符");
  }

  return body;
}

function extractTitle(html: string): string {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match) return h1Match[1]!.replace(/<[^>]+>/g, "").trim();
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch) return titleMatch[1]!.trim();
  return "";
}

interface Base64Image {
  fullMatch: string;
  mimeType: string;
  data: string;
  ext: string;
}

function extractBase64Images(html: string): Base64Image[] {
  const regex = /src="data:(image\/(png|jpeg|jpg|gif));base64,([^"]+)"/g;
  const results: Base64Image[] = [];
  let match;
  while ((match = regex.exec(html)) !== null) {
    results.push({
      fullMatch: match[0]!,
      mimeType: match[1]!,
      data: match[3]!,
      ext: match[2]! === "png" ? ".png" : ".jpg",
    });
  }
  return results;
}

async function processHtmlImages(
  html: string,
  accessToken: string,
  baseDir: string
): Promise<{ html: string; firstMaterialMediaId: string }> {
  let result = html;
  let firstMaterialMediaId = "";
  const uploadCache = new Map<string, string>();

  // 1. 处理 base64 内嵌图片
  const base64Images = extractBase64Images(result);
  console.error(`[upload] 发现 ${base64Images.length} 张 base64 内嵌图片`);

  for (let i = 0; i < base64Images.length; i++) {
    const img = base64Images[i]!;
    const buffer = Buffer.from(img.data, "base64");
    const filename = `inline-${i + 1}${img.ext}`;

    console.error(`[upload] 上传 base64 图片 ${filename} (${(buffer.length / 1024).toFixed(0)}KB)`);

    try {
      // 如果超 1MB，先压缩
      let uploadBuffer = buffer;
      let uploadFilename = filename;
      let uploadMime = img.mimeType;

      if (buffer.length > MAX_BODY_IMAGE_SIZE) {
        const compressed = await compressImage(buffer, img.ext);
        uploadBuffer = compressed.buffer;
        uploadFilename = compressed.filename;
        uploadMime = compressed.contentType;
      }

      // 上传 body 图（获取 URL）
      const bodyResp = await uploadImageBuffer(uploadBuffer, uploadFilename, uploadMime, accessToken, "body");
      const httpsUrl = bodyResp.url?.replace(/^http:\/\//i, "https://") || "";

      if (httpsUrl) {
        result = result.replace(
          `data:${img.mimeType};base64,${img.data}`,
          httpsUrl
        );
      }

      // 第一张图也上传为 material（用作封面）
      if (!firstMaterialMediaId) {
        const materialResp = await uploadImageBuffer(uploadBuffer, uploadFilename, uploadMime, accessToken, "material");
        firstMaterialMediaId = materialResp.media_id;
      }
    } catch (err) {
      console.error(`[upload] 图片 ${filename} 上传失败:`, err);
    }
  }

  // 2. 处理本地文件路径的图片（src="assets/xxx.png" 等）
  const localImgRegex = /<img[^>]*\ssrc="(?!https?:\/\/|data:)([^"]+)"[^>]*>/g;
  let localMatch;
  const localMatches: { fullTag: string; src: string }[] = [];
  while ((localMatch = localImgRegex.exec(result)) !== null) {
    localMatches.push({ fullTag: localMatch[0]!, src: localMatch[1]! });
  }

  for (const { fullTag, src } of localMatches) {
    const imagePath = path.resolve(baseDir, src);
    if (!fs.existsSync(imagePath)) {
      console.error(`[upload] 本地图片不存在，跳过: ${imagePath}`);
      continue;
    }

    const cached = uploadCache.get(imagePath);
    if (cached) {
      result = result.replace(fullTag, fullTag.replace(`src="${src}"`, `src="${cached}"`));
      continue;
    }

    console.error(`[upload] 上传本地图片: ${src}`);
    try {
      const bodyResp = await uploadLocalImage(imagePath, accessToken, "body");
      const httpsUrl = bodyResp.url?.replace(/^http:\/\//i, "https://") || "";
      if (httpsUrl) {
        uploadCache.set(imagePath, httpsUrl);
        result = result.replace(fullTag, fullTag.replace(`src="${src}"`, `src="${httpsUrl}"`));
      }

      if (!firstMaterialMediaId) {
        const materialResp = await uploadLocalImage(imagePath, accessToken, "material");
        firstMaterialMediaId = materialResp.media_id;
      }
    } catch (err) {
      console.error(`[upload] 本地图片上传失败: ${src}`, err);
    }
  }

  return { html: result, firstMaterialMediaId };
}

async function publishToDraft(
  title: string,
  content: string,
  thumbMediaId: string,
  accessToken: string,
  author?: string,
  digest?: string
): Promise<PublishResponse> {
  const article: Record<string, unknown> = {
    article_type: "news",
    title,
    content,
    thumb_media_id: thumbMediaId,
    need_open_comment: 1,
    only_fans_can_comment: 0,
  };
  if (author) article.author = author;
  if (digest) article.digest = digest;

  const res = await fetch(`${DRAFT_URL}?access_token=${accessToken}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ articles: [article] }),
  });

  const data = (await res.json()) as PublishResponse;
  if (data.errcode && data.errcode !== 0) {
    throw new Error(`草稿创建失败 ${data.errcode}: ${data.errmsg}`);
  }
  return data;
}

// ─── CLI ───

function printUsage(): never {
  console.log(`bggg-creator-html2wechat — 微信公众号草稿上传

用法:
  bun upload.ts <file.html> [选项]

选项:
  --account <alias>   目标账号（账号 _account.md 的 wechat_alias，凭证变量名 WECHAT_{ALIAS}_APP_ID）
  --title <text>      文章标题（默认从 HTML 提取）
  --author <name>     作者名（默认读账号 _account.md 的 wechat_author）
  --summary <text>    文章摘要（128 字内）
  --cover <path>      封面图路径（默认用正文第一张图）
  --dry-run           仅解析，不上传
  --direct            配了发布中转也强制本机直连（要 AppSecret 和 IP 白名单）
  --help              显示帮助
`);
  process.exit(0);
}

function parseArgs(argv: string[]): CliArgs {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    printUsage();
  }

  const args: CliArgs = { htmlPath: "", dryRun: false, direct: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--account" && argv[i + 1]) {
      args.account = argv[++i];
    } else if (arg === "--title" && argv[i + 1]) {
      args.title = argv[++i];
    } else if (arg === "--author" && argv[i + 1]) {
      args.author = argv[++i];
    } else if (arg === "--summary" && argv[i + 1]) {
      args.summary = argv[++i];
    } else if (arg === "--cover" && argv[i + 1]) {
      args.cover = argv[++i];
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--direct") {
      args.direct = true;
    } else if (!arg.startsWith("-")) {
      args.htmlPath = arg;
    }
  }

  if (!args.htmlPath) {
    console.error("错误: 请提供 HTML 文件路径");
    process.exit(1);
  }

  return args;
}

// ─── 主流程 ───

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const htmlPath = path.resolve(args.htmlPath);
  if (!fs.existsSync(htmlPath)) {
    console.error(`错误: 文件不存在: ${htmlPath}`);
    process.exit(1);
  }

  const baseDir = path.dirname(htmlPath);
  const rawHtml = fs.readFileSync(htmlPath, "utf-8");

  // 提取标题
  let title = args.title || extractTitle(rawHtml);
  if (!title) {
    console.error("错误: 未找到标题，请通过 --title 指定");
    process.exit(1);
  }

  // 配了发布中转：不用本机凭证，交给中转服务器
  const relay = args.direct ? null : relayConfig(loadCredentialEnv());
  if (relay) {
    if (!args.account) {
      console.error("错误: 走发布中转时要用 --account 指定公众号 alias");
      process.exit(1);
    }
    const info = lookupAccountInfo(args.account, [process.cwd(), baseDir]);
    let relayDigest = args.summary || "";
    if (relayDigest.length > 120) relayDigest = relayDigest.slice(0, 117) + "...";
    const relayContent = extractBodyContent(rawHtml);
    console.error(`[upload] 标题: ${title}`);
    console.error(`[upload] 账号: ${info.name} (${args.account})`);
    if (args.dryRun) {
      console.log(JSON.stringify({ title, author: args.author || info.author, account: args.account, via: "relay", relay: relay.url, htmlPath, contentLength: relayContent.length, base64ImageCount: extractBase64Images(rawHtml).length }, null, 2));
      return;
    }
    await relayPublish({ relay, alias: args.account, title, author: args.author || info.author, digest: relayDigest, content: relayContent, baseDir, cover: args.cover });
    return;
  }

  // 解析凭证
  const account = resolveCredentials(args.account, [process.cwd(), baseDir]);
  const author = args.author || account.defaultAuthor;

  // 处理摘要长度
  let digest = args.summary || "";
  if (digest && digest.length > 120) {
    digest = digest.slice(0, 117) + "...";
  }

  console.error(`[upload] 标题: ${title}`);
  console.error(`[upload] 账号: ${account.name} (${account.alias})`);
  if (author) console.error(`[upload] 作者: ${author}`);
  console.error(`[upload] HTML: ${htmlPath} (${(rawHtml.length / 1024).toFixed(0)}KB)`);

  // 提取 body 内容
  let content = extractBodyContent(rawHtml);

  if (args.dryRun) {
    console.log(JSON.stringify({
      title,
      author,
      digest: digest || undefined,
      account: account.alias,
      htmlPath,
      contentLength: content.length,
      base64ImageCount: extractBase64Images(rawHtml).length,
    }, null, 2));
    return;
  }

  // 获取 access_token
  console.error("[upload] 获取 access_token...");
  const accessToken = await fetchAccessToken(account.appId, account.appSecret);
  console.error("[upload] access_token 获取成功");

  // 上传图片并替换 HTML 中的引用
  console.error("[upload] 上传正文图片...");
  const { html: processedContent, firstMaterialMediaId } = await processHtmlImages(content, accessToken, baseDir);
  content = processedContent;

  // 封面图
  let thumbMediaId = "";
  if (args.cover) {
    const coverPath = path.resolve(args.cover);
    console.error(`[upload] 上传封面图: ${coverPath}`);
    const coverResp = await uploadLocalImage(coverPath, accessToken, "material");
    thumbMediaId = coverResp.media_id;
  } else if (firstMaterialMediaId) {
    thumbMediaId = firstMaterialMediaId;
    console.error("[upload] 使用正文第一张图作为封面");
  }

  if (!thumbMediaId) {
    console.error("错误: 无封面图。请通过 --cover 指定，或确保正文中有图片");
    process.exit(1);
  }

  // 发布草稿
  console.error("[upload] 创建草稿...");
  const result = await publishToDraft(title, content, thumbMediaId, accessToken, author, digest);

  console.log(JSON.stringify({
    success: true,
    media_id: result.media_id,
    title,
    account: account.alias,
  }, null, 2));

  console.error(`[upload] 草稿创建成功! media_id: ${result.media_id}`);
}

await main().catch((err) => {
  console.error(`错误: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
