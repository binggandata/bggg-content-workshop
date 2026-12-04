---
name: bggg-creator-md2X
description: |
  Publish Markdown articles to X (Twitter) Articles editor with proper formatting. Use when user wants to publish a Markdown file/URL to X Articles, sync local Markdown and media to an X draft, or test X Article publishing. Handles cover upload, rich-text conversion, body image upload, preview, and verification. Draft only by default.
---

# BGGG Creator Md2X

把本地 Markdown 文章同步到 X Articles 草稿箱。默认只创建草稿和打开 Preview，**禁止自动发布**。

## 成功经验定版

这次稳定成功的链路不是“纯 CDP”，而是：

```text
本地 Markdown
  → md-to-html.ts 解析标题、封面、正文图片
  → CDP 连接当前已登录 Chrome 的正确 browserContext
  → CDP 创建/最大化 X Articles 标签页
  → CDP 上传封面并点击 Apply
  → CDP 粘贴富文本 HTML
  → 正文图片：复制图片到系统剪贴板
  → Playwright connectOverCDP 附着同一个 Chrome
  → page.keyboard.press("Meta+V") 在占位符位置真实粘贴
  → 等待 X 上传/自动保存
  → 验证占位符为 0、图片数正确、预览页可见
```

关键结论：

- 不用 `launchPersistentContext` 打开同一个 profile，会和正在使用的 Chrome profile lock 冲突。
- 可以用 `chromium.connectOverCDP()` 附着当前 Chrome；它继承同一个窗口、同一个账号、同一个 profile。
- 正文图片不要走 X 的 Insert 菜单，也不要用 synthetic `ClipboardEvent` 携带 File；X Articles 保存不稳定。
- 可靠方法是“复制图片到系统剪贴板 + 真实 `Meta+V` 粘贴”。macOS `osascript` 可能没有辅助功能权限，所以必须有 Playwright 键盘 fallback。
- 每张图片粘贴后，要等图片块出现，再额外等待 X 后台上传和自动保存。太快处理下一张会导致光标跳位或媒体块丢失。

## Prerequisites

- Chrome 已开启 Remote debugging，且用户已经登录 X / Twitter。
- 至少打开过一个 `x.com` 页面，方便脚本定位正确的 `browserContextId`。
- X 账号具备 Articles 权限。
- Bun runtime。
- `scripts/node_modules` 中有 `playwright-core`；如缺失，在 `scripts/` 下执行 `bun install`。

默认 Chrome profile（脚本按系统自动选）：

```text
macOS:   ~/Library/Application Support/Google/Chrome
Windows: %LOCALAPPDATA%\Google\Chrome\User Data
Linux:   ~/.config/google-chrome
```

## Scripts

```text
scripts/
├── x-article.ts              # 主流程：Markdown → X Articles 草稿
├── md-to-html.ts             # Markdown → X HTML + XIMGPH_N 图片占位符
├── x-utils.ts                # CDP 连接、Chrome profile、clipboard helper
├── copy-to-clipboard.ts      # 复制图片/HTML 到系统剪贴板
├── paste-from-clipboard.ts   # 真实粘贴；macOS 优先 osascript，失败则 Playwright connectOverCDP
└── package.json              # 含 playwright-core
```

主命令：

```bash
cd {skills}/bggg-creator-md2X/scripts   # {skills} 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）
bun x-article.ts <markdown_file> \
  --connect-only \
  --screenshot /path/to/x-preview.png
# 要指定 Chrome profile 时加 --profile "<profile 目录>"，不加就用上面的默认目录
```

常用参数：

- `--title <title>`：覆盖 frontmatter 标题。
- `--cover <image>`：覆盖封面图。
- `--profile <dir>`：Chrome profile 根目录。
- `--connect-only`：只连接已运行 Chrome，不新开浏览器。
- `--screenshot <path>`：保存 Preview 截图。
- `--submit`：发布。**不要用，除非用户明确要求。**

## Markdown 解析规则

- 标题优先级：`--title` → frontmatter `title` → Markdown H1 → 文件名。
- 封面优先级：`--cover` → frontmatter `cover_image/coverImage/cover/image/featureImage` → Markdown 同级目录 `cover.png/jpg/webp` → `assets/cover.png/jpg/webp` → 第一张正文图。
- 正文图片会转换为 `XIMGPH_1`、`XIMGPH_2` 等占位符，后续按数字顺序替换。

## Workflow

