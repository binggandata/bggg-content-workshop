// 字数统计：照公众号后台编辑器的口径算。纯函数，页面和服务端共用，有测试。
//
// 公众号后台没有公开规则。能确认的：标点算字（原创 300 字的门槛才不算标点），英文字母和数字按个数算、不按单词。
// 默认口径 wechat：汉字、字母、数字、标点、emoji 各算 1，空格和换行不算。
// 不确定的地方做成几个候选口径，作者在页面上填一次后台显示的字数，自动挑出对得上的那个，存成团队设置。

export const RULES = {
  wechat: { label: "字符（不含空格换行）", desc: "汉字、字母、数字、标点各算 1，空格和换行不算" },
  wechat_space: { label: "字符（含空格）", desc: "再加上空格" },
  wechat_newline: { label: "字符（含换行）", desc: "再加上每个换行" },
  wechat_all: { label: "字符（含空格和换行）", desc: "所有字符都算" },
  word: { label: "中文按字、英文按词", desc: "和 Word 一样：一个英文单词或一串数字算 1" },
  no_punct: { label: "不含标点", desc: "原创声明 300 字门槛的口径" },
};

const CJK = /[㐀-鿿豈-﫿\u{20000}-\u{2fa1f}]/u;
const PUNCT = /[\p{P}\p{S}]/u;
const EMOJI = /\p{Extended_Pictographic}/u;

export const isCaption = (alt) => { const a = String(alt || "").trim(); return !!a && !/^\d+(x\d+)?$/.test(a) && !/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(a) && !/^(image|img|图片|图)$/i.test(a); };

function decode(s) {
  return s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
}

// 公众号 HTML（排版好的那份）→ 读者看到的文字；块级元素之间算一个换行
export function htmlText(html) {
  let t = String(html || "");
  const body = t.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  if (body) t = body[1];
  t = t.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|head|title|svg)[\s\S]*?<\/\1>/gi, "");
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|section|h[1-6]|li|blockquote|pre|tr|figcaption|figure)>/gi, "\n");
  t = t.replace(/<[^>]+>/g, "");
  return decode(t).replace(/[ \t ]*\n[ \t ]*/g, "\n").replace(/\n{2,}/g, "\n").trim();
}

// Markdown → 读者看到的文字：去掉 frontmatter、格式符号、图片、链接地址；代码块里的字照算（读者看得到）
export function markdownText(md) {
  let t = String(md || "").replace(/^﻿/, "");
  t = t.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, "");
  // 代码块和行内代码里的字原样保留（读者看得到，后台也算），不参与下面的去格式
  const code = [];
  t = t.replace(/^[ \t]*(```|~~~)[^\n]*\n([\s\S]*?)\n?^[ \t]*\1[ \t]*$/gm, (_, f, body) => { code.push(body); return `\u0000${code.length - 1}\u0000`; });
  t = t.replace(/`([^`\n]+)`/g, (_, x) => { code.push(x); return `\u0000${code.length - 1}\u0000`; });
  t = t.replace(/<!--[\s\S]*?-->/g, "").replace(/%%[\s\S]*?%%/g, "");
  // 图片不算字；图注（![图注](图片) 里的文字）算——公众号排版会把它放在图片下面，后台也会数
  t = t.replace(/!\[\[[^\]]*\]\]/g, "").replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => (isCaption(alt) ? `\n${alt}\n` : ""));
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1");
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\[\^[^\]]*\]:?/g, "");
  t = t.replace(/<[^>]+>/g, "");
  t = t.replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/^\s*>\s?/gm, "");
  t = t.replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, "");
  t = t.replace(/^\s*([-*_]\s*){3,}$/gm, "");
  t = t.replace(/^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-*:?\s*$/gm, "").replace(/\|/g, " ");
  t = t.replace(/(\*\*|__|~~|==)/g, "").replace(/(^|[^\\*])\*(?!\s)([^*\n]+?)\*/g, "$1$2");
  t = decode(t).replace(/[ \t]{2,}/g, " ");
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => code[i]);
  return t.replace(/[ \t]*\n[ \t]*/g, "\n").replace(/\n{2,}/g, "\n").trim();
}

// 一段文字按各口径分别算一遍
export function countText(text) {
  const t = String(text || "");
  let cjk = 0, latin = 0, digit = 0, punct = 0, emoji = 0, space = 0, newline = 0, other = 0;
  for (const ch of t) {
    if (ch === "\n") newline++;
    else if (/\s/.test(ch)) space++;
    else if (CJK.test(ch)) cjk++;
    else if (/[A-Za-z]/.test(ch)) latin++;
    else if (/[0-9]/.test(ch)) digit++;
    else if (EMOJI.test(ch)) emoji++;
    else if (PUNCT.test(ch)) punct++;
    else if (ch === "‍" || ch === "️") continue;
    else other++;
  }
  const words = (t.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length;
  const nums = (t.match(/\d+(?:[.,]\d+)*/g) || []).length;
  const chars = cjk + latin + digit + punct + emoji + other;
  return {
    cjk, latin, digit, punct, emoji, space, newline, words, nums,
    rules: {
      wechat: chars,
      wechat_space: chars + space,
      wechat_newline: chars + newline,
      wechat_all: chars + space + newline,
      word: cjk + punct + emoji + other + words + nums,
      no_punct: cjk + latin + digit + other,
    },
  };
}

// 统计一个文件：html 走 htmlText，其余当 Markdown
export function countDoc(content, { html = false, rule = "wechat" } = {}) {
  const text = html ? htmlText(content) : markdownText(content);
  const c = countText(text);
  const r = RULES[rule] ? rule : "wechat";
  return { ...c, rule: r, total: c.rules[r], form: c.rules[r] >= 2500 ? "长文" : "短文" };
}

// 校准：后台显示 n 字，看哪个口径对得上（完全一样优先，其次差 1% 以内）
export function calibrate(counts, n) {
  const target = Number(n);
  if (!target) return null;
  const list = Object.entries(counts.rules).map(([k, v]) => ({ rule: k, value: v, diff: Math.abs(v - target) }));
  list.sort((a, b) => a.diff - b.diff);
  const best = list[0];
  return { ...best, exact: best.diff === 0, close: best.diff <= Math.max(2, target * 0.01), list };
}
