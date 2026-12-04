# Reddit (reddit.com) — 站点操作经验

## 平台特征

- **内容形态**：帖子（标题 + 正文）+ 评论树（嵌套回复）
- **反爬等级**：中。登录态下 CDP 可用，WebFetch 经常被屏蔽
- **登录要求**：搜索和浏览不强制登录，但登录后体验更好（无弹窗干扰）
- **URL 格式**：
  - 搜索页：`https://www.reddit.com/search/?q={query}&sort=relevance&t=month`
  - 帖子页：`https://www.reddit.com/r/{subreddit}/comments/{post_id}/{slug}/`

## 搜索技巧（2026-04-18 实测）

### URL 构造

```
# 相关度排序，过去一个月
https://www.reddit.com/search/?q=claude+code+ecommerce+amazon&sort=relevance&t=month

# 全部时间
https://www.reddit.com/search/?q=claude+code+ecommerce&sort=relevance&t=all
```

**参数说明：**
- `sort=relevance`（推荐）/ `sort=top` / `sort=new` / `sort=comments`
- `t=month` / `t=year` / `t=all`（时间范围）

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://www.reddit.com/search/?q={query}&sort=relevance&t=month`
2. **等待 5 秒**
3. **提取内容**：

```javascript
// 一次性提取搜索结果页全部内容
const main = document.querySelector('main') || document.body;
return main.innerText.substring(0, 5000);
```

搜索结果页包含三个区域：
- **AI Answers 区**（顶部）：Reddit 自动生成的综合回答，引用多个帖子，质量很高
- **Posts 列表**：标题 + subreddit + 时间 + 投票数 + 评论数
- **相关社区侧栏**（右侧）：相关 subreddit 列表，可作为后续深入调研入口

```javascript
// 提取帖子链接
const posts = document.querySelectorAll('a[href*="/comments/"]');
const postData = [];
posts.forEach(p => {
  const text = p.innerText.trim();
  if (text.length > 10) postData.push({title: text.substring(0, 100), href: p.href});
});
```

### 帖子详情页

```javascript
// 直接 innerText 提取完整正文 + 评论树
const main = document.querySelector('main') || document.body;
return main.innerText.substring(0, 5000);
```

帖子页面的 `main.innerText` 包含：
- 帖子标题、正文、投票数、发布时间
- 完整评论树（含嵌套回复、投票数）
- 自动按热门排序

### 数据格式对齐

```
**Reddit{N}** r/{subreddit} | {赞}赞 {评论}评 | {时间}
  标题: {标题}
  {正文摘要}
  https://www.reddit.com/r/{sub}/comments/{id}/
  热门评论: @{用户} ({赞}赞): "{内容}"
```

## 相关电商社区

以下社区在跨境电商调研中价值高：
- r/ecommerce（90K 周活）
- r/amazonprime / r/AmazonSeller（13K 周活）
- r/ShopifyeCommerce（5K 周活）
- r/AmazonFBA
- r/dropshipping
- r/Entrepreneur

## 注意事项

- Reddit 搜索结果数量有限（通常 10-30 条），但每条帖子的评论区信息量大
- AI Answers 区的内容质量很高，相当于 Reddit 帮你做了一轮综合
- 帖子正文可能很长（尤其是 case study 类），`innerText` 截取 5000 字符通常足够
- 引用块（`> `）在 innerText 中会丢失格式，但文字内容保留
