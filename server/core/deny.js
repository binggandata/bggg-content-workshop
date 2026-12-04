// 工作台不让打开的文件：隐藏文件、.env、私钥证书，以及名字里带 secret / credential / token 的配置文件。
// 只看文件名、只拦配置类扩展名：稿件目录叫 token、文章叫《Token 优化师》.md 都照常能打开。
const CONFIG_EXT = /\.(json|ya?ml|toml|ini|cfg|conf|plist|env|txt)$/i;
export function deniedPath(rel) {
  const parts = String(rel || "").split("/");
  if (parts.some((x) => x.startsWith("."))) return true;
  const name = parts[parts.length - 1] || "";
  if (/\.(env|key|pem|p12|pfx)$/i.test(name)) return true;
  if (/secret|credential|token/i.test(name) && (CONFIG_EXT.test(name) || !name.includes("."))) return true;
  return false;
}
