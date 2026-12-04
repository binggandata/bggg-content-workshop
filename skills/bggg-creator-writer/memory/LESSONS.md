# bggg-creator-writer · 内置通用经验

> 跟具体账号无关的通用经验（写作方法、审稿常见毛病、排版坑、工具坑）。随程序发布，升级时整个替换，skill 运行时只读不写。
> 格式：`## L<n> [YYYY-MM-DD] 一句话（验证×n）`，下面写 情境 / 教训 / 以后怎么做。
> 用户自己的经验不在这里：通用的在写作库 `00_Dashboard/_workbench/skill-memory/bggg-creator-writer/LESSONS.md`，按账号的在 `00_Dashboard/_workbench/skill-memory/bggg-creator-writer/accounts/<账号>.md`，待确认的候选在 `00_Dashboard/_workbench/skill-memory/bggg-creator-writer/inbox.md`。

## L1 [2026-11-29] 商单和实测稿：没亲自验证的卖点不用第一人称背书（验证×1）

- 情境：写商单或实测稿，brief 里有作者没亲自验证过的卖点，过程中还有被推翻的试错方案和截图里的提示词。
- 教训：初稿把没实测的卖点写成了个人背书，把被推翻的方案反过来写成了成功经验，引用的提示词混进了截图外的推演句。
- 以后怎么做：没实测过的卖点写明「按官方说法 / 按设计」；中途被推翻的方案只能写成踩坑，不能提炼成正面经验；引用截图里的提示词要么严格还原原文，要么明确标注「结构示意」。

## L2 [2026-11-30] Pipeline 里的稿子引用素材写 assets/...，视频用 <video> 标签（验证×1）

- 情境：Pipeline/*.md 要引用项目 assets/ 下的图片和视频。
- 教训：写 `../assets/` 或用 `![](xxx.mp4)` 引用视频，工作台预览会显示「图片找不到」。
- 以后怎么做：统一写 `assets/...`（确保 Pipeline/assets 存在：软链到 ../assets，Windows 上建软链要权限，不方便就复制一份）；视频用 `<video src="assets/..." controls width="100%"></video>`，不用 Markdown 图片语法。
