#!/usr/bin/env node

/**
 * bggg-creator-layout
 *
 * Source (.md, .zip, or Feishu URL) -> rich WeChat-safe HTML -> optional WeChat draft sync.
 * The renderer intentionally emits inline styles and WeChat-friendly structural tags.
 */

const childProcess = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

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
  console.log(`bggg-creator-layout - rich WeChat layout and draft sync

Usage:
  node layout.js <source.md|source.zip|feishu-url> [options]

Options:
  -o, --output-dir <dir>   Output directory
  --slug <name>            Output file slug
  --title <text>           Override article title
  --author <name>          Override WeChat author
  --summary <text>         Override WeChat digest
  --account <alias>        WeChat account alias (wechat_alias in 01_Accounts/{account}/_account.md)
  --cover <path>           Cover image for WeChat draft
  --eyebrow <text>         Hero eyebrow text
  --keywords <a,b,c>       Extra terms to semi-highlight
  --no-base64              Keep local image paths instead of embedding base64
  --copy                   Copy body fragment to macOS clipboard
  --publish, --sync        Upload generated HTML to WeChat draft box
  --upload-dry-run         Run upload parser without creating a draft
  --lark-as <user|bot>     lark-cli auth identity (default: user)
  --help                   Show this help

Examples:
  node layout.js Pipeline/03-edited.md -o Pipeline --slug article
  node layout.js ~/Downloads/article.zip --account mytech --publish
  node layout.js "https://xxx.feishu.cn/docx/..." -o Pipeline --publish
`);
}

function parseArgs(argv) {
  const opts = {
    source: "",
    larkAs: "user",
    embedImages: true,
    copy: false,
    publish: false,
    uploadDryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else if ((arg === "-o" || arg === "--output-dir") && argv[i + 1]) {
      opts.outputDir = argv[++i];
    } else if (arg === "--slug" && argv[i + 1]) {
      opts.slug = argv[++i];
    } else if (arg === "--title" && argv[i + 1]) {
      opts.title = argv[++i];
    } else if (arg === "--author" && argv[i + 1]) {
      opts.author = argv[++i];
    } else if (arg === "--summary" && argv[i + 1]) {
      opts.summary = argv[++i];
    } else if (arg === "--account" && argv[i + 1]) {
      opts.account = argv[++i];
    } else if (arg === "--cover" && argv[i + 1]) {
      opts.cover = argv[++i];
    } else if (arg === "--eyebrow" && argv[i + 1]) {
      opts.eyebrow = argv[++i];
    } else if (arg === "--keywords" && argv[i + 1]) {
      opts.keywords = argv[++i];
    } else if (arg === "--lark-as" && argv[i + 1]) {
      opts.larkAs = argv[++i];
    } else if (arg === "--no-base64") {
      opts.embedImages = false;
    } else if (arg === "--copy") {
      opts.copy = true;
    } else if (arg === "--publish" || arg === "--sync") {
      opts.publish = true;
    } else if (arg === "--upload-dry-run") {
      opts.uploadDryRun = true;
    } else if (!arg.startsWith("-") && !opts.source) {
      opts.source = arg;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!opts.source) {
    printUsage();
    process.exit(1);
  }
  return opts;
}

function abs(p) {
  if (!p) return p;
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}

function slugify(value) {
  const s = String(value || "article")
    .normalize("NFKD")
    .replace(/[^\w\u4e00-\u9fff.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "article";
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

function stripWrappingQuotes(value) {
  let s = String(value ?? "").trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1);
  }
  return s.trim();
}

function parseFrontmatter(raw) {
  const result = { frontmatter: {}, body: raw };
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return result;

  const frontmatter = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    frontmatter[m[1]] = stripWrappingQuotes(m[2]);
  }
  result.frontmatter = frontmatter;
  result.body = raw.slice(match[0].length);
  return result;
}

function parseKeywordList(...values) {
  const out = [];
  for (const value of values) {
    if (!value) continue;
    const raw = String(value).trim();
    if (!raw) continue;
    const normalized = raw.replace(/^\[/, "").replace(/\]$/, "");
    for (const part of normalized.split(/[,，、]/)) {
      const item = stripWrappingQuotes(part);
      if (item) out.push(item);
    }
  }
  return [...new Set(out)];
}

function extractTitle(body) {
  const m = body.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : "";
}

function toPlainText(markdown) {
  return markdown
    .replace(/!\[[^\]]*]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)]\([^)]+\)/g, "$1")
    .replace(/[`*_>#=-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSummary(body, maxLen = 118) {
  const lines = body
    .replace(/^#\s+.+$/m, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("!") && !l.startsWith("|"));
  const text = toPlainText(lines.slice(0, 4).join(" "));
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
}

function isFeishuSource(source) {
  return /https?:\/\/[^ ]*(feishu\.cn|larksuite\.com)\/(wiki|docx|docs|drive)\//i.test(source);
}

function walkUp(startDir, predicate) {
  let dir = path.resolve(startDir);
  while (true) {
    if (predicate(dir)) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// 内置 skill 的根目录：本脚本在 <skills>/bggg-creator-layout/scripts/ 下
const SKILLS_DIR = path.resolve(__dirname, "..", "..");

// 找兄弟 skill：先找同一个 skills 目录，再兼容旧的 <库根>/.agents/skills/ 布局
function siblingSkillDir(name) {
  const direct = path.join(SKILLS_DIR, name);
  if (fs.existsSync(direct)) return direct;
  for (const start of [process.cwd(), __dirname]) {
    const found = walkUp(start, (dir) => fs.existsSync(path.join(dir, ".agents", "skills", name)));
    if (found) return path.join(found, ".agents", "skills", name);
  }
  return direct;
}

function findRepoRoot() {
  return process.cwd();
}

function commandExists(command) {
  if (process.platform === "win32") {
    const res = childProcess.spawnSync("where", [command], { encoding: "utf8" });
    return res.status === 0;
  }
  const res = childProcess.spawnSync("sh", ["-lc", `command -v ${escapeShell(command)}`], {
    encoding: "utf8",
  });
  return res.status === 0;
}

function escapeShell(value) {
  return `'${String(value).replace(/'/g, "'\\''")}'`;
}

