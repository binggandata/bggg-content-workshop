# 抖音 (douyin.com) — 站点操作经验

## 平台特征

- **内容形态**：短视频（15s-10min）+ 直播 + 图文笔记
- **反爬等级**：高。无公开 API，Web 端反爬严格，Playwright 也经常失败
- **登录要求**：搜索页免登录可浏览，但部分内容需登录
- **URL 格式**：
  - 搜索页：`https://www.douyin.com/search/{query}?type=video`
  - 视频页：`https://www.douyin.com/video/{aweme_id}`

## 搜索技巧（2026-04-18 实测）

### 关键结论

**抖音是最难抓取的中文平台。** 三种方式的成功率排序：
1. **CDP 浏览器**（继承 Chrome 登录态）→ 最可靠，但需手动处理
2. **TikHub API**（需付费 TIKHUB_API_KEY）→ 有 key 时最方便
3. **Playwright MediaCrawler** → 经常失败（反爬检测）

### CDP 是主力方式

```
# 视频搜索
https://www.douyin.com/search/{encoded_query}?type=video

# 用户搜索
https://www.douyin.com/search/{encoded_query}?type=user
```

**陷阱**：首次导航到搜索页时，搜索关键词可能未被正确传递（页面显示空白搜索结果）。解决方案：用 `/navigate` 再刷新一次同一 URL。

## CDP 提取流程

### 搜索结果页

1. **导航**：`/new?url=https://www.douyin.com/search/{encoded_query}?type=video`
2. **等待 5 秒**（抖音首屏加载慢）
3. **验证搜索词是否生效**：截图检查页面是否显示搜索结果。如果是空白，用 `/navigate` 重新加载
4. **提取内容**：

```javascript
// 搜索结果页 innerText — 包含视频标题、作者、播放量、点赞数
const main = document.querySelector('#search-content-area') || document.body;
main.innerText.substring(0, 8000)
```

搜索结果页包含：
- 视频封面（需截图）
- 视频标题 + 作者名
- 播放量 + 点赞数
- 发布时间（相对时间，如「3天前」）

5. **滚动加载更多**：`/scroll?direction=bottom`，等待 3 秒后再次提取

### 截图分析模式

抖音搜索结果的信息密度在视觉层面更高（封面图含关键信息）。推荐截图 + 视觉分析：

```bash
curl -s "http://localhost:3456/screenshot?target={ID}&file=/tmp/douyin-search.png"
sips -Z 1400 /tmp/douyin-search.png --out /tmp/douyin-search-s.png
# macOS 用 sips；Windows / Linux 没有 sips 时跳过这一步直接读原图，或装 ImageMagick 用 magick <in> -resize 1400x1400 <out>；/tmp 在 Windows 上换成 %TEMP%
```

用 Read 工具读取缩小后截图，提取视频标题、播放量、作者信息。

### 数据格式对齐

```
**抖音{N}** @{作者} | {播放}播放 {点赞}赞 {评论}评 | {时间}
  {视频标题/描述}
  https://www.douyin.com/video/{aweme_id}
```

## hotspot.py 降级策略

1. **TikHub API**（需 TIKHUB_API_KEY）→ 通常未配置
2. **Playwright MediaCrawler**（XHR 拦截 + Cookie 持久化）→ 经常被反爬拦截
3. **公开接口**（SSR 页面解析）→ 不稳定

**实测结果**：无 TIKHUB_API_KEY 时，Playwright 和公开接口均失败率高。CDP 浏览器是最可靠的降级方式。

## 注意事项

- 抖音的反爬最严格：频繁请求会触发滑块验证码
- 视频搜索结果通常 10-20 条，需多次滚动
- 播放量使用中文数字格式（同 B站），需解析
- 首次搜索 URL 导航可能「吞掉」搜索词，需二次导航
- 建议每个搜索 session 间隔 5+ 秒
- 抖音短视频内容短小，重点关注高播放量视频的标题和评论区讨论
