#!/usr/bin/env node
/**
 * bggg-creator-lark2md/scripts/download-images.js
 *
 * Reads _image_tokens.json and downloads all images via `docs +media-download`.
 *
 * Usage:
 *   node download-images.js --dir ./output-dir [--as user]
 *
 * Expects _image_tokens.json in the target directory (produced by convert.js).
 */

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { as: "user" };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dir" && args[i + 1]) opts.dir = args[++i];
    else if (args[i] === "--as" && args[i + 1]) opts.as = args[++i];
    else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node download-images.js --dir <output-dir> [--as user|bot]");
      process.exit(0);
    }
  }
  if (!opts.dir) {
    console.error("Error: --dir is required");
    process.exit(1);
  }
  return opts;
}

function main() {
  const opts = parseArgs();
  const tokensFile = path.join(opts.dir, "_image_tokens.json");

  if (!fs.existsSync(tokensFile)) {
    console.error(`Error: ${tokensFile} not found. Run convert.js first.`);
    process.exit(1);
  }

  const tokens = JSON.parse(fs.readFileSync(tokensFile, "utf8"));
  console.log(`Found ${tokens.length} images to download.\n`);

  // Ensure assets/ subdirectory exists
  const assetsDir = path.join(opts.dir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const { token, filename } of tokens) {
    // Strip extension for --output (docs +media-download auto-detects)
    const nameWithoutExt = filename.replace(/\.\w+$/, "");
    const possibleFiles = [filename, nameWithoutExt + ".png", nameWithoutExt + ".jpg", nameWithoutExt + ".jpeg", nameWithoutExt + ".webp", nameWithoutExt + ".gif", nameWithoutExt + ".svg"];

    // Skip if already downloaded
    const exists = possibleFiles.some((f) => {
      const fp = path.join(assetsDir, f);
      return fs.existsSync(fp) && fs.statSync(fp).size > 100;
    });

    if (exists) {
      process.stdout.write(`  [skip] ${filename}\n`);
      skipped++;
      continue;
    }

    process.stdout.write(`  [download] ${token.slice(0, 12)}... → ${nameWithoutExt}`);

    try {
      const cmd = `lark-cli docs +media-download --token "${token}" --output "${nameWithoutExt}" --as ${opts.as}`;
      const result = execSync(cmd, {
        cwd: assetsDir,
        timeout: 30000,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });

      // Check actual saved file — scan assets dir for any file starting with our base name
      const allFiles = fs.readdirSync(assetsDir);
      const saved = allFiles.find((f) => {
        if (!f.startsWith(nameWithoutExt + ".")) return false;
        const fp = path.join(assetsDir, f);
        return fs.statSync(fp).size > 100;
      });

      if (saved) {
        const size = fs.statSync(path.join(assetsDir, saved)).size;
        const sizeKB = Math.round(size / 1024);
        process.stdout.write(` → ${saved} (${sizeKB} KB)\n`);
        downloaded++;
      } else {
        process.stdout.write(` → FAILED (no file created)\n`);
        failed++;
      }
    } catch (err) {
      process.stdout.write(` → ERROR: ${err.message.split("\n")[0]}\n`);
      failed++;
    }
  }

  console.log(`\nSummary: ${downloaded} downloaded, ${skipped} skipped, ${failed} failed`);

  // Fix markdown references if any filenames differ from expected
  fixMarkdownRefs(opts.dir);

  // Clean up tokens file
  // (keep it for re-runs)
}

/**
 * After download, actual filenames may differ from expected (.png vs .jpg).
 * Scan the directory and fix markdown references.
 */
function fixMarkdownRefs(dir) {
  const assetsDir = path.join(dir, "assets");
  if (!fs.existsSync(assetsDir)) return;

  const mdFiles = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));

  for (const mdFile of mdFiles) {
    const mdPath = path.join(dir, mdFile);
    let content = fs.readFileSync(mdPath, "utf8");
    let changed = false;

    // Find all image references (with or without assets/ prefix)
    const refs = content.match(/(?:assets\/)?img_\d{3}_\w+\.\w+/g) || [];

    for (const ref of refs) {
      const bareFilename = ref.replace(/^assets\//, "");
      const expectedPath = path.join(assetsDir, bareFilename);

      // Ensure the ref uses assets/ prefix
      if (!ref.startsWith("assets/")) {
        if (fs.existsSync(expectedPath)) {
          content = content.replace(new RegExp(ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), `assets/${bareFilename}`);
          changed = true;
          continue;
        }
      }

      if (fs.existsSync(expectedPath)) continue; // file exists, all good

      // Try other extensions
      const base = bareFilename.replace(/\.\w+$/, "");
      const actual = fs
        .readdirSync(assetsDir)
        .find((f) => f.startsWith(base + ".") && !f.endsWith(".md"));

      if (actual && actual !== bareFilename) {
        const oldRef = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        content = content.replace(new RegExp(oldRef, "g"), `assets/${actual}`);
        changed = true;
      }
    }

    if (changed) {
      fs.writeFileSync(mdPath, content, "utf8");
      console.log(`Fixed image references in ${mdFile}`);
    }
  }
}

main();
