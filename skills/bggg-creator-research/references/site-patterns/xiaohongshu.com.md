# 小红书 (xiaohongshu.com / xhslink.com) — 站点操作经验

## 平台特征

- **内容形态**：图文笔记（1-18 张图 + 文字）+ 视频笔记
- **反爬等级**：高。频繁自动化操作会触发验证码或封号
- **登录要求**：搜索结果页可匿名浏览，但详情页和评论区通常要求登录态
- **URL 格式**：
  - 搜索页：`https://www.xiaohongshu.com/search_result?keyword={编码后关键词}&source=web_search_result_notes`
  - 笔记页：`https://www.xiaohongshu.com/explore/{note_id}`
  - 短链：`https://xhslink.com/{short_id}` → 302 重定向到笔记页

## 重要发现（2026-04-06 实测）

- **xsec_token 必需**：搜索结果页的链接格式为 `/search_result/{noteId}?xsec_token=...`，必须带 token 才能正常打开详情页。直接访问 `/explore/{noteId}` 会被 302 重定向到推荐首页
- **正确的详情页打开方式**：从搜索结果页提取带 `xsec_token` 的完整 URL，用 `/new` 打开新 tab
- **正文提取噪音**：页面 `<p>` 和 `<span>` 标签会包含页脚的 ICP 备案信息等法律声明，提取时需过滤掉包含「沪ICP备」「营业执照」等关键词的段落
- **互动数据位置**：点赞/收藏/评论数在详情页底部，以重复的 `<span>` 数字对出现（如 `757, 757, 658, 658, 36, 36`），取最后三对即为 赞/藏/评

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://www.xiaohongshu.com/search_result?keyword={encodeURIComponent(keyword)}&source=web_search_result_notes`
2. **等待加载**：检查 `/info` 的 readyState 为 complete
3. **滚动加载更多**：`/scroll?direction=bottom`，重复 2-3 次，每次间隔 1-2 秒
4. **提取笔记卡片**：

```javascript
// /eval 提取搜索结果卡片
Array.from(document.querySelectorAll('section.note-item, [data-note-id]')).map(card => {
  const link = card.querySelector('a[href*="/explore/"]') || card.querySelector('a');
  const title = card.querySelector('.title, .note-title, h3')?.textContent?.trim() || '';
  const author = card.querySelector('.author-wrapper .name, .user-name')?.textContent?.trim() || '';
  const likes = card.querySelector('.like-wrapper .count, .engagement .like')?.textContent?.trim() || '0';
  const href = link?.href || '';
  const noteId = href.match(/explore\/([a-f0-9]+)/)?.[1] || '';
  const cover = card.querySelector('img')?.src || '';
  return { noteId, title, author, likes, href, cover };
}).filter(n => n.noteId)
```

**注意**：小红书前端选择器可能随版本变化。如上述选择器失效，使用截图 + 视觉分析定位正确元素，并更新本经验文件。

### 笔记详情页

1. **导航**：`/navigate?target={ID}&url=https://www.xiaohongshu.com/explore/{noteId}`
2. **等待内容加载**：检查 `document.querySelector('.note-content, #detail-desc')` 存在
3. **提取文字内容**：

```javascript
// /eval 提取笔记正文
(() => {
  const title = document.querySelector('#detail-title, .title')?.textContent?.trim() || '';
  const desc = document.querySelector('#detail-desc, .note-text, .content .desc')?.textContent?.trim() || '';
  const tags = Array.from(document.querySelectorAll('.tag, #hash-tag a')).map(t => t.textContent.trim());
  const author = document.querySelector('.user-name, .author .name')?.textContent?.trim() || '';
  const date = document.querySelector('.date, .publish-date, time')?.textContent?.trim() || '';
  const likeCount = document.querySelector('.like-wrapper .count, [data-type="like"] .count')?.textContent?.trim() || '0';
  const collectCount = document.querySelector('.collect-wrapper .count, [data-type="collect"] .count')?.textContent?.trim() || '0';
  const commentCount = document.querySelector('.chat-wrapper .count, [data-type="chat"] .count')?.textContent?.trim() || '0';
  return { title, desc, tags, author, date, likeCount, collectCount, commentCount };
})()
```

4. **提取图片（关键差异化能力）**：

```javascript
// /eval 获取所有图片（含轮播中未展示的）
Array.from(document.querySelectorAll('.swiper-slide img, .carousel img, .note-slider img, .note-image img')).map(img => {
  // 优先取高清 src，过滤缩略图
  const src = img.dataset?.src || img.src || '';
  // 小红书图片 URL 通常含 /spectrum/ 或 sns-webpic-qc
  return src;
}).filter(s => s && !s.includes('avatar') && !s.includes('loading'))
```

5. **轮播翻页（B skill 的核心技巧）**：

小红书图文笔记的图片通过轮播展示，懒加载机制导致只有当前帧和相邻帧的图片 URL 可提取。需逐帧翻页：

```javascript
// /eval 获取轮播总数和当前索引
(() => {
  const indicators = document.querySelectorAll('.indicator span, .slide-indicator li, .carousel-indicator span');
  const total = indicators.length || document.querySelectorAll('.swiper-slide').length;
  const current = document.querySelector('.indicator .active, .slide-indicator .active')?.dataset?.index || 0;
  return { total: total, current: Number(current) };
})()
```

