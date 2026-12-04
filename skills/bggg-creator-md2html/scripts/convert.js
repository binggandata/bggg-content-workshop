#!/usr/bin/env node

/**
 * bggg-creator-md2html rich converter
 *
 * Markdown -> WeChat-friendly rich HTML.
 *
 * Design goals:
 * - inline styles only, no <style> / class / id
 * - avoid headings, ul/ol/li, blockquote, and other tags often stripped by WeChat
 * - keep the original CLI shape: node convert.js input.md [-o output.html]
 */

const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");

const theme = {
  bg: "#f5f7f4",
  paper: "#ffffff",
  text: "#303832",
  muted: "#7a837c",
  light: "#f3f8f1",
  pale: "#eef7eb",
  accent: "#57b560",
  accentDark: "#2f7d3b",
  ink: "#161a17",
  line: "#dfe8dd",
  warn: "#f6a23a",
  warnDark: "#ad6a13",
  warnBg: "#fff7e8",
  red: "#d14d3f",
  redBg: "#fff0ed",
  blue: "#2f6fbd",
  blueBg: "#eef5ff",
  font: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
};

const defaultKeywords = [
  "ChatGPT Ads",
  "ChatGPT",
  "Agent",
  "Soku.ai",
  "Soku",
  "Nexad",
  "Reddit",
  "Meta",
  "TikTok",
  "Google",
  "GA4",
  "CAPI",
  "PostHog",
  "Stripe",
  "CTR",
  "CPC",
  "CPA",
  "ROAS",
  "LTV",
  "ROI",
  "Campaign",
  "Context Hints",
];

function printUsage() {
  console.log(`bggg-creator-md2html rich converter

Usage:
  node convert.js <input.md> [options]

Options:
  -o <file>              Output HTML path
  --title <text>         Override title
  --eyebrow <text>       Hero eyebrow text
  --keywords <a,b,c>     Extra terms to green-highlight
  --no-base64            Keep local image paths instead of embedding base64
  --copy                 Copy body fragment to macOS clipboard
  --hero                 Render the top hero title block (disabled by default)
  --no-hero              Do not render the top hero block (default)
  --help                 Show help

Markdown enrichments:
  **text**               Green half-highlight
  ==text==               Amber half-highlight
  ***text***             Strong keypoint block
  ::: keypoint Title     Rich directive block
  ::: warning Title      Amber warning block
  ::: steps Title        Step cards
  ::: checklist Title    Checklist cards
`);
}

function parseArgs(argv) {
  const opts = {
    inputFile: "",
    outputFile: "",
    embedImages: true,
    copy: false,
    hero: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      printUsage();
      process.exit(0);
    } else if (arg === "-o" && argv[i + 1]) {
      opts.outputFile = argv[++i];
    } else if (arg === "--title" && argv[i + 1]) {
      opts.title = argv[++i];
    } else if (arg === "--eyebrow" && argv[i + 1]) {
      opts.eyebrow = argv[++i];
    } else if (arg === "--keywords" && argv[i + 1]) {
      opts.keywords = argv[++i];
    } else if (arg === "--no-base64") {
      opts.embedImages = false;
    } else if (arg === "--copy") {
      opts.copy = true;
    } else if (arg === "--hero") {
      opts.hero = true;
    } else if (arg === "--no-hero") {
      opts.hero = false;
    } else if (!arg.startsWith("-") && !opts.inputFile) {
      opts.inputFile = arg;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!opts.inputFile) {
    printUsage();
    process.exit(1);
  }

  if (!opts.outputFile) {
    opts.outputFile = opts.inputFile.replace(/\.md$/i, "-wechat.html");
  }

  return opts;
}

