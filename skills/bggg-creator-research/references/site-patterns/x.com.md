# X / Twitter (x.com) — 站点操作经验

## 平台特征

- **内容形态**：短文本推文（280 字符限制）+ 图片/视频 + 引用推文
- **反爬等级**：高。API 收费，WebFetch 被屏蔽，需要 CDP 浏览器
- **登录要求**：必须登录才能搜索和浏览
- **URL 格式**：
  - 搜索页：`https://x.com/search?q={query}&src=typed_query&f=top`
  - 推文页：`https://x.com/{username}/status/{tweet_id}`

## 搜索技巧（2026-04-18 实测）

### URL 构造

```
# 热门排序（推荐，结果质量最高）
https://x.com/search?q="claude+code"+(amazon+OR+shopify+OR+ecommerce)&src=typed_query&f=top

# 最新排序
https://x.com/search?q="claude+code"+(amazon+OR+shopify)&src=typed_query&f=live
```

**关键技巧：**
- **用双引号精确匹配**：`"claude code"` 而非 `claude code`，否则 Claude 品牌推文会淹没结果
- **用 OR 组合业务关键词**：`(keyword1+OR+keyword2+OR+keyword3)`
- **用 `f=top` 热门排序**：结果质量远高于 `f=live`（最新）

### 常见陷阱

- 简单搜索如 `Claude Code ecommerce` 返回大量无关结果（Anthropic 官方推文、Claude Design 等）
- WebFetch 无法访问 x.com（被屏蔽）
- xAI API（通过 hotspot engine）经常 403，CDP 是更可靠的方式

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://x.com/search?q={encoded_query}&src=typed_query&f=top`
2. **等待 5 秒**（Twitter 首屏加载较慢）
3. **提取推文**：

```javascript
// 提取所有推文
const articles = document.querySelectorAll('article');
const tweets = [];
articles.forEach(a => {
  const text = a.innerText.trim();
  if (text.length > 50) tweets.push(text.substring(0, 500));
});
return JSON.stringify({count: tweets.length, tweets: tweets});
```

每条 `article` 的 `innerText` 包含：用户名、@handle、时间、正文、互动数据（回复/转发/赞/曝光）。

4. **滚动加载更多**：`/scroll?direction=bottom`，等待 3 秒后再次提取

### 数据格式对齐

```
**X{N}** @{handle} | {赞}赞 {转}转 {曝光}曝光 | {日期}
  {推文内容}
  https://x.com/{handle}/status/{id}
```

## 注意事项

- Twitter 搜索结果通常只有 5-20 条（不像小红书可以无限滚动）
- 推文内容短小，重点关注引用推文和线程（thread）中的长内容
- 推广推文（Promoted）混在结果中，提取时跳过带 "Promoted" 标记的