1. Parse Markdown，生成 HTML、封面路径、正文图片列表。
2. 读取 `{profileDir}/DevToolsActivePort`，拼出 browser WebSocket。
3. 精确匹配 `x.com` / `twitter.com` hostname，找到已登录 X 的 `browserContextId`。
4. 关闭旧的 `x.com/compose/articles` 标签页，创建新 X Articles 标签页。
5. `Browser.setWindowBounds(... maximized ...)` 最大化窗口，避免 X 响应式布局隐藏 create 按钮。
6. 点击空状态 Write 或右上角 `aria-label="create"` 新建文章。
7. 封面：点击 Add photos or video → `DOM.setFileInputFiles` → 等 Apply → 点击 Apply → 等 modal 关闭。
8. 标题：`Input.insertText`。
9. 正文：对 DraftJS editor 派发 HTML paste event。
10. 正文图片逐张处理：
    - TreeWalker 找到精确 `XIMGPH_N`，Range 选中。
    - `execCommand('delete')` 删除占位符，保留当前位置。
    - `copy-to-clipboard.ts image <path>` 复制图片。
    - 激活当前文章 tab，并通过 `paste-from-clipboard.ts` 发送真实 `Meta+V`。
    - 等正文图片数增加。
    - 等图片加载完成，再固定等 X 上传/自动保存。
11. 最终验证：占位符为 0，正文图片数不少于 Markdown 图片数。
12. Blur editor，等待保存，打开 Preview，按需截图。

## Critical Rules

1. **Never auto-publish**：默认只生成草稿和预览。
2. **Do not launch same profile with Playwright**：不要用 `launchPersistentContext` 指向日常 Chrome profile。
3. **Use Playwright only as CDP attachment**：`connectOverCDP` 用来对当前 Chrome 发真实键盘粘贴。
4. **Do not use Insert menu for body images**：正文图只走剪贴板粘贴。
5. **Do not focus after deleting placeholder**：`editor.focus()` 会把光标带到文末。
6. **Wait after every image**：每张图检测到图片块后继续等上传/自动保存，再进入下一张。
7. **Verify preview, not just editor**：最终要检查 Preview 里的 `pbs.twimg.com/media` 图片。
8. **Close stale article tabs**：避免附着到旧草稿或旧 preview。

## Troubleshooting

### `DevToolsActivePort` 存在但 `/json/version` 404

Chrome 的 Remote debugging 设置页有时只开放 browser WebSocket，不响应 `/json/version`。优先直接读 `DevToolsActivePort` 中的端口和 path，连接：

```text
ws://127.0.0.1:{port}{path}
```

不要因为短超时探活失败就丢弃这个地址；直接让主连接尝试它，失败时再报错。

如果 browser WebSocket 也超时，说明 endpoint 已经僵住。表现通常是：

- `Local State` 中 `devtools.remote_debugging.user-enabled=true`
- `127.0.0.1:9222` 仍在 LISTEN
- `DevToolsActivePort` 文件 mtime 很旧
- WebSocket 握手或 `Target.getTargets` 不返回

处理方式：打开 `chrome://inspect/#remote-debugging`，把 remote debugging 关掉再打开，或重启 Chrome 后重新勾选。等 `DevToolsActivePort` mtime 刷新后再运行。

### `Editor not found`

- 当前页面可能停在草稿列表，需要点击右上角 `create`。
- 窗口太窄可能隐藏按钮；先最大化窗口。
- X 登录态或 Articles 权限异常。

### 封面上传后停在裁剪弹窗

- 等待 `Apply` 按钮，匹配 `data-testid="applyButton"`、按钮文本 `Apply`、或 aria-label。
- 点击 Apply 后必须等 modal 关闭。

### 正文图片粘贴失败

- 确认 `copy-to-clipboard.ts image` 成功。
- `osascript` 失败是正常情况，macOS 可能拒绝 `System Events` 按键。Windows 上没有 osascript，直接走 PowerShell 发 Ctrl+V，失败再走 Playwright。
- 确认 `playwright-core` 已安装，`paste-from-clipboard.ts` 会用 `connectOverCDP` fallback 发送粘贴键（macOS `Meta+V`，Windows / Linux `Control+V`）。

### 编辑器里有图，预览里没图

- 等待不够。必须在每张图片后等待 X 后台上传和 autosave。
- 最终打开 Preview 后，再检查图片是否已经是 `pbs.twimg.com/media/...`。

### 图片全跑到文末

- 删除占位符后不要调用 `editor.focus()`。
- 粘贴前必须保持 Range selection/caret 在占位符删除后的原位置。