function runOrThrow(command, args, options = {}) {
  // Windows 上 npm 全局装的命令（lark-cli 等）是 .cmd，要经过 shell 才能启动；这时参数自己加引号
  const useShell = process.platform === "win32" && !path.isAbsolute(command) && !/\.exe$/i.test(command)
    && !["bun", "node", "tar", "where"].includes(command);
  if (useShell) {
    args = args.map((a) => (/^[\w.:\/\\=+-]+$/.test(String(a)) ? String(a) : `"${String(a).replace(/"/g, '\\"')}"`));
  }
  const res = childProcess.spawnSync(command, args, {
    shell: useShell,
    encoding: "utf8",
    stdio: options.stdio || "pipe",
    cwd: options.cwd || process.cwd(),
    env: options.env || process.env,
  });
  if (res.status !== 0) {
    const stderr = res.stderr || "";
    const stdout = res.stdout || "";
    throw new Error(`${command} ${args.join(" ")} failed\n${stderr || stdout}`);
  }
  return res.stdout || "";
}

function defaultOutputDir(source) {
  if (isFeishuSource(source)) {
    const pipeline = path.resolve(process.cwd(), "Pipeline");
    return fs.existsSync(pipeline) ? pipeline : path.resolve(process.cwd(), "lark-layout");
  }

  const sourcePath = abs(source);
  if (/\.md$/i.test(sourcePath)) return path.dirname(sourcePath);
  if (/\.zip$/i.test(sourcePath)) {
    return path.resolve(process.cwd(), `${slugify(path.basename(sourcePath, path.extname(sourcePath)))}-layout`);
  }
  return process.cwd();
}