function stripWrappingQuotes(value) {
  let s = String(value ?? "").trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1);
  }
  return s.trim();
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { frontmatter: {}, body: raw };

  const frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) frontmatter[m[1]] = stripWrappingQuotes(m[2]);
  }

  return { frontmatter, body: raw.slice(match[0].length) };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseKeywordList(...values) {
  const out = [];
  for (const value of values) {
    if (!value) continue;
    const normalized = String(value).trim().replace(/^\[/, "").replace(/\]$/, "");
    for (const part of normalized.split(/[,，、]/)) {
      const item = stripWrappingQuotes(part);
      if (item) out.push(item);
    }
  }
  return [...new Set(out)];
}

function extractTitle(body) {
  const h1 = body.match(/^#\s+(.+)$/m);
  return h1 ? h1[1].trim() : "";
}

function toPlainText(markdown) {
  return String(markdown)
    .replace(/!\[[^\]]*]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)]\([^)]+\)/g, "$1")
    .replace(/[`*_>#=\-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHeadingLevels(markdown) {
  const lines = markdown.split("\n");
  let inCode = false;
  let minLevel = 6;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const match = line.match(/^(#{2,6})\s+/);
    if (match) minLevel = Math.min(minLevel, match[1].length);
  }

  if (minLevel <= 2 || minLevel >= 6) return markdown;
  const shift = minLevel - 2;
  inCode = false;

  return lines
    .map((line) => {
      if (line.trim().startsWith("```")) {
        inCode = !inCode;
        return line;
      }
      if (inCode) return line;
      const match = line.match(/^(#{2,6})(\s+.+)$/);
      if (!match) return line;
      return "#".repeat(Math.max(2, match[1].length - shift)) + match[2];
    })
    .join("\n");
}

