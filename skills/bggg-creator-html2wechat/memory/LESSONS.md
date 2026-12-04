# bggg-creator-html2wechat · 内置通用经验

> 跟具体账号无关的通用经验（写作方法、审稿常见毛病、排版坑、工具坑）。随程序发布，升级时整个替换，skill 运行时只读不写。
> 格式：`## L<n> [YYYY-MM-DD] 一句话（验证×n）`，下面写 情境 / 教训 / 以后怎么做。
> 用户自己的经验不在这里：通用的在写作库 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/LESSONS.md`，按账号的在 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/accounts/<账号>.md`，待确认的候选在 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/inbox.md`。

## L1 [2026-11-13] 没装 bun 时，直接用 node 跑 upload.ts（验证×4）

- 情境：本机没有 bun，命令报 command not found。
- 教训：upload.ts 只依赖 node 内置模块，新版 Node 能直接跑 TypeScript；`npx tsx` 反而会因为顶层 await 报 cjs 输出格式错误。
- 以后怎么做：Node 22.18+ / 23.6+ 直接 `node upload.ts ...`；Node 22.6 到 22.17 加 `--experimental-strip-types`。不要用 tsx。

## L2 [2026-11-20] assets 里有多张 cover 开头的图时，用 --cover 指定选定的那张（验证×1）

- 情境：assets 里同时有旧封面和几张候选封面（cover.png、cover-B1、cover-B2……）。
- 教训：按「cover 开头的图」自动取，容易取到不是作者选定的那张。
- 以后怎么做：上传前确认作者选的是哪张，用 `--cover` 显式传路径。

## L3 [2026-11-22] 稿件有待后台补传的视频时，同步后整理一个待上传视频文件夹（验证×1）

- 情境：公众号正文的视频只能在后台手动上传，正文里只有 VIDEO 占位。
- 教训：作者每次同步完都要自己去找视频文件、对顺序。
- 以后怎么做：同步草稿后，按正文 VIDEO 占位的顺序把视频复制到稿件根目录的 `待上传视频/`，命名为 `VIDEO01-描述.mp4`、`VIDEO02-描述.mp4`，交付时告诉作者位置。

## L4 [2026-11-26] 正文样式里不要用 CSS calc()（验证×1）

- 情境：双栏编号列表用 `width:calc(...)` 算列宽。
- 教训：用 draft/get 回读时发现 calc() 全被微信删掉了，列宽错乱。
- 以后怎么做：列宽用固定比例（如 `width:90%`）；怀疑样式被删时用 draft/get 回读逐项核对。