function safeUnzip(zipPath, outputDir) {
  // 有 unzip 用 unzip；Windows 10 以上没有 unzip 时用系统自带的 tar.exe（bsdtar，能读 zip）
  const tool = commandExists("unzip") ? "unzip" : (process.platform === "win32" && commandExists("tar") ? "tar" : null);
  if (!tool) {
    throw new Error("unzip command is required to read zip packages (Windows: tar.exe is used when unzip is missing).");
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const extractDir = path.join(outputDir, "_unzipped");
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });

  const listing = tool === "unzip" ? runOrThrow("unzip", ["-Z1", zipPath]) : runOrThrow("tar", ["-tf", zipPath]);
  const entries = listing.split(/\r?\n/).filter(Boolean);
  for (const entry of entries) {
    if (path.isAbsolute(entry) || /^[A-Za-z]:/.test(entry) || entry.split(/[\\/]/).includes("..")) {
      throw new Error(`Unsafe zip entry refused: ${entry}`);
    }
  }
  if (tool === "unzip") runOrThrow("unzip", ["-q", "-o", zipPath, "-d", extractDir], { stdio: "pipe" });
  else runOrThrow("tar", ["-xf", zipPath, "-C", extractDir], { stdio: "pipe" });
  return extractDir;
}

function listFilesRecursive(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFilesRecursive(full));
    else files.push(full);
  }
  return files;
}

function pickMarkdownFile(dir) {
  const candidates = listFilesRecursive(dir).filter((f) => /\.md$/i.test(f));
  if (candidates.length === 0) throw new Error(`No Markdown file found in ${dir}`);

  const nameScore = new Map([
    ["03-edited.md", 1000],
    ["02-edited.md", 900],
    ["01-draft.md", 800],
    ["draft.md", 700],
    ["article.md", 650],
    ["00-source.md", 200],
  ]);

  candidates.sort((a, b) => {
    const aName = path.basename(a).toLowerCase();
    const bName = path.basename(b).toLowerCase();
    const aScore = (nameScore.get(aName) || 0) + Math.min(fs.statSync(a).size / 1000, 100);
    const bScore = (nameScore.get(bName) || 0) + Math.min(fs.statSync(b).size / 1000, 100);
    return bScore - aScore;
  });
  return candidates[0];
}

