// 文件的历史版本：你自己的编辑（每个文件 5 分钟最多存一份快照）、Agent 每次改之前的样子（对话的撤销记录）、每次提交的版本（_versions/）。
// 快照存在这台电脑的 ~/.content-workbench/history/，不进写作库，不会被同步出去。
import crypto from "crypto";
import { fs, path, exists, readText, writeText, listDir, mtime } from "./core/util";

const GAP = 5 * 60 * 1000;
const KEEP = 60;
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const fromStamp = (s) => { const m = String(s).match(/(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
const LABEL = { edit: "你改之前", restore: "恢复之前", agent: "Agent 改之前", submit: "提交的版本" };

export class History {
  constructor(host) { this.host = host; this.root = path.join(host.dataDir, "history"); }
  dir(rel) { return path.join(this.root, crypto.createHash("sha1").update(rel).digest("hex").slice(0, 16)); }

  snapshot(rel, content, kind = "edit", force = false) {
    if (content == null) return null;
    const d = this.dir(rel);
    const files = listDir(d).filter((f) => f.name.endsWith(".txt")).map((f) => f.name).sort();
    const last = files[files.length - 1];
    if (!force && last && Date.now() - fromStamp(last) < GAP) return null;
    if (last && readText(path.join(d, last)) === content) return null;
    fs.mkdirSync(d, { recursive: true });
    writeText(path.join(d, "path.txt"), rel);
    const name = `${stamp()}__${kind}.txt`;
    writeText(path.join(d, name), content);
    for (const old of files.slice(0, Math.max(0, files.length + 1 - KEEP))) { try { fs.unlinkSync(path.join(d, old)); } catch {} }
    return name;
  }

  // 写之前调：内容变了才存，自己编辑 5 分钟存一份
  beforeWrite(rel, kind = "edit", force = false) {
    const abs = path.join(this.host.base, rel);
    if (!exists(abs)) return null;
    return this.snapshot(rel, readText(abs), kind, force);
  }

  list(rel) {
    const out = [];
    const d = this.dir(rel);
    for (const f of listDir(d)) {
      const m = f.name.match(/^(\d{8}-\d{6})__(\w+)\.txt$/);
      if (m) out.push({ id: `snap:${f.name}`, at: fromStamp(m[1]), kind: m[2], label: LABEL[m[2]] || m[2], size: fs.statSync(path.join(d, f.name)).size });
    }
    // Agent 改之前：稿件对话的撤销记录里有这个文件改之前的全文
    const p = this.host.store.projects.find((x) => rel.startsWith(x.dir + "/"));
    if (p) {
      const ud = path.join(p.abs, "_chat/_undo");
      for (const f of listDir(ud).filter((x) => x.name.endsWith(".json"))) {
        let rec; try { rec = JSON.parse(readText(path.join(ud, f.name))); } catch { continue; }
        const hit = (rec.files || []).find((x) => x.rel === rel && x.before != null);
        if (hit) out.push({ id: `agent:${f.name}`, at: fromStamp(f.name) || mtime(path.join(ud, f.name)), kind: "agent", label: LABEL.agent, size: hit.before.length });
      }
      // 提交的版本：只对终稿有意义
      if (/0[35]-(final|edited)\.md$/.test(rel)) {
        for (const f of listDir(path.join(p.abs, "_versions")).filter((x) => x.name.endsWith(".md"))) {
          const r = (f.name.match(/^r(\d+)-/) || [])[1];
          out.push({ id: `ver:${f.name}`, at: fromStamp(f.name), kind: "submit", label: `第 ${r} 轮提交的版本`, size: fs.statSync(path.join(p.abs, "_versions", f.name)).size });
        }
      }
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 120);
  }

  read(rel, id) {
    const [kind, name] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    if (/[\\/]|\.\./.test(name)) throw new Error("版本 id 不对");
    if (kind === "snap") return readText(path.join(this.dir(rel), name));
    const p = this.host.store.projects.find((x) => rel.startsWith(x.dir + "/"));
    if (!p) return null;
    if (kind === "agent") { const rec = JSON.parse(readText(path.join(p.abs, "_chat/_undo", name)) || "{}"); return (rec.files || []).find((x) => x.rel === rel)?.before ?? null; }
    if (kind === "ver") return readText(path.join(p.abs, "_versions", name));
    return null;
  }
}
