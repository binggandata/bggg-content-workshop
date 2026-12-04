# Markdown Patterns For Rich WeChat Layout

这份约定用于 `bggg-creator-md2html`。目标是让 Markdown 稿件稳定生成公众号可复制、可同步草稿的富排版 HTML。

## Frontmatter

```yaml
---
title: "ChatGPT Ads 值不值得投，关键不是 CPC"
author: "作者名"
account: "{alias}"
summary: "ChatGPT Ads 不能只看 CPC，关键是深层转化、归因链路和 Agent 巡检。"
eyebrow: "ChatGPT Ads / Agent / Soku.ai"
keywords: "ChatGPT Ads,Soku.ai,Agent,GA4,CAPI,CTR,CPC"
---
```

## Inline Styles

| Markdown | 效果 |
| --- | --- |
| `**text**` | 绿色半高亮 |
| `==text==` | 橙色半高亮 |
| `***text***` | 更强的绿色重点 |
| `` `code` `` | 绿色代码标签 |
| `[text](https://example.com)` | 正文脚注编号 + 文末参考资料 |

## Directives

### Keypoint

```markdown
::: keypoint 核心判断
不要只看 CPC，要看用户进站后的深层动作。
:::
```

### Warning

```markdown
::: warning 这里有坑
第一，批量回传是全有或全无。
第二，事件有回传时间窗口。
:::
```

### Note

```markdown
::: note 补充说明
这组数据不是严格 A/B，只适合观察量级差异。
:::
```

### Data

```markdown
::: data 数据观察
ChatGPT Ads 的 CTR 约 3.99%，普通聊天机器人广告位约 0.40%。
:::
```

### Checklist

```markdown
::: checklist 测试前先问自己
- 用户到底在什么场景里提问
- 落地页是否能承接这个意图
- 转化事件是否已回传
:::
```

### Steps

```markdown
::: steps 四步推进
1. 先跑小预算验证
2. 再打通 GA4 / CAPI
3. 然后看深层转化
4. 最后做预算调整
:::
```

### CTA

```markdown
::: cta 白皮书领取
复制邀请码「soku_bggg」，点击左下角「阅读原文」申领。
:::
```

## Blockquote Callouts

飞书或 Obsidian 风格 callout 也支持：

```markdown
> [!warning] 风险提示
> 如果归因链路没搭好，自动优化往往只会优化点击。

> [!note] 补充说明
> 两侧广告主和投放周期不同，不是严格 A/B。
```

支持类型：

| 类型 | 样式 |
| --- | --- |
| `[!keypoint]` | 绿色重点 |
| `[!warning]` | 橙色提醒 |
| `[!danger]` | 红色风险 |
| `[!note]` | 灰色说明 |
| `[!data]` | 蓝色数据观察 |
| `[!quote]` | 引用块 |

## Lists

普通无序列表会自动变检查项卡片：

```markdown
- 对话场景有没有匹配？
- Context Hints 有没有写偏？
- 用户点进站后做了什么？
```

普通有序列表会自动变步骤卡片：

```markdown
1. 小预算验证
2. 打通 GA4 / CAPI
3. 看深层转化
4. 调整预算
```

## Images

```markdown
![Soku.ai Automations 定时巡检任务](assets/soku-automations.png)
```

规则：

- 图片路径相对 Markdown 文件所在目录解析。
- 本地预览默认转 base64。
- 如需保留本地路径，运行时加 `--no-base64`。
- 同步公众号时，下游 `bggg-creator-html2wechat` 会把 base64 或本地图片上传到微信 CDN。

## Tables

```markdown
| 渠道 | CTR | CPC |
| --- | --- | --- |
| ChatGPT Ads | 3.99% | 1.6 美元 |
| 普通 Chatbot | 0.40% | 0.8 美元 |
```

表格会自动包一层横向滚动容器，减少公众号编辑器里溢出的概率。

## Recommended Shape

```markdown
---
title: "文章标题"
eyebrow: "主题 / 产品 / 场景"
keywords: "关键术语1,关键术语2"
---

# 文章标题

开场段落。

::: keypoint 核心问题
一句最值得被记住的话。
:::

## 第一部分主标题

正文。

![图注](assets/image.png)

## 第二部分主标题

::: warning 这里有坑
第一，...
第二，...
:::

::: cta 行动提示
关注、领取、咨询或阅读原文。
:::
```