function resolveSource(opts, repoRoot) {
  const outputDir = abs(opts.outputDir || defaultOutputDir(opts.source));
  fs.mkdirSync(outputDir, { recursive: true });

  if (isFeishuSource(opts.source)) {
    const lark2mdDir = siblingSkillDir("bggg-creator-lark2md");
    const convertScript = path.join(lark2mdDir, "scripts/convert.js");
    const downloadScript = path.join(lark2mdDir, "scripts/download-images.js");
    if (!fs.existsSync(convertScript) || !fs.existsSync(downloadScript)) {
      throw new Error(`Missing bggg-creator-lark2md scripts under ${lark2mdDir}`);
    }

    console.error("[layout] Fetching Feishu document with lark-cli...");
    const fetchJson = runOrThrow("lark-cli", ["docs", "+fetch", "--doc", opts.source, "--as", opts.larkAs]);
    const fetchPath = path.join(outputDir, "_lark_fetch.json");
    fs.writeFileSync(fetchPath, fetchJson, "utf8");

    runOrThrow(process.execPath, [convertScript, "--input", fetchPath, "--output-dir", outputDir, ...(opts.slug ? ["--slug", opts.slug] : [])], {
      stdio: "inherit",
    });
    runOrThrow(process.execPath, [downloadScript, "--dir", outputDir, "--as", opts.larkAs], {
      stdio: "inherit",
    });
    return { markdownPath: pickMarkdownFile(outputDir), outputDir, sourceKind: "feishu" };
  }

  const sourcePath = abs(opts.source);
  if (!fs.existsSync(sourcePath)) throw new Error(`Source not found: ${sourcePath}`);

  if (/\.zip$/i.test(sourcePath)) {
    console.error("[layout] Extracting zip package...");
    const extractDir = safeUnzip(sourcePath, outputDir);
    return { markdownPath: pickMarkdownFile(extractDir), outputDir, sourceKind: "zip" };
  }

  if (/\.md$/i.test(sourcePath)) {
    return { markdownPath: sourcePath, outputDir, sourceKind: "markdown" };
  }

  throw new Error("Source must be a Markdown file, zip package, or Feishu document URL.");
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
    const decoded = decodeURIComponent(clean);
    const resolved = path.resolve(inputDir, decoded);
    if (!fs.existsSync(resolved)) return clean;
    if (!options.embedImages) {
      return path.relative(options.outputDir, resolved).split(path.sep).join("/");
    }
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
    out = out.replace(
      /(\d+(?:\.\d+)?%|\d+(?:\.\d+)?\s*(?:美元|美金|元|天|条|次|页|个|倍)|\$\d+(?:\.\d+)?|\d+×\d+)/g,
      `<span style="font-weight:700;color:${theme.accentDark};background:rgba(87,181,96,0.10);padding:0 4px;border-radius:4px;">$1</span>`
    );
    return out;
  }

  function inline(text) {
    let html = escapeHtml(text);
    const tokens = [];
    const stash = (value) => {
      const key = `@@BGLAYOUT${tokens.length}@@`;
      tokens.push(value);
      return key;
    };

    html = html.replace(/`([^`]+)`/g, (_, code) =>
      stash(`<code style="font-size:13px;color:${theme.accentDark};background:rgba(87,181,96,0.12);border:1px solid rgba(87,181,96,0.25);border-radius:4px;padding:2px 5px;font-family:'SF Mono','Consolas',monospace;">${escapeHtml(code)}</code>`)
    );

    html = html.replace(/\[([^\]]+)]\((https?:\/\/[^)]+)\)/g, (_, linkText, url) => {
      const n = footnotes.length + 1;
      footnotes.push({ n, text: escapeHtml(linkText), url: escapeHtml(url) });
      return stash(`${applyTextAccents(escapeHtml(linkText))}<sup style="color:${theme.accent};font-size:11px;">[${n}]</sup>`);
    });

    html = html.replace(/\[([^\]]+)]\(([^)]+)\)/g, (_, linkText) => stash(applyTextAccents(escapeHtml(linkText))));

    html = html.replace(/==(.+?)==/g, (_, value) =>
      stash(`<span style="font-weight:700;color:${theme.ink};box-shadow:inset 0 -0.56em 0 rgba(246,162,58,0.28);padding:0 2px;border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = html.replace(/\*\*\*(.+?)\*\*\*/g, (_, value) =>
      stash(`<span style="font-weight:800;color:${theme.accentDark};box-shadow:inset 0 -0.56em 0 rgba(87,181,96,0.24);padding:0 2px;border-bottom:1px solid rgba(87,181,96,0.22);border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = html.replace(/\*\*([^*]+)\*\*/g, (_, value) =>
      stash(`<span style="font-weight:700;color:${theme.ink};box-shadow:inset 0 -0.54em 0 rgba(87,181,96,0.22);padding:0 2px;border-bottom:1px solid rgba(87,181,96,0.18);border-radius:2px;">${applyTextAccents(escapeHtml(value))}</span>`)
    );

    html = applyTextAccents(html);
    tokens.forEach((value, index) => {
      html = html.replaceAll(`@@BGLAYOUT${index}@@`, value);
    });
    return html;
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
  <section style="display:block;border-bottom:1px solid ${theme.line};padding:0 0 12px;text-align:left;"><section style="display:inline-block;vertical-align:middle;margin-right:12px;font-size:38px;line-height:1;font-weight:900;color:#dbe6d8;font-style:italic;text-align:left;">${num}</section><section style="display:inline-block;vertical-align:middle;max-width:78%;font-size:18px;line-height:1.35;font-weight:800;color:${theme.ink};text-align:left;">${inline(text)}</section></section>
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
    return `<section style="margin:26px 0;padding:18px 18px 16px;background:${palette.bg};border-left:4px solid ${palette.border};border-radius:7px;text-align:left;">
  <section style="font-size:12px;color:${palette.color};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:left;">${inline(label)}</section>
  <section style="font-size:16px;color:${theme.ink};line-height:1.9;font-weight:700;text-align:justify;">${renderInlineLines(text)}</section>
</section>`;
  }

  function mutedNote(text, label = "") {
    const title = label
      ? `<section style="font-size:12px;color:${theme.muted};font-weight:800;letter-spacing:1px;margin:0 0 6px;text-align:left;">${inline(label)}</section>`
      : "";
    return `<section style="margin:10px 0 24px;padding:12px 14px;background:#fafafa;border:1px solid #ececec;border-radius:6px;color:${theme.muted};font-size:13px;line-height:1.8;text-align:justify;">${title}${renderInlineLines(text)}</section>`;
  }

  function quoteBlock(text, label = "") {
    const title = label
      ? `<section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:left;">${inline(label)}</section>`
      : "";
    return `<section style="margin:24px 0;padding:17px 18px;background:#fbfbfb;border-left:3px solid ${theme.line};border-radius:0 7px 7px 0;text-align:left;">
  ${title}
  <section style="font-size:15px;color:${theme.text};line-height:1.9;font-style:italic;text-align:justify;">${renderInlineLines(text)}</section>
</section>`;
  }

  function imageBlock(alt, src) {
    return `<section style="margin:28px 0 30px;text-align:center;">
  <img src="${imageSrc(src)}" alt="${escapeAttr(alt)}" style="max-width:100%;display:block;margin:0 auto;border-radius:8px;border:1px solid #edf0ec;box-sizing:border-box;" />
  ${alt ? `<section style="font-size:12px;color:#929a95;line-height:1.6;margin-top:8px;text-align:center;">${inline(alt)}</section>` : ""}
</section>`;
  }

  function checklist(items, label = "要点列表") {
    const rows = items
      .map((item) => `<section style="margin:0 0 10px;padding:12px 14px;background:#fff;border:1px solid ${theme.line};border-radius:7px;text-align:left;">
    <span style="color:${theme.accent};font-size:12px;line-height:1;vertical-align:middle;margin-right:8px;">●</span>
    <span style="font-size:14.5px;color:${theme.text};line-height:1.8;">${inline(item)}</span>
  </section>`)
      .join("\n");
    return `<section style="margin:22px 0 24px;padding:16px;background:${theme.pale};border-radius:8px;text-align:left;">
  <section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 12px;text-align:left;">${inline(label)}</section>
  ${rows}
</section>`;
  }

  function steps(items) {
    const rows = items
      .map((item, idx) => `<section style="margin:0 0 12px;padding:14px 15px;background:#fff;border:1px solid ${theme.line};border-radius:8px;text-align:left;">
    <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;background:${theme.accent};color:#fff;border-radius:50%;font-size:13px;font-weight:800;margin-right:9px;vertical-align:top;">${idx + 1}</span>
    <span style="display:inline-block;width:82%;font-size:14.5px;color:${theme.text};line-height:1.9;vertical-align:top;text-align:justify;">${inline(item.replace(/^第[一二三四五六七八九十]+步，?/, "").replace(/^最后，?/, ""))}</span>
  </section>`)
      .join("\n");
    return `<section style="margin:24px 0;padding:16px;background:${theme.light};border-radius:8px;border:1px solid ${theme.line};text-align:left;">${rows}</section>`;
  }

  function tableBlock(rows) {
    const parsed = rows.map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
    const header = parsed[0] || [];
    const body = parsed.slice(2);
    let html = `<table style="width:100%;border-collapse:collapse;margin:0;font-size:13.5px;">`;
    html += "<thead><tr>";
    for (const cell of header) {
      html += `<th style="background:${theme.accent};color:#fff;padding:10px 11px;text-align:left;font-weight:800;border:1px solid ${theme.accent};">${inline(cell)}</th>`;
    }
    html += "</tr></thead><tbody>";
    body.forEach((row, idx) => {
      const bg = idx % 2 === 0 ? "#ffffff" : "#f9fbf8";
      html += "<tr>";
      for (const cell of row) {
        html += `<td style="padding:10px 11px;border:1px solid ${theme.line};color:${theme.text};background:${bg};line-height:1.7;text-align:left;">${inline(cell)}</td>`;
      }
      html += "</tr>";
    });
    html += "</tbody></table>";
    return `<section style="max-width:100%;overflow:auto;margin:22px 0 24px;border-radius:7px;text-align:left;">${html}</section>`;
  }

  function codeBlock(lines, lang) {
    const escaped = escapeHtml(lines.join("\n")).replace(/ /g, "&nbsp;").replace(/\n/g, "<br/>");
    const labelText = lang ? escapeHtml(lang) : "&nbsp;";
    return `<section style="margin:22px 0;background:#1e241f;border-radius:8px;overflow:hidden;overflow-x:auto;text-align:left;">
  <section style="padding:10px 14px;background:#262d27;border-bottom:1px solid #333c34;line-height:1;"><section style="display:inline-block;vertical-align:middle;width:24%;text-align:left;"><span style="color:#ff5f56;font-size:13px;line-height:1;margin-right:6px;">●</span><span style="color:#ffbd2e;font-size:13px;line-height:1;margin-right:6px;">●</span><span style="color:#27c93f;font-size:13px;line-height:1;">●</span></section><section style="display:inline-block;vertical-align:middle;width:76%;text-align:right;"><span style="font-size:11px;color:#8f988f;text-transform:uppercase;letter-spacing:1px;">${labelText}</span></section></section>
  <section style="margin:0;padding:14px 16px 16px;text-align:left;"><code style="display:block;font-family:'SF Mono','Fira Code','Consolas',monospace;font-size:13px;line-height:1.75;color:#d9e2d8;text-align:left;">${escaped}</code></section>
</section>`;
  }

  function divider() {
    return `<section style="height:1px;background:${theme.line};margin:30px 0;line-height:1px;font-size:0;">&nbsp;</section>`;
  }

  function cta(text, label = "行动提示") {
    return `<section style="margin:34px 0 16px;padding:20px 18px;background:${theme.light};border:1px solid ${theme.line};border-radius:8px;text-align:center;">
  <section style="font-size:12px;color:${theme.accentDark};font-weight:800;letter-spacing:1px;margin:0 0 8px;text-align:center;">${inline(label)}</section>
  <section style="font-size:16px;color:${theme.ink};line-height:1.9;font-weight:700;text-align:center;">${renderInlineLines(text)}</section>
</section>`;
  }

  function renderInlineLines(text) {
    return String(text)
      .split(/\r?\n/)
      .map((line) => inline(line.trim()))
      .filter(Boolean)
      .join("<br/>");
  }

  function parseItems(lines) {
    return lines
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.replace(/^[-*+]\s+/, "").replace(/^\d+[.)]\s+/, "").trim())
      .filter(Boolean);
  }

  function renderDirective(typeRaw, labelRaw, bodyLines) {
    const type = String(typeRaw || "highlight").toLowerCase();
    const label = labelRaw || directiveDefaultLabel(type);
    const text = bodyLines.join("\n").trim();
    const items = parseItems(bodyLines);
    if (["steps", "step"].includes(type)) return steps(items.length ? items : text.split(/\r?\n/).filter(Boolean));
    if (["checklist", "list"].includes(type)) return checklist(items, label);
    if (["warning", "pit", "warn"].includes(type)) return callout(text, label, "warning");
    if (["danger", "red"].includes(type)) return callout(text, label, "danger");
    if (["note", "muted"].includes(type)) return mutedNote(text, label);
    if (["quote"].includes(type)) return quoteBlock(text, label);
    if (["cta"].includes(type)) return cta(text, label);
    if (["blue", "data"].includes(type)) return callout(text, label, "blue");
    return callout(text, label, "highlight");
  }

  function directiveDefaultLabel(type) {
    const map = {
      highlight: "划重点",
      keypoint: "关键判断",
      warning: "注意",
      pit: "常见坑",
      note: "补充说明",
      muted: "补充说明",
      quote: "引用",
      cta: "行动提示",
      checklist: "检查项",
      steps: "执行步骤",
      data: "数据观察",
      blue: "数据观察",
      danger: "风险提示",
    };
    return map[type] || "划重点";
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
    const t = line.trim();
    return t.startsWith("|") && t.endsWith("|");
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
    const lines = body.replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let sectionIndex = 0;

    html.push("<!DOCTYPE html>");
    html.push(`<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>`);
    html.push(`<body style="margin:0;padding:20px 0 44px;background:${theme.bg};">`);
    html.push(`<section style="max-width:600px;margin:0 auto;padding:28px 22px 46px;background:${theme.paper};font-family:${theme.font};-webkit-font-smoothing:antialiased;box-sizing:border-box;">`);
    html.push(hero(title, eyebrow));

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();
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

      const img = line.match(/^!\[([^\]]*)]\(([^)]+)\)\s*$/);
      if (img) {
        html.push(imageBlock(img[1], img[2]));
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
        if (callout) {
          html.push(renderDirective(callout[1], callout[2] || "", quoteLines.slice(1)));
        } else {
          html.push(quoteBlock(quoteLines.join("\n")));
        }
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
        while (
          j < lines.length &&
          (/^第[一二三四五六七八九十]+步[，,]/.test(lines[j].trim()) || /^最后[，,]/.test(lines[j].trim()))
        ) {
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
      const plainParagraph = toPlainText(paragraphText);
      if (/^\*\*\*.+\*\*\*$/.test(paragraphText)) {
        html.push(callout(paragraphText.replace(/^\*\*\*|\*\*\*$/g, ""), "关键判断"));
      } else if (/^[（(].+[）)]$/.test(paragraphText) && plainParagraph.length <= 110) {
        html.push(mutedNote(paragraphText.replace(/^[（(]|[）)]$/g, "")));
      } else if (/(阅读原文|扫码|邀请码|领取|申领)/.test(paragraphText) && plainParagraph.length <= 150) {
        html.push(cta(paragraphText, "行动提示"));
      } else if (/\*\*[^*]+\*\*/.test(paragraphText) && plainParagraph.length <= 95) {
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
    const finalHtml = html.join("\n").replace(/text-align:\s*start/gi, "text-align:left").replace(/text-align:\s*end/gi, "text-align:right");
    return { html: finalHtml, imageCount: imageCache.size, footnoteCount: footnotes.length };
  }

  return { render };
}

function extractBodyFragment(html) {
  const m = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return m ? m[1].trim() : html;
}

function validateWechatHtml(html) {
  const errors = [];
  const forbidden = ["style", "script", "div", "pre", "figure", "figcaption", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote"];
  for (const tag of forbidden) {
    const re = new RegExp(`<\\/?${tag}(\\s|>|/)`, "i");
    if (re.test(html)) errors.push(`forbidden tag <${tag}>`);
  }
  if (/<span[^>]*>\s*<\/span>/i.test(html)) errors.push("empty <span> (stripped by WeChat ProseMirror)");
  if (/position:\s*absolute/i.test(html)) errors.push("position:absolute (stripped by WeChat ProseMirror)");
  if (/display:\s*flex/i.test(html)) errors.push("display:flex (broken by WeChat ProseMirror)");
  if (/text-align:\s*(start|end)/i.test(html)) errors.push("text-align:start/end (unsupported by WeChat ProseMirror)");
  if (/\sclass=/.test(html)) errors.push("class attribute");
  if (/\sid=/.test(html)) errors.push("id attribute");
  return errors;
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

function runUpload(repoRoot, htmlPath, meta, opts) {
  const uploadScript = path.join(siblingSkillDir("bggg-creator-html2wechat"), "scripts", "upload.ts");
  if (!fs.existsSync(uploadScript)) {
    throw new Error(`Missing upload script: ${uploadScript}`);
  }

  const runner = commandExists("bun")
    ? { cmd: "bun", args: [uploadScript] }
    : { cmd: process.execPath, args: ["--experimental-strip-types", uploadScript] };

  const args = [
    ...runner.args,
    htmlPath,
    ...(opts.account || meta.account ? ["--account", opts.account || meta.account] : []),
    "--title",
    opts.title || meta.title,
    ...(opts.author || meta.author ? ["--author", opts.author || meta.author] : []),
    ...(opts.summary || meta.summary ? ["--summary", opts.summary || meta.summary] : []),
    ...(opts.cover || meta.cover ? ["--cover", abs(opts.cover || meta.cover)] : []),
    ...(opts.uploadDryRun ? ["--dry-run"] : []),
  ];

  const env = { ...process.env, NODE_USE_ENV_PROXY: process.env.NODE_USE_ENV_PROXY || "1" };
  console.error(`[layout] Running upload via ${runner.cmd}...`);
  runOrThrow(runner.cmd, args, { stdio: "inherit", env });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const repoRoot = findRepoRoot();
  const resolved = resolveSource(opts, repoRoot);
  opts.outputDir = resolved.outputDir;

  const raw = fs.readFileSync(resolved.markdownPath, "utf8");
  const { frontmatter, body } = parseFrontmatter(raw);
  const title = opts.title || frontmatter.title || extractTitle(body) || path.basename(resolved.markdownPath, path.extname(resolved.markdownPath));
  const summary = opts.summary || frontmatter.summary || frontmatter.description || extractSummary(body);
  const author = opts.author || frontmatter.author || "";
  const eyebrow = opts.eyebrow || frontmatter.eyebrow || frontmatter.subtitle || frontmatter.topic || "";
  const slug = opts.slug || slugify(frontmatter.slug || title);
  const htmlPath = path.join(resolved.outputDir, `${slug}-wechat-rich.html`);

  const renderer = createRenderer(resolved.markdownPath, opts, frontmatter);
  const result = renderer.render(body, title, eyebrow);
  fs.writeFileSync(htmlPath, result.html, "utf8");

  const validation = validateWechatHtml(result.html);
  if (validation.length) {
    console.error(`[layout] Warning: WeChat validation found ${validation.join(", ")}`);
  }

  if (opts.copy) {
    copyToClipboard(extractBodyFragment(result.html));
    console.error("[layout] Body fragment copied to clipboard.");
  }

  const report = {
    success: true,
    sourceKind: resolved.sourceKind,
    markdownPath: resolved.markdownPath,
    htmlPath,
    title,
    author: author || undefined,
    summary: summary || undefined,
    imageCount: result.imageCount,
    footnoteCount: result.footnoteCount,
    wechatValidation: validation.length ? validation : "passed",
  };
  console.log(JSON.stringify(report, null, 2));

  if (opts.publish || opts.uploadDryRun) {
    runUpload(repoRoot, htmlPath, {
      title,
      author,
      summary,
      account: frontmatter.account,
      cover: frontmatter.cover,
    }, opts);
  }
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
