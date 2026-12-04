#!/bin/bash
# Mac：双击启动内容工作台。第一次会装依赖、打包，之后直接启动并打开浏览器。
# 写作库默认在「文稿/内容工作台」，第一次没有会自动建；想放别处就在后面加 --vault 路径。
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then echo "没找到 Node.js，先装一个（20 或更新）：https://nodejs.org"; read -n 1; exit 1; fi
node scripts/start.mjs "$@" || { echo; echo "按任意键关闭"; read -n 1; }
