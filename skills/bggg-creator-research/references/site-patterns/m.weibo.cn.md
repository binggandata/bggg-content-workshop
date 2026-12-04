# 微博 (m.weibo.cn) — 站点操作经验

## 平台特征

- **内容形态**：微博正文（140 字 / 长文）+ 图片/视频 + 转发链 + 评论
- **反爬等级**：中。桌面端 s.weibo.com 强制登录，移动端 m.weibo.cn 免登录
- **登录要求**：移动端搜索不强制登录（推荐）；桌面端 s.weibo.com 必须登录
- **URL 格式**：
  - 移动端搜索：`https://m.weibo.cn/search?containerid=100103type%3D1%26q%3D{query}`
  - 桌面端搜索：`https://s.weibo.com/weibo?q={query}`（需登录）
  - 微博详情：`https://m.weibo.cn/detail/{mid}`

## 搜索技巧（2026-04-18 实测）

### 关键结论

**永远用移动端 m.weibo.cn，不用桌面端 s.weibo.com。**

桌面端会弹登录弹窗遮挡内容，即使 CDP 有 Chrome 登录态也经常失效。移动端完全免登录，数据量相同。

### URL 构造

```
# 移动端综合搜索（推荐）
https://m.weibo.cn/search?containerid=100103type%3D1%26q%3D{encoded_query}

# 移动端 API（hotspot.py 使用的方式）
https://m.weibo.cn/api/container/getIndex?containerid=100103type%3D1%26q%3D{encoded_query}&page=1
```

**参数说明：**
- `containerid=100103type%3D1%26q%3D{query}` — URL 编码后的搜索参数
- `type=1` 表示综合搜索
- `page=1` API 分页参数

### Playwright MediaCrawler 降级

hotspot.py 对微博采用三级降级：
1. **微博 API**（需 WEIBO_ACCESS_TOKEN）→ 通常未配置
2. **Playwright MediaCrawler**（m.weibo.cn 移动端爬虫）→ **主力，零配置可用**
3. **公开接口**（m.weibo.cn API）→ 兜底

Playwright MediaCrawler 实测返回 10-12 条结果，包含完整互动数据。

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://m.weibo.cn/search?containerid=100103type%3D1%26q%3D{encoded_query}`
2. **等待 5 秒**（移动端加载较慢）
3. **提取内容**：

```javascript
// 移动端搜索结果 innerText
const main = document.querySelector('.card-list') || document.body;
main.innerText.substring(0, 8000)
```

移动端搜索结果页包含：
- 用户昵称 + 认证标识
- 微博正文（含 #话题# 标签）
- 转发/评论/点赞数
- 发布时间
- 图片缩略图（innerText 不含图片，需截图）

### 数据格式对齐

```
**微博{N}** @{用户名} | {转发}转 {评论}评 {点赞}赞 | {时间}
  {微博正文}
  https://m.weibo.cn/detail/{mid}
```

## 注意事项

- 移动端页面结构简单，innerText 质量高（无广告干扰）
- 长微博在移动端默认展开（桌面端需点击「展开」）
- 热搜话题可通过 `https://m.weibo.cn/api/container/getIndex?containerid=106003type%3D25%26t%3D3%26disable_hot%3D1%26filter_type%3Drealtimehot` 获取
- 搜索结果默认按综合排序，无法切换为时间排序（移动端限制）
- 图片内容需要截图分析，innerText 不含图片 URL
