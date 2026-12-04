# 参与贡献

欢迎提 Issue 和 Pull Request。

## 授权约定

提交 Pull Request 即表示你同意：

1. 你提交的内容是你自己写的，或者你有权按本项目的协议提交。
2. 你的贡献按 CC BY-NC-SA 4.0 授权给所有人使用。
3. 同时授予项目维护者（binggandata）一项永久、不可撤销的权利：可以把你的贡献用在本项目的其他授权方式里（包括商业授权）。

第 3 条是为了让维护者能继续给需要商用的团队单独授权；不同意的话请在 PR 里说明，我们不会合并。

## 提交前

```bash
npm install
npm test
npm run build
```

- 代码里不要写死任何人的账号名、路径、密钥。账号信息一律从写作库的 `01_Accounts/{账号}/_account.md` 读。
- Mac 和 Windows 都要能跑：路径用 `path.join`，不要写死 `/` 或 `~/`，找命令行程序用 `findCli`。
