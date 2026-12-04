# 公众号发布中转（wechat-relay）

公众号接口要求调用方的 IP 在白名单里。同事各自的电脑 IP 不同、还经常变，所以把发布交给一台固定 IP 的服务器：同事本地把 HTML 和图片连同公众号 alias 发过来，服务器调微信接口建草稿。

- 公众号的 AppID / AppSecret 只放在服务器上，同事电脑上不存
- 每个同事一个令牌，令牌决定他能发哪几个号，随时可以停用或换
- 每次发布都有记录：谁、哪个号、什么标题、什么时候

## 部署后的样子

| 项目 | 值 |
|------|----|
| 中转地址 | `https://<服务器IP>:9443` |
| 要加进公众号白名单的 IP | 服务器的公网 IPv4 |
| 服务器目录 | `/opt/wechat-relay/` |
| 凭证文件 | `/opt/wechat-relay/accounts.env`（格式同工作台 `wechat.env`） |
| 同事和令牌 | `/opt/wechat-relay/data/users.json`（只存令牌的 sha256） |
| 发布记录 | `/opt/wechat-relay/data/publish.jsonl` |
| 服务 | `systemctl status wechat-relay`，日志 `journalctl -u wechat-relay -f` |
| nginx | `$NGINX_DIR/wechat-relay-9443.conf`，9443 端口 HTTPS 反代到 127.0.0.1:9440 |

## 负责人：日常管理

登上服务器后用 `wechat-relay` 命令：

```bash
wechat-relay accounts                              # 服务器上有哪些号
wechat-relay check                                 # 每个号能不能拿到 access_token（白名单对不对）
wechat-relay user add 小王 SECONDCURVE              # 加同事，只能发第二曲线；会打印令牌，只显示一次
wechat-relay user add 小李 BINGGANAGI,ANDSEE        # 能发两个号
wechat-relay user add 饼干哥哥 "*"                  # 全部号
wechat-relay user set 小王 SECONDCURVE,ANDSEE       # 改权限
wechat-relay user reset 小王                        # 换令牌（旧的立即作废）
wechat-relay user disable 小王                      # 停用；enable 恢复；remove 删除
wechat-relay user list
wechat-relay log 50                                # 最近 50 次发布
```

加新公众号：在 `/opt/wechat-relay/accounts.env` 里加两行，不用重启：

```
# 新号的名字
WECHAT_NEWALIAS_APP_ID=wx...
WECHAT_NEWALIAS_APP_SECRET=...
```

再去这个号的后台把服务器 IP 加进 IP 白名单，跑一次 `wechat-relay check NEWALIAS`。

## 同事：本地怎么配

1. 打开工作台 → 设置 → 我 → 「公众号发布中转」
2. 中转地址填负责人给的 `https://<服务器IP>:9443`，令牌填负责人发的 `cwr_...`，保存
3. 点「测试连接」，能看到自己能发的号，每个都是「通」就好了

之后「同步公众号」照常用，不用填 AppSecret，也不用管自己的 IP。

不用工作台时，在 `~/.content-workbench/secrets/wechat.env`（Windows 是 `%USERPROFILE%\.content-workbench\secrets\wechat.env`）里写两行，效果一样：

```
WECHAT_RELAY_URL=https://<服务器IP>:9443
WECHAT_RELAY_TOKEN=cwr_...
```

## 接口

所有接口除 `/health` 外都要 `Authorization: Bearer <令牌>`。

| 接口 | 说明 |
|------|------|
| `GET /health` | 活着没 |
| `GET /v1/me` | 令牌是谁、能发哪些号 |
| `GET /v1/accounts/{alias}/check` | 这个号能不能拿到 access_token |
| `POST /v1/drafts` | 建草稿，`multipart/form-data`，字段见下 |
| `POST /v1/drafts/get` | `{"account","media_id"}`，拉回微信清洗后的草稿核对排版 |

`POST /v1/drafts` 的字段：

- `account`（必填）公众号 alias，大小写无所谓
- `title`（必填）、`content`（必填，HTML，有 `<body>` 只取 body）
- `author`、`digest`、`content_source_url`、`need_open_comment`（默认 1）、`only_fans_can_comment`（默认 0）
- 图片：正文里写 `src="relay-img://1"`，同时上传文件字段 `img_1`；正文里的 base64 图片也会自动处理
- 封面：文件字段 `cover`；或 `cover_ref=1` 指定用哪张正文图；都没有就用正文第一张图

服务器会把 `<div>/<figure>/<figcaption>` 换成 `<section>`；正文图超过 1MB、或是 webp 之类微信不收的格式，用 ImageMagick 转成 JPEG。access_token 用 `stable_token` 接口拿并缓存，不会把别处正在用的 token 挤掉。

## 部署

要一台有固定公网 IP 的 Linux 服务器（脚本按 Debian/Ubuntu 写），装好 Node 20+ 和 nginx，有一张能用的 HTTPS 证书（可以是 Let's Encrypt 的 IP 证书，也可以是域名证书，用域名时 nginx 的 server_name 自己改）。

```bash
# 本机
scp -r relay/server.mjs relay/deploy root@<服务器IP>:/opt/wechat-relay/
# 服务器上：先写好 /opt/wechat-relay/accounts.env，再
CERT=/path/fullchain.pem CERT_KEY=/path/privkey.pem bash /opt/wechat-relay/deploy/install.sh
wechat-relay check            # 每个号都 ✓ 才算通，✗ 的按提示去加白名单
wechat-relay user add 自己 "*"
```

只改了 `server.mjs` 时：

```bash
scp relay/server.mjs root@<服务器IP>:/opt/wechat-relay/server.mjs
ssh root@<服务器IP> 'chown wxrelay:wxrelay /opt/wechat-relay/server.mjs && systemctl restart wechat-relay'
```
