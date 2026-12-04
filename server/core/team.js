// 团队：成员名单在 00_Dashboard/_workbench/team.md（frontmatter 的 members）。
// 2.0 上了中枢之后成员改由中枢的账号库管；本机版先放文件里，「我是谁」存在本机设置。
import { path, readText, writeText, splitFrontmatter, joinFrontmatter } from "./util";
import { WB_DIR } from "./config";

export const TEAM_PATH = `${WB_DIR}/team.md`;
export const ROLES = { leader: "负责人", writer: "作者" };

const BODY = "\n# 团队\n\n成员名单。role：leader 负责人（派活、审稿、发布、改设置），writer 作者（领任务、写、提交）。\n\n在工作台的「团队」页加人、改角色，也可以直接改这里。\n";

export class Team {
  constructor(host) { this.host = host; }
  get file() { return path.join(this.host.base, TEAM_PATH); }

  list() {
    const { fm } = splitFrontmatter(readText(this.file) || "");
    return (Array.isArray(fm.members) ? fm.members : []).filter((m) => m && m.id && m.name).map((m) => ({ id: String(m.id), name: String(m.name), role: m.role === "leader" ? "leader" : "writer", accounts: Array.isArray(m.accounts) ? m.accounts : [] }));
  }

  save(members) {
    const { fm } = splitFrontmatter(readText(this.file) || "");
    writeText(this.file, joinFrontmatter({ ...fm, members: members.map((m) => ({ id: m.id, name: m.name, role: m.role, ...(m.accounts?.length ? { accounts: m.accounts } : {}) })) }, BODY));
  }

  get(id) { return this.list().find((m) => m.id === id) || null; }
  byName(name) { const n = String(name || "").trim(); return this.list().find((m) => m.name === n || m.id === n) || null; }
  leader() { return this.list().find((m) => m.role === "leader") || null; }

  newId(name) {
    const ids = new Set(this.list().map((m) => m.id));
    let base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "m";
    let id = base, k = 1;
    while (ids.has(id) || id === "m") id = `${base}${++k}`;
    return id;
  }

  upsert({ id, name, role, accounts }) {
    const list = this.list();
    const n = String(name || "").trim().slice(0, 20);
    if (!n) throw new Error("名字不能为空");
    if (list.some((m) => m.name === n && m.id !== id)) throw new Error(`已经有叫「${n}」的成员`);
    if (id) {
      const m = list.find((x) => x.id === id);
      if (!m) throw new Error("没有这个成员");
      if (m.role === "leader" && role === "writer" && list.filter((x) => x.role === "leader").length === 1) throw new Error("至少要留一位负责人");
      Object.assign(m, { name: n, role: role || m.role, accounts: accounts || m.accounts });
      this.save(list);
      return m;
    }
    const m = { id: this.newId(n), name: n, role: role === "leader" ? "leader" : "writer", accounts: accounts || [] };
    this.save([...list, m]);
    return m;
  }

  remove(id) {
    const list = this.list();
    const m = list.find((x) => x.id === id);
    if (!m) return;
    if (m.role === "leader" && list.filter((x) => x.role === "leader").length === 1) throw new Error("至少要留一位负责人");
    this.save(list.filter((x) => x.id !== id));
  }
}
