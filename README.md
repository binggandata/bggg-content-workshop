# bggg-content-workshop 内容工作台

给公众号内容团队用的本地写作工作台：一个浏览器页面，管多个公众号账号，每个页面都有一个写作 Agent，稿件按「选题 → 备料 → 初稿 → 审改 → 出品」流转，能派活、审稿、一键排版、同步到公众号草稿箱。

- **本地运行**：装在你自己的电脑上（Mac / Windows），稿件是普通的 Markdown 文件，放在你自己的文件夹里。
- **用你自己的 AI**：写作 Agent 背后是你电脑上的 Claude Code、Codex 或 Antigravity 命令行，用你自己的账号和额度，工作台不经手你的模型 key。
- **内置一套写作技能**：选题、调研、初稿、审稿、改稿、打分、配图、排版、同步公众号、一鱼多吃，都是 `skills/` 下的 skill，跟着程序一起升级。
- **多账号、多人**：每个号有自己的人格、风格指南、写作规则和提交前检查；负责人派活、作者写、审稿人退回或通过。

> English: see [README_EN.md](README_EN.md)

## 让 AI 帮你装（推荐）

电脑上已经有 Claude Code、Codex 或 Antigravity 的话，把下面这段话发给它，它会检查环境、下载、启动、开好开机自启，最后打开网页：

```text
帮我在这台电脑上安装 bggg-content-workshop 内容工作台。先读 https://raw.githubusercontent.com/binggandata/bggg-content-workshop/main/docs/agent-install.md ，按里面「一、安装」的步骤做：缺的软件先问我再装，开好开机自启，装完打开网页告诉我下一步。
```

以后要更新，发这段：

```text
帮我把 bggg-content-workshop 内容工作台更新到最新版。先读 https://raw.githubusercontent.com/binggandata/bggg-content-workshop/main/docs/agent-install.md ，按里面「二、更新」的步骤做，做完告诉我这次更新了什么。
```

出问题了也可以让它按同一份文档的「三、出问题时」排查。凭证（公众号 AppSecret 等）不要发给 AI，在工作台网页里填。

## 自己动手装

### 装之前要有

