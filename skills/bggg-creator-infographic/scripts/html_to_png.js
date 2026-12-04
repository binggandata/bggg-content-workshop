#!/usr/bin/env node

/**
 * HTML 信息图转 PNG
 * 使用 Puppeteer 精确截取 .container 元素，确保内容完整无截断。
 * 自动检测 .container 的 CSS 宽高来设置 viewport，适配任意比例。
 * 默认 @2x 高清输出，加 --1x 参数输出标准分辨率。
 *
 * Usage:
 *   node html_to_png.js <input.html> [output.png] [--1x]
 *   不指定 output 则自动与 input 同名同目录、扩展名改 .png
 */

const path = require('path');
const fs   = require('fs');

async function main() {
  // 动态查找 puppeteer —— 优先本地，然后全局 mermaid-cli 附带的
  let puppeteer;
  // 全局 node_modules 目录（npm root -g），Windows 上是 %APPDATA%\\npm\\node_modules
  let globalRoot = '';
  try {
    globalRoot = require('child_process')
      .execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'], shell: true })
      .toString().trim();
  } catch (_) { /* npm 不在 PATH 上 */ }
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const candidates = [
    'puppeteer',
    globalRoot && path.join(globalRoot, 'puppeteer'),
    globalRoot && path.join(globalRoot, '@mermaid-js', 'mermaid-cli', 'node_modules', 'puppeteer'),
    path.join(home, '.nvm', 'versions', 'node', process.version, 'lib', 'node_modules', '@mermaid-js', 'mermaid-cli', 'node_modules', 'puppeteer'),
  ].filter(Boolean);
  for (const c of candidates) {
    try { puppeteer = require(c); break; } catch (_) { /* next */ }
  }
  if (!puppeteer) {
    console.error('Error: Cannot find puppeteer. Install it: npm i -g puppeteer');
    process.exit(1);
  }

  // ── 参数处理 ──
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const flags = process.argv.slice(2).filter(a => a.startsWith('--'));

  if (args.length < 1) {
    console.log('Usage: node html_to_png.js <input.html> [output.png] [--1x]');
    process.exit(1);
  }

  const inputPath = path.resolve(args[0]);
  if (!fs.existsSync(inputPath)) {
    console.error(`Error: HTML file not found: ${inputPath}`);
    process.exit(1);
  }

  const outputPath = args[1]
    ? path.resolve(args[1])
    : path.join(path.dirname(inputPath), path.basename(inputPath, '.html') + '.png');

  // 默认 @2x，加 --1x 降为标准分辨率
  const scaleFactor = flags.includes('--1x') ? 1 : 2;

  console.log('Converting HTML → PNG …');
  console.log(`  Input:  ${inputPath}`);
  console.log(`  Output: ${outputPath}`);
  console.log(`  Scale:  ${scaleFactor}x`);

  // ── 启动浏览器：优先 CHROME_PATH，其次系统 Chrome / Edge，都没有就用 puppeteer 自带的 Chromium ──
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const chromeCandidates = [
    process.env.CHROME_PATH,
    ...(process.platform === 'darwin' ? [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ] : process.platform === 'win32' ? [
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ] : [
      '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    ]),
  ].filter(Boolean);
  const chromePath = chromeCandidates.find((p) => fs.existsSync(p));
  if (!chromePath) {
    console.log('  Chrome not found, using the Chromium bundled with puppeteer');
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    ...(chromePath ? { executablePath: chromePath } : {}),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--font-render-hinting=none'],
  });

  const page = await browser.newPage();

  // 先用一个大 viewport 加载页面，然后读取 .container 实际尺寸
  await page.setViewport({ width: 2000, height: 2000, deviceScaleFactor: scaleFactor });
  await page.goto(require('url').pathToFileURL(inputPath).href, { waitUntil: 'networkidle0', timeout: 15000 });

  // 等字体加载完毕
  await page.evaluate(() => document.fonts.ready);

  // 读取 .container 的 CSS 定义宽高
  const containerSize = await page.evaluate(() => {
    const el = document.querySelector('.container');
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      width: Math.ceil(parseFloat(style.width)),
      height: Math.ceil(parseFloat(style.height)),
    };
  });

  if (!containerSize) {
    console.error('Error: .container element not found');
    await browser.close();
    process.exit(1);
  }

  console.log(`  Canvas: ${containerSize.width}×${containerSize.height}px`);

  // 用 container 的精确尺寸 + 一些余量设置 viewport
  await page.setViewport({
    width: containerSize.width + 200,
    height: containerSize.height + 200,
    deviceScaleFactor: scaleFactor,
  });

  // 再等 2 秒确保所有 CSS 动画 / 渐变渲染稳定
  await new Promise(r => setTimeout(r, 2000));

  // ── 精确截取 .container 元素 ──
  const container = await page.$('.container');
  await container.screenshot({ path: outputPath, type: 'png' });
  await browser.close();

  // ── 验证 ──
  if (fs.existsSync(outputPath)) {
    const { size } = fs.statSync(outputPath);
    const expectedW = containerSize.width * scaleFactor;
    const expectedH = containerSize.height * scaleFactor;
    console.log(`\n✅ Done — ${(size / 1024).toFixed(0)} KB`);
    console.log(`   Dimensions: ${expectedW}×${expectedH}px (${scaleFactor}x)`);
    console.log(`📁 ${outputPath}`);
  } else {
    console.error('❌ Failed');
    process.exit(1);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
