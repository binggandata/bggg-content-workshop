# bggg-creator-research · 内置通用经验

> 跟具体账号无关的通用经验（写作方法、审稿常见毛病、排版坑、工具坑）。随程序发布，升级时整个替换，skill 运行时只读不写。
> 格式：`## L<n> [YYYY-MM-DD] 一句话（验证×n）`，下面写 情境 / 教训 / 以后怎么做。
> 用户自己的经验不在这里：通用的在写作库 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/LESSONS.md`，按账号的在 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/accounts/<账号>.md`，待确认的候选在 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/inbox.md`。

## L1 [2026-11-10] 看视频先拼联系表，可疑处再抽单帧并排对比（验证×1）

- 情境：要逐帧检查一批生成视频的质量（形态错误、残留、漂移）。
- 教训：一帧一帧读图很慢，也不容易发现前后不一致。
- 以后怎么做：用 ffmpeg 按 1 帧/秒拼成一张 6×3 联系表先总览，可疑处再抽单帧，和参考图、其他模型同一秒的帧并排对比。ffmpeg 没编 drawtext 时没法在格子上打时间码，按格子顺序算秒。

## L2 [2026-11-10] 飞书文档素材的抓取命令组合（验证×1）

- 情境：调研素材是飞书 wiki 文档，里面有图片、视频、电子表格和多维表格。
- 教训：只拿正文会漏掉嵌入的表格和媒体；默认 xml 格式里视频是 `<source token>`，markdown 格式里图片是 `feishu.cn/file/{token}`。
- 以后怎么做：正文用 `lark-cli docs +fetch --doc-format markdown`；图片和视频用 `docs +media-download` 按 token 下载；嵌入的电子表格用 `sheets +cells-get`、多维表格用 `base +record-list` 导出文字；作者信息用 `wiki spaces get_node` 加 `contact +get-user` 查。

## L3 [2026-11-10] 用户给的链接和选题对不上时，照样入库但写明（验证×1）

- 情境：用户给的链接清单里，有的标题看着相关，实际内容测的不是目标对象。
- 教训：直接丢掉会漏素材，不说明又会误导后面写稿。
- 以后怎么做：照样入库，在这条素材 frontmatter 的 note 里写清楚实际讲的是什么，再补官方发布和第三方实测。

## L4 [2026-11-12] 抓公众号文章：浏览器方案不可用时直接用微信 UA curl（验证×1）

- 情境：抓公众号文章的浏览器方案（如 Camoufox）没装好或报错。
- 教训：带微信 UA 的 curl 就能拿到完整 HTML，正文和图片都在里面。
- 以后怎么做：用 MicroMessenger UA curl 公众号页面拿 HTML，再交给解析脚本转 Markdown、下载图片。/s/ 短链也可以这样抓。

## L5 [2026-11-12] 公众号内嵌视频的直链在 HTML 的 mp_video_trans_info 里（验证×1）

- 情境：要下载公众号文章里的内嵌视频。
- 教训：直链在 HTML 的 `video_page_infos → mp_video_trans_info → url` 里（带 auth_key），里面的 `\x26amp;` 是转义过的 `&`。
- 以后怎么做：把 `\x26amp;` 换成 `&`，请求时加 `Referer: https://mp.weixin.qq.com/` 下载。

## L6 [2026-11-12] 测评文章的视频先分清是成片还是录屏，纯配乐视频不信转写（验证×1）

- 情境：新模型发布期的测评文章里有大量内嵌视频。
- 教训：大多数是成片展示，只有少数是操作录屏，提示词只会出现在录屏里；纯配乐视频的 whisper 转写基本是幻觉（乱码、重复句）。
- 以后怎么做：看视频前先用九宫格总览分清类型，重点读录屏；纯配乐视频的台词以画面字幕为准，不用转写。