1. **Node.js 20 或更新**：[nodejs.org](https://nodejs.org) 下载安装。
2. **至少一个 AI 命令行，并登录好**（写作 Agent 靠它干活）：
   - [Claude Code](https://docs.anthropic.com/claude-code)（推荐）
   - [Codex CLI](https://github.com/openai/codex)
   - Antigravity CLI（`agy`）
3. **Windows 用户**另外装 [Git for Windows](https://git-scm.com/download/win)：skill 里的命令按 bash 写，Claude Code 在 Windows 上也要靠它。

部分 skill 还要 bun、Python 或 Chrome，用到时再装，见 [skills/README.md](skills/README.md)。

### 安装和启动

```bash
git clone https://github.com/binggandata/bggg-content-workshop.git
```

然后：

- **Mac**：双击 `start.command`（第一次如果提示「无法打开」，右键 → 打开）。
- **Windows**：双击 `start.bat`。

第一次会装依赖、打包，一两分钟；之后秒开。浏览器会自动打开 `http://127.0.0.1:4870/`。

第一次打开有向导：留名字 → 看本机装了哪些 AI 命令行 → 建第一个公众号账号 → 蒸馏人设。

**建议第一件事：把你之前写过的一批文章，或者喜欢的作者的文章扔进来，蒸馏成这个号的人设和风格指南。** 自己的文章定口吻（人设、语气、用词），喜欢的作者只学写法（结构、开头、节奏、标题），不照搬原文。上传文件或直接粘贴都行，之后写作 Agent 写出来的东西会更像你。

写作库（放稿件的文件夹）默认在「文稿 / 文档」下的 `内容工作台`，第一次没有会自动建好。想放别处：

```bash
node scripts/start.mjs --vault ~/Documents/我的写作库
```

之后会记住这个位置。命令行参数：`--vault` 写作库、`--port` 端口（默认 4870，被占用往后找）、`--data` 本机设置目录（默认 `~/.content-workbench`）、`--no-open` 不自动开浏览器。

## 升级

```bash
node scripts/update.mjs
```

拉最新代码、装依赖、打包，开了开机自启的会自动重启。也可以 `git pull` 后照常双击启动，代码有变会自动重新打包。你的写作库、账号、稿件、设置都不会动；内置 skill 会整体换成新版本。

环境有问题时跑 `node scripts/doctor.mjs`，它会逐项检查并告诉你怎么修。

## 开机自启（可选）

```bash
node scripts/autostart.mjs on
```

Mac 用 launchd（进程挂了几秒内自动拉起，日志在 `~/.content-workbench/server.log`），Windows 放进「启动」文件夹。关掉用 `off`，看状态用 `status`。

## 建公众号账号

「设置 → 账号 → 新建账号」，填名称、文件夹名（英文）、定位、写给谁。会在写作库的 `01_Accounts/{文件夹名}/` 生成：

| 文件 | 是什么 |
|---|---|
| `_account.md` | 名称、定位、别名、提交前检查（不提哪些词、必须提哪些词） |
| `CLAUDE.md` | 这个号的人格：以谁的身份说话、语气、内容边界 |
| `_style-guide.md` | 风格指南：放自己写过的文章（`_reference-articles/`）或喜欢的作者的文章（`_inspiration/{作者}/`），点「蒸馏成人设和风格指南」自动生成 |
| `_rules.md` | 负责人确认过的写作规则（Agent 从审稿和改稿里提炼，确认后才生效） |

**公众号凭证**（AppID、AppSecret）在账号里填，只存在本机 `~/.content-workbench/secrets/wechat.env`，不进写作库、不进 git。同步草稿箱前还要在公众号后台把本机 IP 加进白名单。

## 写作库的结构

```
00_Topics/                  选题卡
01_Accounts/{账号}/          每个号一个文件夹
  Drafts/{稿件}/             每篇稿件一个文件夹：project.md 是状态，Pipeline/ 是写作流水线产物
  Published/{稿件}/
02_Research/                共享资料库
03_Resources/               全局规范：禁止词、公众号排版规则
00_Dashboard/_workbench/    工作台配置：团队、模块、AI 设置、skill 经验（skill-memory/）
CLAUDE.md / AGENTS.md       团队规范，账号地图由工作台自动维护
```

都是普通文件，可以用 Obsidian、VS Code 打开，也可以自己用 git 管起来。

## 内置技能

`skills/` 下是 `bggg-creator-*` 一套写作技能，加 `init-account`（生成风格指南）、`learn-style`、`style-check`。启动时会链进写作库的 `.claude/skills/` 和 `.agents/skills/`，Claude Code、Codex、Antigravity 都能找到。写作库里同名的 skill 是你自己的，工作台不会覆盖。

每个 skill 自带一份通用经验（`memory/LESSONS.md`，只读）；你团队自己攒的经验存在写作库 `00_Dashboard/_workbench/skill-memory/` 下，升级不丢。

## 技能库：按需装别人的 skill

「设置 → 技能库」有两块：

- **本机已装**：扫描这台电脑上所有 skill（写作库里的、`~/.claude/skills`、`~/.codex/skills` 等），看每个来自哪里、Claude Code / Codex / Antigravity 谁能用。从技能库装的可以一键检查更新、更新、卸载；你自己放的，能认出来源的可以「和上游对比」看有没有新版本。
- **精选库**：一份「awesome 内容创作」目录（[catalog/README.md](catalog/README.md)），收了选题、写作、去 AI 味、活人感、人设蒸馏、公众号排版、X 短文、口播脚本、配图、复盘、AI 检测等几百个开源 skill 的链接、许可证和风险标记。**只放链接，不打包别人的代码**；你点「安装」时才从 GitHub 下载到这台电脑，装到工作台数据目录（`~/.content-workbench/skills/`）再链进写作库。

每个仓库的许可证不一样（有的只能非商业用、有的没写许可证），装之前看清楚。目录本身也会更新：点「从 GitHub 刷新目录」就能拿到最新的，不用升级工作台。

## 隐私

- 服务只监听 `127.0.0.1`，接口要带页面里的令牌，局域网里别人访问不到。
- 稿件、资料都在你自己的文件夹里；写作 Agent 读写它们时，内容会发给你自己选的 AI 服务商（Claude / OpenAI / Google），和你直接用这些命令行一样。

## 开发

```bash
npm install
npm test
node scripts/build.mjs        # 先跑测试，过了才打包到 dist/
```

- `server/index.js`：本机服务和全部接口
- `server/host.js`：扫描缓存、文件监测、回收站
- `server/articles.js`：稿件状态、角色、权限、派活、提交、审稿
- `server/harness.js`：写作 Agent 每轮的上下文装配
- `server/core/`：扫描（`data.js`）、对话（`chat.js`）、后台运行（`runner.js`）、MCP、写作库和账号（`vault.js`、`accounts.js`）、提交前自查（`gates.js`）等
- `web/src/`：页面（Preact）
- `skills/`：内置技能
- `vault-template/`：新写作库的模板
- `test/`：纯函数测试

参与贡献见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 协议

[CC BY-NC-SA 4.0](LICENSE)：可以免费用、改、转载，要署名；**不能商用**；改过的版本对外发布时必须用同样的协议公开源码。需要商用授权请联系作者。第三方库的协议见 [NOTICE](NOTICE)。