然后循环点击「下一张」：
```
/clickAt?target={ID}  →  body: '.swiper-button-next, .carousel-next, .right-btn, [class*="next"]'
```

每次点击后等待 800ms（让图片加载），再执行图片 URL 提取。循环 `total - 1` 次覆盖所有帧。

6. **提取评论**：

```javascript
// /eval 提取热门评论（过滤垃圾）
Array.from(document.querySelectorAll('.comment-item, .comment-inner')).slice(0, 10).map(c => {
  const text = c.querySelector('.content, .comment-text')?.textContent?.trim() || '';
  const user = c.querySelector('.name, .user-name')?.textContent?.trim() || '';
  const likes = c.querySelector('.like .count, .like-count')?.textContent?.trim() || '0';
  return { user, text, likes: Number(likes.replace(/[^\d]/g, '') || 0) };
}).filter(c => {
  // 过滤垃圾评论
  const spam = /私我|私聊|加v|加微|dd|滴滴|求链接|怎么买|多少钱/i;
  return c.text.length > 2 && !spam.test(c.text);
}).sort((a, b) => b.likes - a.likes)
```

### 图片下载（可选，用于多模态分析）

如果需要对图片进行视觉分析（如提取设计灵感、产品图、数据图表）：

1. 通过 `/eval` 获取所有图片 URL
2. 用 curl 下载到本地临时目录：
   ```bash
   mkdir -p /tmp/xhs-images/{noteId}
   curl -o /tmp/xhs-images/{noteId}/img_{i}.webp "{imageUrl}"
   ```
3. 用 Read 工具读取图片进行视觉分析
4. 分析完毕后删除临时文件

## 重要发现（2026-04-18 实测 — 搜索页内模态弹窗模式）

前次（2026-04-06）的发现仍然有效（xsec_token 等），但在实际大批量提取中，发现了更可靠的交互模式：

### 模态弹窗 > 新 Tab 导航

- **不要用 `/navigate` 或 `/new` 打开 `/explore/{noteId}`** — 会被 302 到首页
- **正确方式**：在搜索结果页内点击笔记卡片 → 触发 SPA 模态弹窗（左图右文布局）
- 模态弹窗包含完整的笔记内容（标题、正文、标签、日期、互动数据、评论区）

### 三种点击方式（按可靠度排序）

1. **`a.cover` link.click()**：`section.querySelector('a.cover').click()` — 最稳定，推荐首选
2. **MouseEvent dispatch**：对 `img` 元素分发 `mousedown` / `mouseup` / `click` — 部分笔记需要
3. **CDP clickAt**：`/clickAt?target={ID}` + CSS 选择器 — 兜底方案

如果方法 A 点击后 3 秒模态未出现，依次尝试 B、C。

### 文本提取最佳实践

```javascript
// 一次性获取模态弹窗右侧面板的全部文本（含正文、标签、评论）
const panel = document.querySelector('.interaction-container') || document.querySelector('.note-container');
const fullText = panel ? panel.innerText : '';
```

- `.interaction-container` 或 `.note-container` 的 `innerText` 包含所有结构化文本
- 不需要分别提取标题、正文、评论 — innerText 一次搞定，然后用 AI 解析结构
- 评论区内容也在 innerText 中，无需额外操作

### 关闭模态

```javascript
document.querySelector('.close-circle').click();
```

等待 1-2 秒再操作下一篇。

### 截图 + 视觉分析（图片笔记）

图片笔记的轮播图在模态左侧。如需分析图片内容：
```bash
curl -s "http://localhost:3456/screenshot?target={ID}&file=/tmp/xhs-note.png"
sips -Z 1400 /tmp/xhs-note.png --out /tmp/xhs-notes.png  # 缩小以节省 token
# macOS 用 sips；Windows / Linux 没有 sips 时跳过这一步直接读原图，或装 ImageMagick 用 magick <in> -resize 1400x1400 <out>；/tmp 在 Windows 上换成 %TEMP%
# 然后用 Read 工具读取截图进行视觉分析
```

这比逐帧翻页提取图片 URL 更可靠（因为轮播翻页需要精确的选择器，随版本变化易失效）。

### 视频笔记的处理

视频笔记（右下角有播放图标）点击后可能不弹出模态，而是直接导航。对这类笔记：
- 跳过，或在单独 tab 中通过截图提取内容
- 视频笔记通常文字描述较少，优先提取图文笔记

## 反爬防护

- **节奏控制**：笔记详情页之间间隔 2-3 秒，不要连续快速打开
- **单次上限**：一次搜索建议提取 Top 10-15 篇笔记，不要贪多
- **登录态**：CDP 天然继承用户 Chrome 登录态，如遇限制请用户手动在 Chrome 中登录小红书
- **验证码**：如出现滑块验证，暂停自动化，提示用户手动完成验证后继续

## 数据格式对齐

提取的小红书数据须格式化为与其他平台一致的结构：

```
**XHS{N}** (score:{互动分}) @{作者} [{点赞}赞, {收藏}藏, {评论}评]
  {标题}
  {正文摘要（前200字）}
  标签: {#tag1} {#tag2}
  https://www.xiaohongshu.com/explore/{noteId}
  💬 热门评论 ({赞数} 赞): "{评论内容}"
  图片: {N} 张 | {视觉分析摘要，如有}
```

互动分计算：`score = likes * 1.0 + collects * 1.5 + comments * 2.0`（收藏和评论权重高于点赞，反映小红书社区特征）
