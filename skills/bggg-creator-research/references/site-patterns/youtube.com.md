# YouTube (youtube.com) — 站点操作经验

## 平台特征

- **内容形态**：视频（短片/长视频/直播回放）+ 评论 + 字幕/transcript
- **反爬等级**：中。搜索页免登录可浏览，API 需 key
- **登录要求**：搜索和浏览不需要登录
- **URL 格式**：
  - 搜索页：`https://www.youtube.com/results?search_query={query}`
  - 按上传日期排序：`https://www.youtube.com/results?search_query={query}&sp=CAI%253D`
  - 视频页：`https://www.youtube.com/watch?v={video_id}`

## 搜索技巧（2026-04-18 实测）

### 关键结论

**hotspot.py 使用 yt-dlp 搜索，零配置可用且返回结构化数据。** CDP 仅在 yt-dlp 失败时作为降级。

### yt-dlp 搜索（hotspot.py 主力）

hotspot.py 内部调用 `yt-dlp "ytsearch{limit}:{query}"` 进行搜索，返回 JSON 格式结构化数据：
- `title`：视频标题
- `view_count`：播放量
- `like_count`：点赞数
- `comment_count`：评论数
- `channel`：频道名
- `upload_date`：上传日期
- `duration`：时长（秒）
- `webpage_url`：视频链接
- `description`：视频描述

### URL 排序参数

```
# 相关性排序（默认）
https://www.youtube.com/results?search_query={query}

# 上传日期排序
https://www.youtube.com/results?search_query={query}&sp=CAI%253D

# 观看次数排序
https://www.youtube.com/results?search_query={query}&sp=CAM%253D
```

## CDP 提取流程（仅在 yt-dlp 失败时使用）

### 搜索结果页

1. **导航**：`/new?url=https://www.youtube.com/results?search_query={encoded_query}&sp=CAI%253D`
2. **等待 5 秒**（YouTube 首屏加载含广告）
3. **提取内容**：

```javascript
// 搜索结果页完整信息
const main = document.querySelector('ytd-search') || document.querySelector('#contents') || document.body;
main.innerText.substring(0, 8000)
```

YouTube 搜索结果页 innerText 包含：
- 视频标题
- 频道名 + 认证标识
- 播放量 + 发布时间（相对，如「3 weeks ago」）
- 视频描述摘要（前 2 行）
- 视频时长

4. **滚动加载更多**：`/scroll?direction=bottom`，等待 3 秒

### 数据格式对齐

```
**YT{N}** @{频道名} | {播放量}播放 {点赞}赞 | {时长} | {上传日期}
  {视频标题}
  {描述摘要}
  https://www.youtube.com/watch?v={video_id}
```

## 注意事项

- yt-dlp 搜索偶尔因网络问题超时，默认 90 秒超时
- YouTube 搜索结果前几条通常是广告（标记为 "Ad"），CDP 提取时注意跳过
- 播放量格式为英文（`1.2M views`、`45K views`），hotspot.py 已处理
- YouTube Shorts 和普通视频混在搜索结果中，Shorts 时长 < 60 秒
- 字幕/transcript 获取需要额外工具（`yt-dlp --write-sub`），搜索阶段通常不需要
