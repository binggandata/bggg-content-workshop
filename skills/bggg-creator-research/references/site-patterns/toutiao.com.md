# 今日头条 (toutiao.com) — 站点操作经验

## 平台特征

- **内容形态**：新闻资讯 + 图文 + 短视频 + 微头条
- **反爬等级**：低。公开接口免登录可用
- **登录要求**：搜索和浏览不需要登录
- **URL 格式**：
  - 搜索页：`https://so.toutiao.com/search?keyword={query}`
  - 内容 API：`https://www.toutiao.com/api/search/content/?keyword={query}&count=20&offset=0`
  - 热榜 API：`https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc`

## 搜索技巧（2026-04-18 实测）

### 关键结论

**头条公开 API 可用但对小众话题经常返回空结果（`"data": null`）。** 热榜接口稳定。CDP 搜索页是更可靠的获取搜索结果的方式。

### 公开 API

```
# 内容搜索 API
https://www.toutiao.com/api/search/content/?keyword={encoded_query}&count=20&offset=0
Header: User-Agent, Referer: https://www.toutiao.com/, Cookie: tt_webid=1

# 热榜 API（稳定）
https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc
```

**内容搜索 API 的坑**：
- 对小众/英文话题（如「Claude Code」）返回 `{"data": null}`
- `data.get("data", [])` 在 Python 中返回 None（不是 `[]`），因为 key 存在但 value 为 null
- **必须用 `(data.get("data") or [])` 模式**，已在 toutiao.py 中修复

### 热榜接口

热榜 API 稳定返回 50+ 条热点话题，每条包含：
- `Title`：标题
- `Abstract`：摘要
- `Url`：链接
- `HotValue`：热度值

hotspot.py 会用关键词匹配热榜中的相关话题。

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://so.toutiao.com/search?keyword={encoded_query}`
2. **等待 3 秒**
3. **提取内容**：

```javascript
// 搜索结果页 innerText
const main = document.querySelector('.s-result-list') || document.body;
main.innerText.substring(0, 8000)
```

搜索结果页包含：
- 文章标题 + 来源媒体
- 发布时间
- 摘要内容
- 文章链接

### 数据格式对齐

```
**头条{N}** {来源媒体} | {时间}
  {文章标题}
  {摘要}
  https://www.toutiao.com/article/{article_id}/
```

## hotspot.py 降级策略

1. **公开内容搜索 API** → 小众话题常返回 null
2. **公开热榜 API** → 稳定，但只能匹配热门话题
3. **CDP 搜索页** → 兜底，覆盖面最广

## 注意事项

- 头条的搜索结果质量偏向时效性新闻，深度内容少
- 热榜数据对热门话题有价值，对小众话题无用
- API 返回的 `publish_time` 是 Unix 时间戳，需 `datetime.fromtimestamp()` 转换
- 文章标题可能含 HTML 标签（`<em>` 高亮），需 `re.sub(r"<[^>]+>", "", title)` 清理
- `NoneType` 是头条 API 最常见的 crash 源 — 任何 `.get()` 结果都要用 `or` 兜底