function createRenderer(markdownPath, options, frontmatter) {
  const inputDir = path.dirname(path.resolve(markdownPath));
  const imageCache = new Map();
  const footnotes = [];
  const keywords = [
    ...defaultKeywords,
    ...parseKeywordList(frontmatter.keywords, options.keywords),
  ].filter((term) => term && term.length > 1);

  function imageSrc(src) {
    const clean = stripWrappingQuotes(String(src).trim()).replace(/^<|>$/g, "");
    if (/^(https?:)?\/\//i.test(clean) || clean.startsWith("data:")) return clean;

    const resolved = path.resolve(inputDir, decodeURIComponent(clean));
    if (!fs.existsSync(resolved)) return clean;

    if (!options.embedImages) return path.relative(path.dirname(path.resolve(options.outputFile)), resolved).split(path.sep).join("/");
    if (imageCache.has(resolved)) return imageCache.get(resolved);

    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".gif"
          ? "image/gif"
          : ext === ".webp"
            ? "image/webp"
            : ext === ".svg"
              ? "image/svg+xml"
              : "image/png";
    const data = `data:${mime};base64,${fs.readFileSync(resolved).toString("base64")}`;
    imageCache.set(resolved, data);
    return data;
  }

  function applyTextAccents(html) {
    let out = html;
    if (keywords.length) {
      const ordered = [...new Set(keywords)].sort((a, b) => b.length - a.length);
      const pattern = new RegExp(`\\b(${ordered.map(escapeRegExp).join("|")})\\b`, "g");
      out = out.replace(pattern, `<span style="color:${theme.accentDark};font-weight:650;">$1</span>`);
    }
    return out.replace(
      /(\d+(?:\.\d+)?%|\d+(?:\.\d+)?\s*(?:美元|美金|元|天|条|次|页|个|倍)|\$\d+(?:\.\d+)?|\d+×\d+)/g,
      `<span style="font-weight:700;color:${theme.accentDark};background:rgba(87,181,96,0.10);padding:0 4px;border-radius:4px;">$1</span>`
    );
  }

  function stashToken(tokens, html) {
    const key = `@@BGMDHTML${tokens.length}@@`;
    tokens.push(html);
    return key;
  }

  function inline(text) {
    let html = escapeHtml(text);
    const tokens = [];

    html = html.replace(/`([^`]+)`/g, (_, code) =>
      stashToken(tokens, `<code style="font-size:13px;color:${theme.accentDark};background:rgba(87,181,96,0.12);border:1px solid rgba(87,181,96,0.25);border-radius:4px;padding:2px 5px;font-family:'SF Mono','Consolas',monospace;">${escapeHtml(code)}</code>`)
    );

    html = html.replace(/\[([^\]]+)]\((https?:\/\/[^)]+)\)/g, (_, textValue, url) => {
      const n = footnotes.length + 1;
      footnotes.push({ n, text: escapeHtml(textValue), url: escapeHtml(url) });
      return stashToken(tokens, `${applyTextAccents(escapeHtml(textValue))}<sup style="color:${theme.accent};font-size:11px;">[${n}]</sup>`);
    });

    html = html.replace(/\[([^\]]+)]\(([^)]+)\)/g, (_, textValue) => stashToken(tokens, applyTextAccents(escapeHtml(textValue))));

    html = html.replace(/==(.+?)==/g, (_, value) =>
      stashToken(tokens, `<span style="font-weight:700;color:${theme.ink};box-shadow:inset 0 -0.56em 0 rgba(246,162,58,0.28);padding:0 2px;border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = html.replace(/\*\*\*(.+?)\*\*\*/g, (_, value) =>
      stashToken(tokens, `<span style="font-weight:800;color:${theme.accentDark};box-shadow:inset 0 -0.56em 0 rgba(87,181,96,0.24);padding:0 2px;border-bottom:1px solid rgba(87,181,96,0.22);border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = html.replace(/\*\*([^*]+)\*\*/g, (_, value) =>
      stashToken(tokens, `<span style="font-weight:700;color:${theme.ink};box-shadow:inset 0 -0.54em 0 rgba(87,181,96,0.22);padding:0 2px;border-bottom:1px solid rgba(87,181,96,0.18);border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = applyTextAccents(html);
    tokens.forEach((value, index) => {
      html = html.replaceAll(`@@BGMDHTML${index}@@`, value);
    });
    return html;
  }

  function inlineLines(text) {
    return String(text)
      .split(/\r?\n/)
      .map((line) => inline(line.trim()))
      .filter(Boolean)
      .join("<br/>");
  }

  function paragraph(text, extra = "") {
    return `<p style="font-size:15.5px;color:${theme.text};line-height:2;margin:0 0 18px;letter-spacing:0.4px;text-align:justify;${extra}">${inline(text)}</p>`;
  }

  function hero(title, eyebrow) {
    const eyebrowHtml = eyebrow
      ? `<section style="font-size:13px;color:${theme.accentDark};font-weight:800;letter-spacing:1.1px;margin:0 0 10px;text-align:left;">${inline(eyebrow)}</section>`
      : "";
    return `<section style="margin:0 0 28px;padding:28px 0 22px;border-bottom:1px solid ${theme.line};text-align:left;">
  ${eyebrowHtml}
  <section style="font-size:25px;line-height:1.35;color:${theme.ink};font-weight:900;margin:0 0 14px;text-align:left;">${inline(title)}</section>
  <section style="width:54px;height:4px;background:${theme.accent};border-radius:3px;margin:0;line-height:4px;font-size:0;">&nbsp;</section>
</section>`;
  }

  function h2(text, index) {
    const num = String(index).padStart(2, "0");
    return `<section style="margin:44px 0 20px;text-align:left;">
  <section style="display:block;border-bottom:2px solid ${theme.line};padding:0 0 12px;text-align:left;">
    <section style="display:inline-block;vertical-align:middle;margin-right:12px;font-size:40px;line-height:1;font-weight:900;color:#d5ddd3;font-style:italic;text-align:left;">${num}</section><section style="display:inline-block;vertical-align:middle;max-width:82%;font-size:18px;line-height:1.35;font-weight:800;color:${theme.ink};text-align:left;">${inline(text)}</section>
  </section>
</section>`;
  }

  function h3(text) {
    return `<section style="font-size:16px;font-weight:800;color:${theme.ink};line-height:1.45;margin:28px 0 12px;padding-left:10px;border-left:3px solid ${theme.accent};text-align:left;">${inline(text)}</section>`;
  }

  function h4(text) {
    return `<section style="display:inline-block;margin:20px 0 12px;padding:5px 10px;background:${theme.pale};border:1px solid ${theme.line};border-radius:5px;font-size:13px;line-height:1.45;font-weight:800;color:${theme.accentDark};text-align:left;">${inline(text)}</section>`;
  }

  function callout(text, label = "划重点", type = "highlight") {
    const palette =
      type === "warning"
        ? { bg: theme.warnBg, color: theme.warnDark, border: theme.warn }
        : type === "danger"
          ? { bg: theme.redBg, color: theme.red, border: theme.red }
          : type === "blue"
            ? { bg: theme.blueBg, color: theme.blue, border: theme.blue }
            : { bg: theme.light, color: theme.accentDark, border: theme.accent };
    return `<section style="margin:26px 0;padding:18px 18px 16px;background:${palette.bg};border-left:4px solid ${palette.border};border-radius:7px;text-align:justify;">
  <section style="font-size:12px;color:${palette.color};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:left;">${inline(label)}</section>
  <section style="font-size:16px;color:${theme.ink};line-height:1.9;font-weight:700;text-align:justify;">${inlineLines(text)}</section>
</section>`;
  }

  function noteBlock(text, label = "") {
    const title = label
      ? `<section style="font-size:12px;color:${theme.muted};font-weight:800;letter-spacing:1px;margin:0 0 6px;text-align:left;">${inline(label)}</section>`
      : "";
    return `<section style="margin:10px 0 24px;padding:12px 14px;background:#fafafa;border:1px solid #ececec;border-radius:6px;color:${theme.muted};font-size:13px;line-height:1.8;text-align:justify;">${title}${inlineLines(text)}</section>`;
  }

  function quoteBlock(text, label = "") {
    const title = label
      ? `<section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:left;">${inline(label)}</section>`
      : "";
    return `<section style="margin:24px 0;padding:17px 18px;background:#fbfbfb;border-left:3px solid ${theme.line};border-radius:0 7px 7px 0;text-align:justify;">
  ${title}
  <section style="font-size:15px;color:${theme.text};line-height:1.9;font-style:italic;text-align:justify;">${inlineLines(text)}</section>
</section>`;
  }

  function imageBlock(alt, src) {
    return `<section style="margin:28px 0 30px;text-align:center;">
  <img src="${imageSrc(src)}" alt="${escapeAttr(alt)}" style="max-width:100%;display:block;margin:0 auto;border-radius:8px;border:1px solid #edf0ec;box-sizing:border-box;" />
  ${alt ? `<section style="font-size:12px;color:#929a95;line-height:1.6;margin-top:8px;text-align:center;">${inline(alt)}</section>` : ""}
</section>`;
  }

  function checklist(items, label = "检查项") {
    const rows = items
      .map((item) => `<section style="margin:0 0 10px;padding:12px 14px;background:#fff;border:1px solid ${theme.line};border-radius:7px;text-align:justify;">
    <span style="color:${theme.accent};font-size:12px;line-height:1;margin-right:8px;">●</span><span style="font-size:14.5px;color:${theme.text};line-height:1.8;">${inline(item)}</span>
  </section>`)
      .join("\n");
    return `<section style="margin:22px 0 24px;padding:16px;background:${theme.pale};border-radius:8px;text-align:justify;">
  <section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 12px;text-align:left;">${inline(label)}</section>
  ${rows}
</section>`;
  }

  function steps(items) {
    const rows = items
      .map((item, idx) => `<section style="margin:0 0 12px;padding:14px 15px;background:#fff;border:1px solid ${theme.line};border-radius:8px;text-align:justify;">
    <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;background:${theme.accent};color:#fff;border-radius:50%;font-size:13px;font-weight:800;margin-right:9px;vertical-align:top;">${idx + 1}</span><span style="display:inline-block;width:82%;font-size:14.5px;color:${theme.text};line-height:1.9;vertical-align:top;text-align:justify;">${inline(item.replace(/^第[一二三四五六七八九十]+步，?/, "").replace(/^最后，?/, ""))}</span>
  </section>`)
      .join("\n");
    return `<section style="margin:24px 0;padding:16px;background:${theme.light};border-radius:8px;border:1px solid ${theme.line};text-align:justify;">${rows}</section>`;
  }

  function tableBlock(rows) {
    const parsed = rows.map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
    const header = parsed[0] || [];
    const body = parsed.slice(2);
    let table = `<table style="width:100%;border-collapse:collapse;margin:0;font-size:13.5px;">`;
    table += "<thead><tr>";
    for (const cell of header) {
      table += `<th style="background:${theme.accent};color:#fff;padding:10px 11px;text-align:left;font-weight:800;border:1px solid ${theme.accent};">${inline(cell)}</th>`;
    }
    table += "</tr></thead><tbody>";
    body.forEach((row, idx) => {
      const bg = idx % 2 === 0 ? "#ffffff" : "#f9fbf8";
      table += "<tr>";
      for (const cell of row) {
        table += `<td style="padding:10px 11px;border:1px solid ${theme.line};color:${theme.text};background:${bg};line-height:1.7;text-align:left;">${inline(cell)}</td>`;
      }
      table += "</tr>";
    });
    table += "</tbody></table>";
    return `<section style="max-width:100%;overflow:auto;margin:22px 0 24px;border-radius:7px;">${table}</section>`;
  }

  function codeBlock(lines, lang) {
    const escaped = escapeHtml(lines.join("\n")).replace(/ /g, "&nbsp;").replace(/\n/g, "<br/>");
    const labelHtml = lang
      ? `<section style="display:inline-block;vertical-align:middle;width:76%;text-align:right;font-size:11px;color:#8a9199;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">${escapeHtml(lang)}</section>`
      : `<section style="display:inline-block;vertical-align:middle;width:76%;text-align:right;font-size:11px;color:#8a9199;font-weight:bold;letter-spacing:1px;">&nbsp;</section>`;
    return `<section style="margin:22px 0;background:#1a1c1e;border-radius:8px;overflow:hidden;box-shadow:0 4px 14px rgba(0,0,0,0.09);text-align:left;">
  <section style="padding:10px 16px;background:#151618;border-bottom:1px solid #2d3034;line-height:1.2;text-align:left;">
    <section style="display:inline-block;vertical-align:middle;width:24%;text-align:left;"><span style="color:#ff5f56;font-size:13px;line-height:1;margin-right:6px;">●</span><span style="color:#ffbd2e;font-size:13px;line-height:1;margin-right:6px;">●</span><span style="color:#27c93f;font-size:13px;line-height:1;">●</span></section>${labelHtml}
  </section>
  <section style="margin:0;padding:14px 16px 16px;text-align:left;overflow-x:auto;"><code style="font-family:'SF Mono','Fira Code',Menlo,Consolas,monospace;font-size:13px;line-height:1.85;color:#e6edf3;display:block;text-align:left;word-break:break-word;">${escaped}</code></section>
</section>`;
  }

  function ctaBlock(text, label = "行动提示") {
    return `<section style="margin:34px 0 16px;padding:20px 18px;background:${theme.light};border:1px solid ${theme.line};border-radius:8px;text-align:center;">
  <section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:center;">${inline(label)}</section>
  <section style="font-size:16px;color:${theme.ink};line-height:1.9;font-weight:700;text-align:center;">${inlineLines(text)}</section>
</section>`;
  }

  function divider() {
    return `<section style="height:1px;background:${theme.line};margin:30px 0;line-height:1px;font-size:0;">&nbsp;</section>`;
  }

  function parseItems(lines) {
    return lines
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
      .filter(Boolean);
  }

  function directiveDefaultLabel(type) {
    const labels = {
      keypoint: "关键判断",
      highlight: "划重点",
      warning: "注意",
      pit: "常见坑",
      danger: "风险提示",
      note: "补充说明",
      quote: "引用",
      data: "数据观察",
      blue: "数据观察",
      checklist: "检查项",
      steps: "执行步骤",
      cta: "行动提示",
    };
    return labels[type] || "划重点";
  }

  function renderDirective(typeRaw, labelRaw, bodyLines) {
    const type = String(typeRaw || "highlight").toLowerCase();
    const label = labelRaw || directiveDefaultLabel(type);
    const text = bodyLines.join("\n").trim();
    const items = parseItems(bodyLines);

    if (type === "steps" || type === "step") return steps(items);
    if (type === "checklist" || type === "list") return checklist(items, label);
    if (type === "warning" || type === "pit" || type === "warn") return callout(text, label, "warning");
    if (type === "danger" || type === "red") return callout(text, label, "danger");
    if (type === "note" || type === "muted") return noteBlock(text, label);
    if (type === "quote") return quoteBlock(text, label);
    if (type === "cta") return ctaBlock(text, label);
    if (type === "data" || type === "blue") return callout(text, label, "blue");
    return callout(text, label, "highlight");
  }

  function isFence(line) {
    return /^```/.test(line.trim());
  }

  function isHeading(line) {
    return /^#{1,6}\s+/.test(line.trim());
  }

  function isImage(line) {
    return /^!\[[^\]]*]\([^)]+\)\s*$/.test(line.trim());
  }

  function isDirective(line) {
    return /^:::\s*[\w-]+/.test(line.trim());
  }

  function isBlockquote(line) {
    return /^>\s?/.test(line.trim());
  }

  function isTable(line) {
    const text = line.trim();
    return text.startsWith("|") && text.endsWith("|");
  }

  function isList(line) {
    return /^([-*+]\s+|\d+[.)]\s+)/.test(line.trim());
  }

  function isHr(line) {
    return /^(-{3,}|\*{3,}|_{3,})$/.test(line.trim());
  }

  function isSpecial(line) {
    return (
      !line.trim() ||
      isFence(line) ||
      isHeading(line) ||
      isImage(line) ||
      isDirective(line) ||
      isBlockquote(line) ||
      isTable(line) ||
      isList(line) ||
      isHr(line)
    );
  }

  function render(body, title, eyebrow) {
    const lines = normalizeHeadingLevels(body.replace(/\r\n/g, "\n")).split("\n");
    const html = [];
    let sectionIndex = 0;

    html.push("<!DOCTYPE html>");
    html.push(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>`);
    html.push(`<body style="margin:0;padding:20px 0 44px;background:${theme.bg};">`);
    html.push(`<section style="max-width:600px;margin:0 auto;padding:28px 22px 46px;background:${theme.paper};font-family:${theme.font};-webkit-font-smoothing:antialiased;box-sizing:border-box;">`);
    if (options.hero) html.push(hero(title, eyebrow));

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      if (isFence(line)) {
        const lang = line.replace(/^```/, "").trim();
        const codeLines = [];
        while (i + 1 < lines.length && !isFence(lines[i + 1])) {
          i += 1;
          codeLines.push(lines[i]);
        }
        if (i + 1 < lines.length) i += 1;
        html.push(codeBlock(codeLines, lang));
        continue;
      }

      const directive = line.match(/^:::\s*([\w-]+)(?:\s+(.+))?$/);
      if (directive) {
        const bodyLines = [];
        while (i + 1 < lines.length && lines[i + 1].trim() !== ":::") {
          i += 1;
          bodyLines.push(lines[i]);
        }
        if (i + 1 < lines.length) i += 1;
        html.push(renderDirective(directive[1], directive[2] || "", bodyLines));
        continue;
      }

      const image = line.match(/^!\[([^\]]*)]\(([^)]+)\)\s*$/);
      if (image) {
        html.push(imageBlock(image[1], image[2]));
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        const level = heading[1].length;
        const text = heading[2].trim();
        if (level === 1) continue;
        if (level === 2) {
          sectionIndex += 1;
          html.push(h2(text, sectionIndex));
        } else if (level === 3) {
          html.push(h3(text));
        } else {
          html.push(h4(text.replace(/^#+\s*/, "")));
        }
        continue;
      }

      if (isHr(line)) {
        html.push(divider());
        continue;
      }

      if (isBlockquote(line)) {
        const quoteLines = [];
        while (i < lines.length && (isBlockquote(lines[i]) || !lines[i].trim())) {
          if (isBlockquote(lines[i])) quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i += 1;
        }
        i -= 1;
        const first = quoteLines[0] || "";
        const callout = first.match(/^\[!(\w+)]\s*(.*)$/i);
        if (callout) html.push(renderDirective(callout[1], callout[2] || "", quoteLines.slice(1)));
        else html.push(quoteBlock(quoteLines.join("\n")));
        continue;
      }

      if (isTable(line)) {
        const rows = [line];
        while (i + 1 < lines.length && isTable(lines[i + 1])) {
          i += 1;
          rows.push(lines[i].trim());
        }
        html.push(tableBlock(rows));
        continue;
      }

      if (isList(line)) {
        const ordered = /^\d+[.)]\s+/.test(line);
        const items = [];
        while (i < lines.length) {
          const current = lines[i].trim();
          if (!current) {
            if (i + 1 < lines.length && isList(lines[i + 1])) {
              i += 1;
              continue;
            }
            break;
          }
          if (!isList(current)) break;
          items.push(current.replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").trim());
          i += 1;
        }
        i -= 1;
        html.push(ordered ? steps(items) : checklist(items));
        continue;
      }

      if (/^这里有[一二两0-9]+个坑/.test(line)) {
        const items = [];
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j += 1;
        while (j < lines.length && /^第[一二三四五六七八九十]+[，,]/.test(lines[j].trim())) {
          items.push(lines[j].trim().replace(/^第[一二三四五六七八九十]+[，,]/, ""));
          j += 1;
          while (j < lines.length && !lines[j].trim()) j += 1;
        }
        if (items.length) {
          html.push(paragraph(line));
          html.push(callout(items.join("\n"), "这里有坑", "warning"));
          i = j - 1;
          continue;
        }
      }

      if (/(四步|步骤|推进)[：:]?$/.test(line)) {
        const items = [];
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j += 1;
        while (j < lines.length && (/^第[一二三四五六七八九十]+步[，,]/.test(lines[j].trim()) || /^最后[，,]/.test(lines[j].trim()))) {
          items.push(lines[j].trim());
          j += 1;
          while (j < lines.length && !lines[j].trim()) j += 1;
        }
        if (items.length) {
          html.push(paragraph(line));
          html.push(steps(items));
          i = j - 1;
          continue;
        }
      }

      const paragraphLines = [line];
      while (i + 1 < lines.length && !isSpecial(lines[i + 1])) {
        i += 1;
        paragraphLines.push(lines[i].trim());
      }

      const paragraphText = paragraphLines.join(" ").trim();
      const plain = toPlainText(paragraphText);
      if (/^\*\*\*.+\*\*\*$/.test(paragraphText)) {
        html.push(callout(paragraphText.replace(/^\*\*\*|\*\*\*$/g, ""), "关键判断"));
      } else if (/^[（(].+[）)]$/.test(paragraphText) && plain.length <= 110) {
        html.push(noteBlock(paragraphText.replace(/^[（(]|[）)]$/g, "")));
      } else if (/(阅读原文|扫码|邀请码|领取|申领)/.test(paragraphText) && plain.length <= 150) {
        html.push(ctaBlock(paragraphText, "行动提示"));
      } else if (/\*\*[^*]+\*\*/.test(paragraphText) && plain.length <= 95) {
        html.push(callout(paragraphText.replace(/\*\*/g, ""), "划重点"));
      } else {
        html.push(paragraph(paragraphText));
      }
    }

    if (footnotes.length) {
      const rows = footnotes
        .map((f) => `<section style="font-size:12px;color:${theme.muted};line-height:1.7;margin:0 0 6px;text-align:left;">[${f.n}] ${f.text}: ${f.url}</section>`)
        .join("\n");
      html.push(`<section style="margin:34px 0 0;padding-top:16px;border-top:1px solid ${theme.line};text-align:left;">
  <section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 10px;text-align:left;">参考资料</section>
  ${rows}
</section>`);
    }

    html.push("</section></body></html>");
    const finalHtml = html
      .join("\n")
      .replace(/text-align:\s*start/gi, "text-align:left")
      .replace(/text-align:\s*end/gi, "text-align:right");
    return { html: finalHtml, imageCount: imageCache.size, footnoteCount: footnotes.length };
  }

  return { render };
}

function validateWechatHtml(html) {
  const errors = [];
  const forbidden = ["style", "script", "div", "pre", "figure", "figcaption", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote"];
  for (const tag of forbidden) {
    const re = new RegExp(`<\\/?${tag}(\\s|>|/)`, "i");
    if (re.test(html)) errors.push(`forbidden tag <${tag}>`);
  }
  if (/\sclass=/.test(html)) errors.push("class attribute");
  if (/\sid=/.test(html)) errors.push("id attribute");
  if (/<span[^>]*>\s*<\/span>/i.test(html)) errors.push("empty <span> tag (stripped by WeChat ProseMirror)");
  if (/position:\s*absolute/i.test(html)) errors.push("position:absolute (stripped by WeChat ProseMirror)");
  if (/display:\s*flex/i.test(html)) errors.push("display:flex (broken in WeChat ProseMirror; use display:inline-block)");
  if (/text-align:\s*(start|end)/i.test(html)) errors.push("text-align:start/end (flagged by WeChat content check)");
  return errors;
}

function extractBodyFragment(html) {
  const match = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return match ? match[1].trim() : html;
}

function copyToClipboard(text) {
  // macOS pbcopy；Windows PowerShell Set-Clipboard；Linux wl-copy 或 xclip
  const attempts = process.platform === "darwin"
    ? [["pbcopy", []]]
    : process.platform === "win32"
      ? [["powershell.exe", ["-NoProfile", "-Command", "[Console]::InputEncoding=[Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())"]]]
      : [["wl-copy", []], ["xclip", ["-selection", "clipboard"]]];
  for (const [cmd, args] of attempts) {
    const result = childProcess.spawnSync(cmd, args, { input: text, encoding: "utf8" });
    if (!result.error && result.status === 0) return;
  }
  throw new Error(`--copy failed: no working clipboard tool (${attempts.map((a) => a[0]).join(" / ")}).`);
}

function convertToHtml(mdContent, inputFile, options = {}) {
  const { frontmatter, body } = parseFrontmatter(mdContent);
  const title = options.title || frontmatter.title || extractTitle(body) || "WeChat Article";
  const eyebrow = options.eyebrow || frontmatter.eyebrow || frontmatter.subtitle || frontmatter.topic || "";
  const renderer = createRenderer(inputFile, options, frontmatter);
  return { ...renderer.render(body, title, eyebrow), title, frontmatter };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputFile = path.resolve(options.inputFile);
  const outputFile = path.resolve(options.outputFile);
  options.outputFile = outputFile;

  if (!fs.existsSync(inputFile)) throw new Error(`Input file not found: ${inputFile}`);

  const mdContent = fs.readFileSync(inputFile, "utf8");
  const result = convertToHtml(mdContent, inputFile, options);

  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, result.html, "utf8");

  const validation = validateWechatHtml(result.html);
  if (validation.length) {
    console.error(`[md2html] Warning: WeChat validation found ${validation.join(", ")}`);
  }

  if (options.copy) {
    copyToClipboard(extractBodyFragment(result.html));
    console.error("[md2html] Body fragment copied to clipboard.");
  }

  console.log(JSON.stringify({
    success: true,
    htmlPath: outputFile,
    title: result.title,
    imageCount: result.imageCount,
    footnoteCount: result.footnoteCount,
    wechatValidation: validation.length ? validation : "passed",
  }, null, 2));
}

try {
  main();
} catch (error) {
  console.error(`Error generating HTML: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
