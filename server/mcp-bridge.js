// Antigravity（agy）的 MCP 转接：agy 只认全局 ~/.gemini/config/mcp_config.json，不能每次运行单独挂服务器。
// 全局登记这个 stdio 小程序一次；工作台启动 agy 时把这段对话的 MCP 地址放进环境变量 CW_MCP_URL，
// 它把 agy 的每条请求原样转发过去。不是从工作台启动的 agy（没有这个变量）就不暴露任何工具。
const http = require("http");
const URL_ = process.env.CW_MCP_URL || "";
const out = (m) => process.stdout.write(JSON.stringify(m) + "\n");

function forward(msg) {
  return new Promise((resolve) => {
    const u = new URL(URL_);
    const body = JSON.stringify(msg);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "Content-Length": Buffer.byteLength(body) } }, (res) => {
      let t = ""; res.on("data", (c) => (t += c)); res.on("end", () => { if (!t.trim()) return resolve(null); try { resolve(JSON.parse(t)); } catch { resolve(msg.id != null ? { jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `工作台返回了无法解析的内容（HTTP ${res.statusCode}）` } } : null); } });
    });
    req.on("error", (e) => resolve(msg.id != null ? { jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `连不上内容工作台：${e.message}` } } : null));
    req.end(body);
  });
}

async function handle(msg) {
  if (!URL_) {
    if (msg.id == null) return null;
    if (msg.method === "initialize") return { jsonrpc: "2.0", id: msg.id, result: { protocolVersion: msg.params?.protocolVersion || "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "workbench (未连接)", version: "1" } } };
    if (msg.method === "tools/list") return { jsonrpc: "2.0", id: msg.id, result: { tools: [] } };
    if (msg.method === "ping") return { jsonrpc: "2.0", id: msg.id, result: {} };
    return { jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "只有从内容工作台里启动时才能用" } };
  }
  return forward(msg);
}

let buf = "";
process.stdin.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    handle(msg).then((r) => { if (r) (Array.isArray(r) ? r : [r]).forEach(out); });
  }
});
process.stdin.on("end", () => process.exit(0));
