// 2.0 的流程：13 个模块归成 6 个阶段，一篇稿件只有 6 个状态。纯函数，有测试。

export const STAGES = [
  { id: "topic", name: "定题", modules: ["topic", "brief", "plan"] },
  { id: "prep", name: "备料", modules: ["research", "context", "practice"] },
  { id: "draft", name: "初稿", modules: ["draft"] },
  { id: "review", name: "审改", modules: ["write", "review_loop"] },
  { id: "ship", name: "出品", modules: ["cover", "layout", "publish"] },
  { id: "derive", name: "一鱼多吃", modules: ["derive"] },
];

export const STATUSES = ["待开始", "在写", "待审", "要改", "待发", "已发"];

// 新状态 → 旧看板状态的下标（旧插件按 statuses 列表读，写的时候顺手同步，旧插件还能用）
const LEGACY_INDEX = { 待开始: 0, 在写: 1, 待审: 1, 要改: 1, 待发: 2, 已发: 3 };
export function legacyStatus(stage, statuses) {
  const list = statuses?.length ? statuses : ["构思", "在写", "待发", "已发"];
  return list[Math.min(LEGACY_INDEX[stage] ?? 1, list.length - 1)];
}

// 一个阶段的颜色：有进行中就是进行中；有该更新就是该更新；相关模块都完成是完成；做了一部分算进行中
export function stageState(moduleStates, ids, onDesk = []) {
  const rel = ids.filter((id) => moduleStates[id] && (onDesk.includes(id) || moduleStates[id].state !== "empty"));
  if (!rel.length) return "empty";
  const st = rel.map((id) => moduleStates[id].state);
  if (st.includes("live")) return "live";
  if (st.includes("stale")) return "stale";
  if (st.every((s) => s === "done")) return "done";
  if (st.some((s) => s === "done")) return "live";
  return "empty";
}

export function stagesOf(p, modules) {
  const name = (id) => modules.find((m) => m.id === id)?.name || id;
  return STAGES.map((s) => {
    let state = stageState(p.moduleStates || {}, s.modules, p.modules || []);
    // 初稿：定稿了才算完成；有稿子没定稿算进行中
    if (s.id === "draft") {
      const d = p.moduleStates?.draft;
      const w = p.moduleStates?.write;
      if (p.draftLocked || (w && w.state !== "empty")) state = d?.state === "stale" ? "stale" : "done";
      else if (d && d.state !== "empty") state = "live";
    }
    return { id: s.id, name: s.name, state, modules: s.modules.filter((id) => p.moduleStates?.[id]).map((id) => ({ id, name: name(id), state: p.moduleStates[id].state, score: p.moduleStates[id].score })) };
  });
}

// 有没有开始写：初稿、终稿、大纲、实操任何一个有产出
export function hasWork(p) {
  return ["draft", "write", "plan", "practice"].some((id) => p.moduleStates?.[id] && p.moduleStates[id].state !== "empty");
}

// 稿件状态：project.md 的 stage 优先，自动推进两步（待开始 → 在写、待发 → 已发）；老项目从旧 status 推
export function articleStatus(p, { published = false, today = "" } = {}) {
  if (p.published || published) return "已发";
  const fm = p.fm || {};
  const pastDue = fm.publish_at && today && String(fm.publish_at).slice(0, 10) < today;
  let st = STATUSES.includes(fm.stage) ? fm.stage : null;
  if (!st) {
    const old = String(fm.status || p.status || "");
    if (old === "已发" || old === "已发布") st = "已发";
    else if (old === "待发") st = "待发";
    else if (old === "在写") st = "在写";
    else st = "待开始";
  }
  if (st === "待开始" && hasWork(p)) st = "在写";
  if (st === "待发" && p.uploaded && pastDue) st = "已发";
  return st;
}

// 现在等谁、做什么：卡片上那一句话和主按钮
export function nextStep(status, { isWriter, isReviewer, isLeader, comments = 0 } = {}) {
  switch (status) {
    case "待开始": return { who: "writer", text: "等作者开始", action: isWriter ? "开始" : null };
    case "在写": return { who: "writer", text: "作者在写", action: isWriter ? "继续" : null };
    case "待审": return { who: "reviewer", text: "等审稿", action: isReviewer ? "去审" : null };
    case "要改": return { who: "writer", text: comments ? `退回了，${comments} 条意见` : "退回了，等作者改", action: isWriter ? "去改" : null };
    case "待发": return { who: "leader", text: "等排期和同步公众号", action: isLeader ? "去发" : null };
    case "已发": return { who: null, text: "已发出", action: null };
    default: return { who: null, text: status, action: null };
  }
}

// 初稿进度：二级标题算一节，正文是「（待写）」的算没写
export function draftProgress(text) {
  const body = String(text || "").replace(/^---[\s\S]*?---\n?/, "");
  const parts = body.split(/^##\s+/m).slice(1);
  const total = parts.length;
  const todo = parts.filter((s) => { const rest = s.split("\n").slice(1).join("\n").trim(); return !rest || /^[（(]待写[)）]$/.test(rest); }).length;
  return { total, written: total - todo };
}

// 本周（周一到周日）的 YYYY-MM-DD 范围
export function weekRange(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const k = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  const day = (d.getDay() + 6) % 7;
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { from: k(mon), to: k(sun) };
}
