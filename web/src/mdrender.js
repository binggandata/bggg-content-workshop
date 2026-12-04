// Obsidian 风格的 Markdown 渲染：属性（frontmatter）、![[嵌入]]、[[双链]]、==高亮==、callout、#标签、%%注释%%、相对路径图片
import { Marked } from "marked";
import YAML from "yaml";
import { rawUrl } from "./api";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// 图注：![图注](图片) 里的文字。纯数字（宽度）、文件名、空的不算
export const isCaption = (alt) => { const a = String(alt || "").trim(); return !!a && !/^\d+(x\d+)?$/.test(a) && !/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(a) && !/^(image|img|图片|图)$/i.test(a); };
export const isImage = (p) => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(String(p || ""));
export const isVideo = (p) => /\.(mp4|mov|webm|m4v)$/i.test(String(p || "").split(/[?#]/)[0]);
export const isAudio = (p) => /\.(mp3|m4a|wav|ogg|aac)$/i.test(String(p || "").split(/[?#]/)[0]);

// frontmatter：只认文件开头的 --- ... ---
export function splitFm(text) {
  const t = String(text ?? "");
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { raw: null, body: t, data: null };
  let data = null;
  try { data = YAML.parse(m[1]) ?? {}; } catch { data = null; }
  return { raw: m[1], body: t.slice(m[0].length), data };
}
export const joinFm = (raw, body) => (raw == null ? body : `---\n${raw}\n---\n${body}`);
export const fmLines = (raw) => (raw == null ? 0 : raw.split("\n").length + 2);
export const yamlOf = (obj) => YAML.stringify(obj, { lineWidth: 0 }).trimEnd();

// 要按文件名解析的名字
export function linkNames(body) {
  const out = new Set();
  for (const m of String(body || "").matchAll(/!?\[\[([^\]|#]+)/g)) out.add(m[1].trim());
  return [...out];
}

const dirOf = (p) => String(p || "").split("/").slice(0, -1).join("/");
function norm(p) {
  const out = [];
  for (const seg of p.split("/")) { if (seg === "..") out.pop(); else if (seg && seg !== ".") out.push(seg); }
  return out.join("/");
}

// 媒体地址：外链原样，相对路径按文件所在目录解析到库里
const mediaSrc = (src, dir) => (/^(https?:|data:|\/raw\/)/.test(src) ? src : rawUrl(norm(`${dir}/${(() => { try { return decodeURIComponent(src); } catch { return src; } })()}`)));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return m ? m[1] ?? m[2] ?? m[3] : null; };
const flag = (tag, name) => new RegExp(`\\s${name}(?=[\\s>/=])`, "i").test(tag);
// 只放行 <video>/<audio> 的安全属性，其余 HTML 照旧转义
function mediaTag(kind, open, inner, dir) {
  const src = attr(open, "src") || attr(inner || "", "src");
  if (!src) return null;
  const w = attr(open, "width"), poster = attr(open, "poster");
  const bits = [`src="${esc(mediaSrc(src, dir))}"`, "controls", 'preload="metadata"'];
  if (kind === "video") bits.push("playsinline");
  if (w && /^\d+%?$/.test(w)) bits.push(`width="${w}"`);
  if (poster) bits.push(`poster="${esc(mediaSrc(poster, dir))}"`);
  for (const f of ["loop", "muted"]) if (flag(open, f)) bits.push(f);
  return `<${kind} class="ob-media ob-${kind}" ${bits.join(" ")}></${kind}>`;
}

const md = new Marked({ gfm: true, breaks: false });
md.use({ renderer: { html(t) { return esc(typeof t === "string" ? t : t.text || ""); } } });

// path：这个文件在库里的路径（解析相对图片）；resolved：{ 名字: 库内路径 }
export function renderObsidian(body, { path = "", resolved = {} } = {}) {
  const dir = dirOf(path);
  const keep = [], inj = [];
  const put = (h) => { inj.push(h); return `\u0001${inj.length - 1}\u0001`; };
  // 代码先收起来，里面的语法不处理
  let t = String(body || "").replace(/```[\s\S]*?```|`[^`\n]+`/g, (m) => { keep.push(m); return `\u0000${keep.length - 1}\u0000`; });
  t = t.replace(/%%[\s\S]*?%%/g, "");
  t = t.replace(/<(video|audio)\b([^>]*)>(?:([\s\S]*?)<\/\1\s*>)?/gi, (m, kind, a, inner) => { const h = mediaTag(kind.toLowerCase(), ` ${a}`, inner, dir); return h ? put(h) : m; });
  // ![说明](xx.mp4) 也当视频
  t = t.replace(/!\[([^\]]*)\]\(<?([^)\s>]+\.(?:mp4|mov|webm|m4v|mp3|m4a|wav|ogg|aac))>?(?:\s+"[^"]*")?\)/gi, (_, alt, src) => put(`${mediaTag(isAudio(src) ? "audio" : "video", ` src="${src}"`, "", dir)}${isCaption(alt) ? `<span class="ob-cap">${esc(alt)}</span>` : ""}`));
  t = t.replace(/!\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, name, opt) => {
    const p = resolved[name.trim()];
    if (!p) return put(`<span class="ob-missing" title="库里没找到">${esc(name)}</span>`);
    if (isVideo(p) || isAudio(p)) return put(mediaTag(isVideo(p) ? "video" : "audio", ` src="${rawUrl(p)}"`, "", dir));
    if (isImage(p)) { const w = opt && /^\d+(x\d+)?$/.test(opt.trim()) ? ` width="${opt.split("x")[0]}"` : ""; return put(`<img src="${rawUrl(p)}"${w} alt="${esc(name)}">`); }
    return put(`<a class="ob-link ob-embed" data-path="${esc(p)}">${esc(name)}</a>`);
  });
  t = t.replace(/\[\[([^\]|#]+)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g, (_, name, sec, alias) => {
    const p = resolved[name.trim()];
    return put(`<a class="ob-link${p ? "" : " ob-missing"}"${p ? ` data-path="${esc(p)}"` : ""} title="${esc(p || "库里没找到")}">${esc(alias || name)}${sec && !alias ? ` › ${esc(sec)}` : ""}</a>`);
  });
  t = t.replace(/==([^=\n]+)==/g, (_, x) => put(`<mark>${esc(x)}</mark>`));
  t = t.replace(/(^|[\s(（，。、])#([\p{L}\p{N}_/-]+)/gu, (m, pre, tag) => (/\p{L}/u.test(tag) ? `${pre}${put(`<span class="ob-tag">#${esc(tag)}</span>`)}` : m));
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[i]);
  let html = md.parse(t);
  html = html.replace(/\u0001(\d+)\u0001/g, (_, i) => inj[i]);
  // callout：> [!note] 标题
  html = html.replace(/<blockquote>\s*<p>\[!([\w-]+)\]([+-]?)[ \t]*([^\n<]*)(?:\n|<br>)?/g, (_, type, fold, title) =>
    `<blockquote class="callout callout-${esc(type.toLowerCase())}"><div class="callout-title">${esc(title || type)}</div><p>`);
  // 相对路径的图片和链接 → 库里的文件
  html = html.replace(/<img src="(?!https?:|data:|\/raw\/)([^"]+)"/g, (_, src) => `<img src="${rawUrl(norm(`${dir}/${decodeURIComponent(src)}`))}"`);
  // 有图注的图片：图片下面一行小字，和公众号排版出来的样子一样
  html = html.replace(/<img ([^>]*?)alt="([^"]*)"([^>]*)>/g, (m, a, alt, b) => (isCaption(alt) ? `<span class="ob-figure"><img ${a}alt="${alt}"${b}><span class="ob-cap">${alt}</span></span>` : m));
  html = html.replace(/<a href="(?!https?:|mailto:|#)([^"]+\.(?:md|html?|png|jpe?g|gif|webp|pdf|txt))"/gi, (_, href) => `<a class="ob-link" data-path="${esc(norm(`${dir}/${decodeURIComponent(href)}`))}"`);
  html = html.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noreferrer"');
  return html;
}

// 属性面板（阅读模式）
export function renderProps(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "";
  const keys = Object.keys(data);
  if (!keys.length) return "";
  const val = (v) => {
    if (Array.isArray(v)) return v.map((x) => `<span class="prop-chip">${esc(typeof x === "object" ? JSON.stringify(x) : x)}</span>`).join("");
    if (v && typeof v === "object") return `<code>${esc(JSON.stringify(v))}</code>`;
    if (typeof v === "boolean") return v ? "✓" : "✗";
    const s = String(v ?? "");
    if (/^https?:\/\//.test(s)) return `<a href="${esc(s)}" target="_blank" rel="noreferrer">${esc(s)}</a>`;
    return esc(s);
  };
  return `<div class="props"><div class="props-head">属性</div>${keys.map((k) => `<div class="prop"><span class="prop-k">${esc(k)}</span><span class="prop-v">${val(data[k])}</span></div>`).join("")}</div>`;
}
