---
name: bggg-creator-html2wechat
description: 内容流水线 Phase 7 — 发布。将绿色主题 HTML 文章同步到微信公众号草稿箱。
version: 1.1.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 7
  requires: bun
---

# bggg-creator-html2wechat — 微信公众号草稿发布

## 概述

将 bggg-creator-md2html 输出的绿色主题 HTML 文章，通过微信公众号 API 上传到草稿箱。自动处理 access_token 获取、正文图片上传替换、封面图上传、草稿创建。

## 触发条件

- 用户调用 `/bggg-creator-html2wechat`
- bggg-creator 编排器分派 Phase 7
- 用户说「发布到公众号」「同步草稿」「上传到微信」

## 使用方式

命令里的 `{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径，路径有空格时加引号。`{alias}` 是账号 `_account.md` 里的 `wechat_alias`（没写就用账号目录名）。

```bash
# 基本用法：在项目文件夹里，上传排版好的 HTML
cd 01_Accounts/{账号}/Drafts/{slug}
bun {skills}/bggg-creator-html2wechat/scripts/upload.ts Pipeline/06-wechat.html --account {alias}

# 指定封面图
bun {skills}/bggg-creator-html2wechat/scripts/upload.ts Pipeline/06-wechat.html --account {alias} --cover assets/cover.png

# 指定标题、摘要和作者
bun {skills}/bggg-creator-html2wechat/scripts/upload.ts Pipeline/06-wechat.html --account {alias} --title "文章标题" --summary "摘要" --author "作者名"

