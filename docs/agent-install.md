# 给 AI Agent 的安装、更新说明

这份文档是写给 AI Agent（Claude Code、Codex、Antigravity 等）看的。用户只要对 Agent 说一句话（见 README「让 AI 帮你装」），Agent 照着这里做完安装、启动、开机自启和以后的更新。

仓库：`https://github.com/binggandata/bggg-content-workshop`

## Agent 必须遵守的规矩

1. **先查再动**：每一步先检查，已经满足就跳过。这份流程可以重复跑，不会把东西装两遍。
2. **装系统软件前先问用户**：装 Node.js、Git、AI 命令行这类会改系统的事，先告诉用户要装什么、用什么命令，用户同意了再装。
3. **不碰凭证**：不要让用户在对话里贴公众号 AppSecret、API key、密码。凭证让用户自己在工作台网页的「设置 → 账号」里填。AI 命令行的登录也让用户自己完成（浏览器授权）。
4. **不动用户的写作库**：写作库（默认 `~/Documents/内容工作台`）是用户的数据。安装、更新、卸载都不删、不改里面的文件。
5. **用中文跟用户说话**，每一步做完用一句话说结果。出错时把报错原文和你的判断一起告诉用户。

## 一、安装

### 1. 看系统

- Mac：`uname -s` 是 `Darwin`。
- Windows：用 PowerShell 或 Git Bash。下面的命令在 Windows 上把 `~` 换成 `$HOME`（PowerShell）或 `%USERPROFILE%`（cmd）。

### 2. 检查并补齐前置软件

| 要什么 | 怎么查 | 没有时怎么装（先问用户） |
|---|---|---|
| Node.js 20 或更新 | `node --version` | Mac：`brew install node`，没有 Homebrew 就让用户从 https://nodejs.org 下载安装包；Windows：`winget install OpenJS.NodeJS.LTS` |
| Git | `git --version` | Mac：`xcode-select --install` 或 `brew install git`；Windows：`winget install Git.Git`（同时提供 Git Bash，skill 要用） |
| 至少一个 AI 命令行 | `claude --version`、`codex --version`、`agy --version` | Claude Code：`npm install -g @anthropic-ai/claude-code`，装完让用户运行 `claude` 完成登录；Codex：`npm install -g @openai/codex`，让用户运行 `codex login` |

Windows 装完 Node.js 或 Git 后，要重开一个终端才能找到新命令。

正在跟用户对话的这个 Agent 本身就是一个 AI 命令行的话（比如你就是 Claude Code），它已经满足第三项。

### 3. 下载

装到用户主目录下的 `bggg-content-workshop`，除非用户指定了别的位置：

```bash
cd ~
git clone https://github.com/binggandata/bggg-content-workshop.git
cd bggg-content-workshop
```

文件夹已经存在而且是这个仓库：跳过 clone，直接走下面「二、更新」。

### 4. 体检

```bash
node scripts/doctor.mjs
```

有 `✗` 的项照它给的 `→` 处理。要机器可读的结果用 `node scripts/doctor.mjs --json`（`problems` 为空就是没问题）。

### 5. 第一次启动

```bash
node scripts/start.mjs --no-open
```

第一次会自动装依赖、打包、在 `~/Documents/内容工作台` 建写作库，最后打印 `内容工作台已启动：http://127.0.0.1:4870/`。看到这行就成功了。

- 这条命令会一直运行（它就是服务）。Agent 要在后台跑它，或者跑到看见「已启动」后结束它，再做第 6 步的开机自启。
- 用户想把写作库放别处：加 `--vault <文件夹>`，以后会记住。
- 4870 被占用会自动往后找端口，以打印出来的地址为准。

### 6. 开机自启（推荐）

先结束第 5 步在前台跑的那个进程，然后：

```bash
node scripts/autostart.mjs on
```

Mac 会立刻在后台启动，并且开机自动启动、挂了自动拉起。Windows 是登录后自动启动；装完当下要用的话，再在后台运行一次 `node scripts/start.mjs --no-open`，或者让用户双击 `start.bat`。

用户不想开机自启：跳过这步，告诉用户以后双击 `start.command`（Mac）或 `start.bat`（Windows）启动。

### 7. 交给用户

打开 `http://127.0.0.1:4870/`（Mac 用 `open`，Windows 用 `start ""`），告诉用户：

- 第一次打开有向导：留名字 → 看本机 AI 命令行 → 建第一个公众号账号 → 蒸馏人设。
- **建议用户先把自己之前写过的一批文章，或者喜欢的作者的文章扔进来**（向导第 4 步，或「设置 → 账号」），点「蒸馏成人设和风格指南」。自己的文章定口吻，喜欢的作者只学写法。这一步做了，后面写出来的东西才像他。
- 公众号 AppID、AppSecret 在「设置 → 账号」里填，只存在本机。
- 写作库在哪里（`doctor` 输出的「写作库」一行）。

## 二、更新

用户说「更新工作台」「升级到最新版」时：

```bash
cd ~/bggg-content-workshop
node scripts/doctor.mjs --fetch
node scripts/update.mjs
```

- `doctor --fetch` 会告诉你落后几个提交；`update.mjs` 会拉代码、装依赖、打包，开了开机自启的会自动重启服务。
- 没开开机自启的：`update.mjs` 结束后提示用户关掉正在跑的工作台，再双击启动脚本；或者由你结束旧进程，在后台重新运行 `node scripts/start.mjs --no-open`。
- `update.mjs` 报「程序目录里有本地改动」：先问用户这些改动要不要，不要就 `git stash`，再跑一次。不要用 `git reset --hard`。
- 更新不会动写作库、账号、稿件、本机设置和凭证；内置 skill 会整体换成新版本，用户自己的 skill 和 skill 经验在写作库里，不受影响。

把 `update.mjs` 打印的「这次更新」列表用一两句话讲给用户。

## 装第三方 skill

用户要装精选库里的某个 skill（「帮我装个去 AI 味的 skill」）：让用户在工作台「设置 → 技能库 → 精选库」里点安装，或者告诉用户目录在仓库的 `catalog/README.md`。不要自己去 GitHub 下载 skill 放进写作库：从技能库装的才能检查更新、卸载，而且装之前用户要看过它的许可证。

## 三、出问题时

先跑 `node scripts/doctor.mjs`，按 `→` 处理。常见的：

| 现象 | 处理 |
|---|---|
| 页面打不开 | `doctor` 看「服务」一行；没在运行就重新启动；Mac 开了自启的看日志 `~/.content-workbench/server.log` |
| 写作 Agent 不回话、报登录过期 | 让用户在终端里运行对应命令行（`claude` / `codex login`）重新登录 |
| 找不到 AI 命令行 | 工作台「设置 → 我 → 本机命令行」填完整路径；或把它装在 PATH 里 |
| 同步公众号失败 | 「设置 → 账号」填 AppID、AppSecret；公众号后台「设置与开发 → 基本配置 → IP 白名单」加上本机公网 IP |
| Windows 上 skill 报找不到 bash | 装 Git for Windows |

## 四、关掉、卸载

- 关掉开机自启：`node scripts/autostart.mjs off`
- 卸载程序：关掉自启后，删除程序文件夹 `~/bggg-content-workshop`。删之前先跟用户确认。
- **写作库和 `~/.content-workbench`（本机设置、凭证）不要删**，除非用户明确要求，并且确认过里面的稿件不要了。
