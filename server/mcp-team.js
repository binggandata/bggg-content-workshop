// 2.0 新增的 MCP 工具：团队协作。页面按钮调的是同一批接口（api.js），角色在这里校验。
const str = (d) => ({ type: "string", description: d });
const arr = (d) => ({ type: "array", items: { type: "string" }, description: d });

export const TEAM_TOOLS = [
  { name: "list_my_tasks", description: "当前用户的任务：等我处理（待开始、要改）、我在写的、等我审的；负责人还有待发的。", inputSchema: { type: "object", properties: {} } },
  { name: "team_status", description: "团队进度：每个成员各状态有几篇、等审的稿件、本周三短两长排了几篇。", inputSchema: { type: "object", properties: {} } },
  { name: "create_article", description: "立项：新建一篇稿件（一句话立项用它）。不写 assignee 就是当前用户自己写；派给别人只有负责人能做。调用前先用选项块让作者确认账号、篇幅和挂哪些资料。", inputSchema: { type: "object", properties: { title: str("标题"), account: str("账号文件夹名（01_Accounts 下的目录名）"), length: { type: "string", enum: ["短文", "长文"] }, assignee: str("作者的成员 id 或名字"), reviewer: str("审稿人成员 id，默认负责人"), due: str("截稿日 YYYY-MM-DD"), research: arr("挂的资料库目录，如 02_Research/xxx"), task: str("任务单：一段话写清楚要求"), topic: str("来自哪张选题卡（00_Topics/xxx.md）"), series: str("系列目录") }, required: ["title", "account"] } },
  { name: "assign_task", description: "负责人派活：把一张或几张选题卡派给某位成员，每张卡建一篇稿件。", inputSchema: { type: "object", properties: { topics: arr("选题卡路径 00_Topics/xxx.md"), assignee: str("成员 id 或名字"), due: str("截稿日 YYYY-MM-DD"), length: { type: "string", enum: ["短文", "长文"] }, account: str("账号文件夹名，不写就用选题卡上的") }, required: ["topics", "assignee"] } },
  { name: "run_checks", description: "对一篇稿件跑提交前自查：流水线、禁止词、引号、emoji、分割线、中英文空格、篇幅、账号范围、公众号 HTML。返回每项结果。", inputSchema: { type: "object", properties: { project: str("稿件路径或文件夹名") }, required: ["project"] } },
  { name: "add_review_comment", description: "审稿人写一条审稿意见（稿件要在待审）。quote 是引用的原文，text 是意见和改法。", inputSchema: { type: "object", properties: { project: str("稿件路径"), quote: str("原文"), text: str("意见") }, required: ["project", "text"] } },
  { name: "list_library", description: "列出资料库（02_Research）：名字、文件数、能不能用、有几条新资料没整理、被哪些稿件用了。", inputSchema: { type: "object", properties: { query: str("名字关键词") } } },
];

export async function callTeam(host, name, a, ctx = {}) {
  const me = host.me();
  const art = host.articles;
  if (!TEAM_TOOLS.some((t) => t.name === name)) return undefined;
  host.scan();
  if (name === "list_my_tasks") {
    const h = art.home(me);
    const brief = (x) => ({ project: x.dir, title: x.title, status: x.status, due: x.due || undefined, next: x.next.text });
    return { me: me?.name, todo: h.todo.map(brief), writing: h.writing.map(brief), review: h.review.map(brief), ship: h.ship.map(brief) };
  }
  if (name === "team_status") {
    const t = art.teamStatus(me);
    return { members: t.members.map((m) => ({ id: m.id, name: m.name, role: m.role, ...m.count, 等他审: m.reviewing })), review: t.review.map((x) => ({ project: x.dir, title: x.title, writer: x.writer?.name })), week: t.week };
  }
  if (name === "create_article") {
    const dir = art.create(me, a);
    // 从首页对话立的项：把作者在那段对话里说的话带进稿件（初稿的想法），记下来源对话，页面左边自动打开这篇
    // 这一轮结束时再交接（对话还在跑，不能半路搬走）
    if (String(ctx.chat || "").startsWith("@global")) { const s = [...host.chat.globalRuns].find((x) => x.projectDir === ctx.chat && x.running) || host.chat.sessions.get(ctx.chat); if (s) host.linkRun(s, dir); }
    return { ok: true, project: dir, note: "已立项。这一轮回复结束后，工作台左边会打开这篇稿件，这段对话也会整段接过去继续。现在只用一两句话告诉作者立好了，不要开始写正文。" };
  }
  if (name === "assign_task") {
    const who = host.team.get(a.assignee) || host.team.byName(a.assignee);
    if (!who) throw new Error(`团队里没有 ${a.assignee}`);
    return { ok: true, projects: art.assignTopics(me, { paths: a.topics, assignee: who.id, due: a.due, length: a.length, account: a.account }) };
  }
  if (name === "run_checks") return art.gates(art.find(a.project));
  if (name === "add_review_comment") return art.addComment(me, a.project, { quote: a.quote, text: a.text });
  if (name === "list_library") {
    const q = String(a.query || "").toLowerCase();
    return host.store.research.filter((r) => !q || r.name.toLowerCase().includes(q)).map((r) => ({ dir: r.dir, name: r.name, files: r.files, status: r.status === "已提炼" ? "可用" : "整理中", pending: r.pending, used_by: (r.usedBy || []).map((p) => p.dir) }));
  }
}
