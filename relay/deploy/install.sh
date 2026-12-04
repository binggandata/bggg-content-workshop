#!/usr/bin/env bash
# 在服务器上以 root 运行（先把 server.mjs 和 deploy/ 放到 /opt/wechat-relay/，写好 accounts.env）：
#   CERT=/path/fullchain.pem CERT_KEY=/path/privkey.pem bash /opt/wechat-relay/deploy/install.sh
# 可选：PUBLIC_IP（默认自动探测公网 IPv4）、NODE（默认 PATH 里的 node，要 20+）、NGINX_DIR（默认 /etc/nginx/conf.d）
set -euo pipefail
APP=/opt/wechat-relay
NODE=${NODE:-$(command -v node || true)}
PUBLIC_IP=${PUBLIC_IP:-$(curl -4 -s --max-time 8 https://ifconfig.me || true)}
NGINX_DIR=${NGINX_DIR:-/etc/nginx/conf.d}
: "${CERT:?要设 CERT=证书 fullchain 路径}"; : "${CERT_KEY:?要设 CERT_KEY=证书私钥路径}"
[ -x "$NODE" ] || { echo "找不到 node（要 20+），用 NODE=/path/to/node 指定"; exit 1; }
[ -n "$PUBLIC_IP" ] || { echo "探测不到公网 IP，用 PUBLIC_IP=x.x.x.x 指定"; exit 1; }
fill() { sed -e "s#__PUBLIC_IP__#$PUBLIC_IP#g" -e "s#__NODE__#$NODE#g" -e "s#__CERT__#$CERT#g" -e "s#__CERT_KEY__#$CERT_KEY#g" "$1"; }

id wxrelay >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin wxrelay
mkdir -p "$APP/data"
touch "$APP/accounts.env"
chown -R wxrelay:wxrelay "$APP"
chmod 700 "$APP/data"; chmod 600 "$APP/accounts.env"

command -v convert >/dev/null 2>&1 || (apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq imagemagick >/dev/null)

# 管理命令：wechat-relay user add 小王 ACCOUNT_ALIAS
cat > /usr/local/bin/wechat-relay <<SH
#!/usr/bin/env bash
cd $APP && exec runuser -u wxrelay -- env RELAY_HOME=$APP RELAY_PUBLIC_IP=$PUBLIC_IP $NODE $APP/server.mjs "\$@"
SH
chmod 755 /usr/local/bin/wechat-relay

fill "$APP/deploy/wechat-relay.service" > /etc/systemd/system/wechat-relay.service
systemctl daemon-reload
systemctl enable --now wechat-relay
systemctl restart wechat-relay

fill "$APP/deploy/wechat-relay.nginx.conf" > "$NGINX_DIR/wechat-relay-9443.conf"
nginx -t && nginx -s reload

if command -v ufw >/dev/null 2>&1; then ufw status | grep -q "9443/tcp" || ufw allow proto tcp to "$PUBLIC_IP" port 9443 comment "wechat-relay" >/dev/null; fi
sleep 1
curl -s "https://$PUBLIC_IP:9443/health"; echo