# 仅预览不发布
bun {skills}/bggg-creator-html2wechat/scripts/upload.ts Pipeline/06-wechat.html --account {alias} --dry-run
```

## 发布中转（团队推荐）

配了 `WECHAT_RELAY_URL` 和 `WECHAT_RELAY_TOKEN`（工作台 设置 → 我 → 公众号发布中转，写进同一个 `wechat.env`）时，脚本默认走中转：把正文和图片打包发给中转服务器，由服务器调微信接口建草稿。

- 本机**不需要** AppID / AppSecret，也**不用**把本机 IP 加进公众号白名单；换网络、换电脑都不影响
- `--account` 必须传，传账号的 `wechat_alias`（大小写无所谓）
- 输出 JSON 多一个 `"via": "relay"`；其余参数和直连一样
- 报错原样转述给用户：令牌不对 → 找负责人要令牌；没有某号的权限 → 找负责人开；`40164` 白名单 → 是中转服务器的 IP 没进白名单，让负责人去公众号后台加，不要让作者查自己的 IP
- `--direct` 强制本机直连（负责人自己调试用）
- 中转服务的代码和部署在工作台仓库的 `relay/` 目录

## 凭证配置（直连）

凭证不放在 skill 目录里（skill 升级时整个替换）。脚本按下面的优先级找，先找到的为准：

1. **进程环境变量** — `WECHAT_{ALIAS}_APP_ID` / `WECHAT_{ALIAS}_APP_SECRET`
2. **工作台密钥文件** — `$CW_SECRETS_DIR/wechat.env`；没设 `CW_SECRETS_DIR` 时是家目录下的 `.content-workbench/secrets/wechat.env`（macOS `~/.content-workbench/secrets/wechat.env`，Windows `%USERPROFILE%\.content-workbench\secrets\wechat.env`）。工作台的 设置 → 账号 填的 AppID 和 AppSecret 就写在这里
3. **本 skill 目录的 `.env`** — 兼容旧用法，可选，格式见 `.env.example`

`{ALIAS}` 是 `--account` 传的 alias 转成大写，比如 `--account mytech` 对应 `WECHAT_MYTECH_APP_ID`。只有一个号时也可以用不带 alias 的 `WECHAT_APP_ID` / `WECHAT_APP_SECRET`。

找不到凭证时脚本会报错退出：告诉用户「在工作台的 设置 → 账号 里填 AppID 和 AppSecret」，不要让用户把密钥贴到对话里，也不要替用户写密钥文件。

作者名：`--author` 不传时，脚本从写作库的 `01_Accounts/*/_account.md` 里找 `wechat_alias`（或目录名）对得上的账号，用它的 `wechat_author`；都没有就留空。

## CLI 参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `<file>` | HTML 文件路径（必填） | - |
| `--account <alias>` | 目标账号 alias | 第一个有凭证的账号 |
| `--title <text>` | 文章标题 | 从 HTML 的 `<h1>` 或 `<title>` 提取 |
| `--author <name>` | 作者名 | 账号 `_account.md` 的 `wechat_author` |
| `--summary <text>` | 文章摘要（128 字内） | 空 |
| `--cover <path>` | 封面图（本地路径或 URL） | 正文第一张图 |
| `--dry-run` | 仅解析，不上传 | false |
| `--direct` | 配了中转也强制本机直连 | false |

## 工作流程

1. 解析 CLI 参数，读取 HTML 文件
2. 按上面的优先级加载目标账号凭证
3. 获取 access_token
4. 扫描 HTML 中的 `<img>` 标签：
   - base64 图片 → 保存为临时文件 → 上传到微信 → 替换 src
   - 本地图片 → 上传到微信 → 替换 src
   - 已是微信 CDN 图片 → 跳过
5. 第一张图片同时作为封面上传（material 接口），除非指定了 `--cover`
6. 调用 `draft/add` 接口创建草稿
7. 输出 JSON 结果（media_id, title, success）

## 微信 API 端点

| 接口 | 用途 |
|------|------|
| `GET /cgi-bin/token` | 获取 access_token |
| `POST /cgi-bin/media/uploadimg` | 上传正文图片（返回 URL） |
| `POST /cgi-bin/material/add_material` | 上传封面/素材图片（返回 media_id） |
| `POST /cgi-bin/draft/add` | 创建草稿 |

## 注意事项与踩坑记录（必读）

1. **微信后台 ProseMirror 编辑器防剥离检查**：
   - 微信后台在接收 `draft/add` 的 `content` 时，会剥离所有 `<div>`、`<pre>`、`<figure>`、`<figcaption>` 标签及其内联样式，导致卡片边框、代码框内边距丢失；会把 `display:flex` 拆成上下两行；会直接删除空 `<span></span>`（如纯 CSS 画的 Mac 三个圆点）；会剥离 `position:absolute`。
   - `upload.ts` 已在 `extractBodyContent()` 内置兜底转换（自动把 `<div>`/`<figure>`/`<figcaption>` 转为 `<section>`，把 `text-align:start/end` 转为 `left/right`，并对 `display:flex`、`position:absolute`、空 `<span>` 发出告警），但**上游生成 HTML 时必须优先使用 `bggg-creator-md2html/scripts/convert.js`（v1.2.0+）**。
2. **草稿上传后必须用 `draft/get` 验真**：
   - 当怀疑后台排版与本地不一致时，可调用 `POST https://api.weixin.qq.com/cgi-bin/draft/get?access_token=...` 传入 `{"media_id": "..."}` 拉回微信清洗后的 HTML，检查是否存在裸 `<p>`、丢失样式或残留 `data:image`；替换旧草稿后可用 `POST /cgi-bin/draft/delete` 删除废稿。
3. **正文图片 1MB 限制与转码**：
   - 正文图片上传接口 (`/cgi-bin/media/uploadimg`) 硬性限制 **1MB**，超过会返回 `errcode 40009: invalid image size`。
   - `upload.ts` 遇到超限图片会自动转 JPEG 再传：macOS 用系统自带的 `sips`，Windows 用 PowerShell 的 System.Drawing，Linux 用 ImageMagick（`magick` 或 `convert`，要自己装）。
   - 手动用 macOS `sips` 将超限 PNG 压缩为 JPG 时，**必须显式传入 `-s format jpeg`**（即 `sips -s format jpeg -s formatOptions 82 --resampleWidth 1600 input.png --out output.jpg`），否则 `sips` 只改扩展名不改编码，输出的依然是超 1MB 的 PNG 数据。Windows 上手动压缩可以用画图另存为 JPEG，或装 ImageMagick 后跑 `magick input.png -resize "1600x>" -quality 82 output.jpg`。
4. **IP 白名单与双栈出口检测**：
   - 报 `errcode 40164: invalid ip xxx not in whitelist` 时，错误信息里的 IP 就是微信服务器看到的真实出口 IP（直接复制该 IP 填到「公众号后台 → 设置与开发 → 安全中心 → IP 白名单」最准）。
   - 如果提前查询本机出口 IP，必须同时检查国内直连 IP（`curl -4 -s https://myip.ipip.net`）和代理出口 IP（`curl -4 -s https://ifconfig.me`），提醒用户把两个 IP 都加进白名单。Windows 10 以上自带 `curl.exe`，PowerShell 里要写 `curl.exe` 而不是 `curl`（后者是 Invoke-WebRequest 的别名）。
5. **封面图片与默认账号**：
   - 封面图片通过 `add_material` 接口上传，限制为 10MB。
   - `--account` 不传时，自动用第一个同时配了 APP_ID 和 APP_SECRET 的账号；有多个号时一定要传 `--account`。

## 脚本位置

`scripts/upload.ts` — TypeScript 脚本，自包含，无外部依赖。用 `bun` 跑，没装 bun 时 Node 23.6 以上也能直接 `node upload.ts ...`（Node 自带去类型）。macOS、Windows、Linux 都能跑。

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（封面选错、草稿里样式丢失、凭证或白名单问题的处理方式）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-html2wechat/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: general
- 经验：上传后用 draft/get 回读，逐项核对内联样式有没有被删
- 依据：回读发现某类样式被微信删掉，改写后一致
- 项目：01_Accounts/{账号}/Drafts/{slug}
```

  scope 写 `general`（换个号也成立）或 `account:<账号>`（只对这个号成立）。没有项目时「项目」写 `无`。时间用 `date '+%Y-%m-%d %H:%M'`。
- 不往本 skill 目录写任何记忆（内置 `memory/` 升级时会被整个替换）；也绝不直接改写作库里的 `LESSONS.md` 和 `accounts/*.md`。用户在工作台的经验收件箱里批准候选后，由工作台移过去。
- 交付时一句话告诉用户这次写了几条候选，没写就不提。
