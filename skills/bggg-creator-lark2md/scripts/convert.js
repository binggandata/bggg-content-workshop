#!/usr/bin/env node
/**
 * bggg-creator-lark2md/scripts/convert.js
 *
 * Converts `lark-cli docs +fetch` JSON output to clean Markdown.
 * Extracts image tokens for subsequent download via `docs +media-download`.
 *
 * Usage:
 *   node convert.js --input fetch.json --output-dir ./out [--slug my-article]
 *
 * Outputs:
 *   {output-dir}/{slug}.md          — clean Markdown with image refs
 *   {output-dir}/_image_tokens.json — list of {token, filename} for download
 */

const fs = require("fs");
const path = require("path");

// ── CLI args ────────────────────────────────────────────────────────────────
function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { slug: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--input" && args[i + 1]) opts.input = args[++i];
    else if (args[i] === "--output-dir" && args[i + 1]) opts.outputDir = args[++i];
    else if (args[i] === "--slug" && args[i + 1]) opts.slug = args[++i];
    else if (args[i] === "--help" || args[i] === "-h") {
      console.log(`Usage: node convert.js --input <fetch.json> --output-dir <dir> [--slug <name>]`);
      process.exit(0);
    }
  }
  if (!opts.input || !opts.outputDir) {
    console.error("Error: --input and --output-dir are required");
    process.exit(1);
  }
  return opts;
}

// ── Markdown cleaning ───────────────────────────────────────────────────────

/**
 * Convert Feishu custom tags in the markdown to standard Markdown.
 * Returns { markdown, imageTokens: [{token, filename}] }
 */
function convertFeishuMarkdown(raw, title) {
  const imageTokens = [];
  let imgIndex = 0;

  let md = raw;

  // 1) Images: <image token="xxx" .../> → ![图片 N](img_NNN_xxx.png)
  md = md.replace(/<image\s+token="([^"]+)"[^/]*\/>/g, (_, token) => {
    imgIndex++;
    const num = String(imgIndex).padStart(3, "0");
    const prefix = token.slice(0, 8);
    const filename = `img_${num}_${prefix}.png`;
    imageTokens.push({ token, filename });
    return `![图片 ${imgIndex}](assets/${filename})`;
  });

  // 2) Callouts → blockquote
  md = md.replace(/<callout[^>]*>\n?/g, "> ");
  md = md.replace(/<\/callout>\n?/g, "\n");

  // 3) Quote containers → blockquote
  md = md.replace(/<quote-container>\n?/g, "> ");
  md = md.replace(/<\/quote-container>\n?/g, "\n");

  // 4) Grid/column — flatten, remove tags
  md = md.replace(/<grid[^>]*>\n?/g, "");
  md = md.replace(/<\/grid>\n?/g, "");
  md = md.replace(/<column[^>]*>\n?/g, "");
  md = md.replace(/<\/column>\n?/g, "");

  // 5) Text color tags — keep content, drop tag
  md = md.replace(/<text[^>]*>([\s\S]*?)<\/text>/g, "$1");

  // 6) File attachments
  md = md.replace(
    /<view[^>]*>\s*<file\s+token="([^"]+)"\s+name="([^"]+)"[^/]*\/>\s*<\/view>/g,
    (_, token, name) => `**[附件: ${name}]** *(token: ${token})*`
  );

  // 7) Whiteboard
  md = md.replace(/<whiteboard\s+token="([^"]+)"[^/]*\/>/g, "*(画板: $1)*");

  // 8) Lark tables — simplified conversion
  // Remove lark-table, lark-tr, lark-td tags but keep content
  md = md.replace(/<lark-table[^>]*>\n?/g, "\n");
  md = md.replace(/<\/lark-table>\n?/g, "\n");
  md = md.replace(/<lark-tr>\n?/g, "");
  md = md.replace(/<\/lark-tr>\n?/g, "\n");
  md = md.replace(/<lark-td>\n?/g, "");
  md = md.replace(/<\/lark-td>\n?/g, " | ");

  // 9) Clean up stray view tags (without file children)
  md = md.replace(/<view[^>]*>\n?/g, "");
  md = md.replace(/<\/view>\n?/g, "");

  // 10) Collapse 3+ consecutive blank lines to 2
  md = md.replace(/\n{4,}/g, "\n\n\n");

  // 11) Trim trailing whitespace per line
  md = md
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .trim();

  return { markdown: md, imageTokens };
}

// ── Main ────────────────────────────────────────────────────────────────────
function main() {
  const opts = parseArgs();

  // Read fetch result
  const raw = fs.readFileSync(opts.input, "utf8");
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error("Error: input is not valid JSON");
    process.exit(1);
  }

  // Extract fields — handle both direct data and wrapped response
  const payload = data.data || data;
  const title = payload.title || "Untitled";
  const mdContent = payload.markdown || "";
  const source = payload.source || "";

  if (!mdContent) {
    console.error("Error: no markdown content found in input");
    process.exit(1);
  }

  // Determine slug
  const slug = opts.slug || title.replace(/[^a-zA-Z0-9\u4e00-\u9fff]+/g, "-").slice(0, 60);

  // Ensure output dir
  fs.mkdirSync(opts.outputDir, { recursive: true });

  // Convert
  const { markdown, imageTokens } = convertFeishuMarkdown(mdContent, title);

  // Build final markdown with frontmatter
  const frontmatter = [
    "---",
    `title: "${title.replace(/"/g, '\\"')}"`,
    source ? `source: "${source}"` : null,
    "---",
    "",
  ]
    .filter(Boolean)
    .join("\n");

  const finalMd = frontmatter + "\n" + markdown + "\n";

  // Write markdown
  const mdPath = path.join(opts.outputDir, `${slug}.md`);
  fs.writeFileSync(mdPath, finalMd, "utf8");
  console.log(`Markdown saved: ${mdPath}`);

  // Write image tokens list
  const tokensPath = path.join(opts.outputDir, "_image_tokens.json");
  fs.writeFileSync(tokensPath, JSON.stringify(imageTokens, null, 2), "utf8");
  console.log(`Image tokens: ${tokensPath} (${imageTokens.length} images)`);

  // Summary
  console.log(`\nDone!`);
  console.log(`  Title: ${title}`);
  console.log(`  Images to download: ${imageTokens.length}`);
  console.log(`  Output: ${opts.outputDir}`);
}

main();
