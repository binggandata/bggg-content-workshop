# B站 / Bilibili (bilibili.com) — 站点操作经验

## 平台特征

- **内容形态**：视频（中长视频为主）+ 弹幕 + 评论 + 专栏文章
- **反爬等级**：低。公开 API 免登录可用，搜索页也免登录
- **登录要求**：搜索和浏览不需要登录
- **URL 格式**：
  - 搜索页：`https://search.bilibili.com/all?keyword={query}&order=totalrank`
  - 视频页：`https://www.bilibili.com/video/{bvid}`
  - 公开 API：`https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword={query}`

## 搜索技巧（2026-04-18 实测）

### 关键结论

**B站公开 API 是最可靠的方式，免登录、返回结构化 JSON。** CDP 和 Playwright 都是不必要的。

### 公开 API（推荐）

```
# 视频搜索
https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword={encoded_query}&page=1&page_size=20

# 综合搜索
https://api.bilibili.com/x/web-interface/search/all/v2?keyword={encoded_query}&page=1
```

**返回字段**：
- `title`：视频标题（含 `<em>` 高亮标签，需清理）
- `author`：UP 主名称
- `play`：播放量（字符串，如 `"1.2万"`，需解析中文数字）
- `video_review`：弹幕数
- `review`：评论数
- `favorites`：收藏数
- `duration`：时长（格式 `"HH:MM:SS"` 或 `"MM:SS"`）
- `arcurl`：视频链接
- `description`：视频描述
- `pubdate`：发布时间戳

**注意**：`play` 字段返回中文格式（如 `1.2万`），hotspot.py 中的 `_parse_play_count()` 已处理。

### hotspot.py 降级策略

1. **公开 API**（上述接口）→ **主力，零配置，通常成功**
2. **Playwright 备用**（search.bilibili.com 页面爬虫）→ 极少需要

实测公开 API 对各类话题均返回 10-20 条结果。

## CDP 提取流程（仅在 API 失败时使用）

### 搜索结果页

1. **导航**：`/new?url=https://search.bilibili.com/all?keyword={encoded_query}&order=totalrank`
2. **等待 3 秒**
3. **提取内容**：

```javascript
// 搜索结果页 innerText
const main = document.querySelector('.search-content') || document.body;
main.innerText.substring(0, 8000)
```

搜索结果页包含：
- 视频标题 + UP 主名
- 播放量 + 弹幕数 + 发布时间
- 视频描述摘要
- 视频时长

### 数据格式对齐

```
**B站{N}** @{UP主} | {播放}播放 {弹幕}弹幕 {评论}评 | {时长} | {发布日期}
  {视频标题}
  {视频描述摘要}
  https://www.bilibili.com/video/{bvid}
```

## 中文数字解析

B站 API 返回的播放量使用中文数字格式，解析规则：
- `1.2万` → `12000`
- `103.5万` → `1035000`
- `2.3亿` → `230000000`
- `8956` → `8956`（纯数字不变）

hotspot.py 的 bilibili.py 模块已内置 `_parse_play_count()` 处理此逻辑。

## 注意事项

- B站 API 无需 Cookie 或 API Key，是所有中文平台中最友好的
- 搜索结果按综合排序（`order=totalrank`），也支持 `order=pubdate`（最新）、`order=click`（播放量）
- 标题中的 `<em class="keyword">` 标签需要清理（`re.sub(r"<[^>]+>", "", title)`）
- 专栏文章搜索用 `search_type=article`，但视频搜索覆盖大部分需求
