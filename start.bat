@echo off
rem Windows：双击启动内容工作台。第一次会装依赖、打包，之后直接启动并打开浏览器。
rem 写作库默认在「文档\内容工作台」，第一次没有会自动建；想放别处就在后面加 --vault 路径。
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 没找到 Node.js，先装一个（20 或更新）：https://nodejs.org
  pause
  exit /b 1
)
node scripts\start.mjs %*
if errorlevel 1 pause
