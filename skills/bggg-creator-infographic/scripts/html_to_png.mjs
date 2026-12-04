#!/usr/bin/env node

/**
 * HTML 信息图转 PNG
 * 使用 Puppeteer 精确截取 .container 元素，确保内容完整无截断。
 *
 * Usage:
 *   node html_to_png.mjs <input.html> [output.png]
 *   如果不指定 output，自动使用与 input 同名的 .png 文件（同目录）
 */

import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';
import { pathToFileURL } from 'url';

async function htmlToPng(inputHtml, outputPng) {
  // 解析输入路径
  const inputPath = path.resolve(inputHtml);
  if (!fs.existsSync(inputPath)) {
    console.error(`Error: HTML file not found: ${inputPath}`);
    process.exit(1);
  }

  // 解析输出路径（默认同名同目录）
  let outputPath;
  if (outputPng) {
    outputPath = path.resolve(outputPng);
  } else {
    const dir = path.dirname(inputPath);
    const base = path.basename(inputPath, '.html');
    outputPath = path.join(dir, `${base}.png`);
  }

  console.log(`Converting HTML to PNG...`);
  console.log(`Input:  ${inputPath}`);
  console.log(`Output: ${outputPath}`);

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-web-security',
      '--font-render-hinting=none',       // 更清晰的字体渲染
    ],
  });

  const page = await browser.newPage();

  // 设置一个比 container 更大的视窗，让 container 完整居中显示
  await page.setViewport({ width: 1100, height: 1400, deviceScaleFactor: 2 });

  // 加载本地 HTML 文件
  await page.goto(pathToFileURL(inputPath).href, { waitUntil: 'networkidle0' });

  // 等待 Google Fonts 加载 + 渲染稳定
  await page.evaluate(() => document.fonts.ready);
  // 额外等待 2 秒让所有样式完全应用
  await new Promise(r => setTimeout(r, 2000));

  // 精确定位 .container 元素并截图
  const container = await page.$('.container');
  if (!container) {
    console.error('Error: .container element not found in HTML');
    await browser.close();
    process.exit(1);
  }

  await container.screenshot({
    path: outputPath,
    type: 'png',
    omitBackground: false,
  });

  await browser.close();

  // 验证输出
  if (fs.existsSync(outputPath)) {
    const stats = fs.statSync(outputPath);
    console.log(`\n✅ Screenshot generated successfully`);
    console.log(`📁 File: ${outputPath}`);
    console.log(`📏 Size: ${stats.size} bytes`);
  } else {
    console.error('❌ Failed to generate screenshot');
    process.exit(1);
  }
}

// CLI 入口
const args = process.argv.slice(2);
if (args.length < 1) {
  console.log('Usage: node html_to_png.mjs <input.html> [output.png]');
  console.log('If output.png not provided, uses same name as input with .png extension');
  process.exit(1);
}

htmlToPng(args[0], args[1]).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
