# bggg-content-workshop：给 AI Agent 的说明

- 用户要**安装、更新、排查、卸载**这个工作台：照 `docs/agent-install.md` 做。
- 用户要**改这个工作台的代码**：
  - `npm test` 跑测试，`node scripts/build.mjs` 先测试再打包到 `dist/`。
  - 用户可能正开着工作台在用：打包会覆盖正在运行的 `dist/`，要验证就用 `node scripts/build.mjs --out <临时目录>`，再用临时写作库和别的端口起一份。
  - 代码里不要写死任何人的账号名、本机路径、密钥；账号信息从写作库 `01_Accounts/{账号}/_account.md` 读。
  - Mac 和 Windows 都要能跑：路径用 `path.join`，起命令行用 `server/core/util.js` 的 `spawnCli`、`cliPath`、`findCli`。
  - 内置 skill 在 `skills/`，第三方来源和协议见 `NOTICE`；新内置第三方内容前先确认协议允许再分发，并把署名加进 `NOTICE` 和 `licenses/`。
- 用户的写作库（稿件、账号）不在这个仓库里，默认在 `~/Documents/内容工作台`。
