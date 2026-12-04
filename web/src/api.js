// 和本机服务通信：带令牌的 fetch、事件推送、几个全局小状态
import { useEffect, useState, useCallback, useRef } from "preact/hooks";

const T = window.CW_TOKEN;

export async function api(path, body, method) {
  const m = method || (body === undefined ? "GET" : "POST");
  const res = await fetch(path, { method: m, headers: { "x-cw-token": T, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data?.error || `请求失败（${res.status}）`);
  return data;
}
export const get = (path, params) => api(params ? `${path}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""))}` : path);
export const post = (path, body) => api(path, body || {}, "POST");
export const put = (path, body) => api(path, body, "PUT");
export const rawUrl = (rel) => `/raw/${T}/${String(rel).split("/").map(encodeURIComponent).join("/")}`;

// ---------- 极简的订阅仓库 ----------
export function createStore(init) {
  let v = init; const subs = new Set();
  return {
    get: () => v,
    set: (n) => { v = typeof n === "function" ? n(v) : n; subs.forEach((f) => f(v)); },
    sub: (f) => { subs.add(f); return () => subs.delete(f); },
  };
}
export function useStore(store) {
  const [v, setV] = useState(store.get());
  useEffect(() => store.sub(setV), [store]);
  return v;
}

// 文件变了服务端推「changed」，version 加一，页面跟着重新拉数据
export const version = createStore(0);
export const toasts = createStore([]);
export function toast(text, kind = "", action = null) {
  const id = Math.random().toString(36).slice(2);
  toasts.set((l) => [...l, { id, text, kind, action }]);
  setTimeout(() => toasts.set((l) => l.filter((x) => x.id !== id)), action ? 12000 : kind === "err" ? 6000 : 3500);
}
export const dismissToast = (id) => toasts.set((l) => l.filter((x) => x.id !== id));
export const fail = (e) => toast(e?.message || String(e), "err");

const chatSubs = new Set();
const meSubs = new Set();
const articleOpenSubs = new Set();
export function onArticleOpened(f) { articleOpenSubs.add(f); return () => articleOpenSubs.delete(f); }
// 模型清单更新了（命令行报了新模型）
export const modelsVer = createStore(0);
// 全局的文件查看器：任何地方点一个库里的路径都在这里打开
export const viewer = createStore(null);
// 稿件页开着时，文件开在稿件页中间的标签里，不弹窗；别的页面还是弹窗
export const fileTabs = { open: null };
export const openFile = (path) => { if (path && fileTabs.open) return fileTabs.open(path); viewer.set(path ? { path } : null); };
export function onMeChange(f) { meSubs.add(f); return () => meSubs.delete(f); }
export function onChatEvent(f) { chatSubs.add(f); return () => chatSubs.delete(f); }

let es;
export function connectEvents() {
  if (es) return;
  es = new EventSource(`/api/events?t=${T}`);
  let timer;
  es.addEventListener("changed", () => { clearTimeout(timer); timer = setTimeout(() => version.set((n) => n + 1), 150); });
  es.addEventListener("toast", (e) => { try { toast(JSON.parse(e.data).text); } catch {} });
  es.addEventListener("me", () => meSubs.forEach((f) => f()));
  es.addEventListener("models", () => modelsVer.set((n) => n + 1));
  es.addEventListener("article-linked", (e) => { try { const d = JSON.parse(e.data); const r = route.get(); if (!(r.page === "a" && r.parts[0] === d.dir)) toast(`Agent 建了稿件《${d.title}》，正在里面写`, "", { label: "打开稿件", dir: d.dir, onClick: () => openArticle(d.dir) }); version.set((n) => n + 1); } catch {} });
  es.addEventListener("open-article", (e) => { try { const d = JSON.parse(e.data); articleOpenSubs.forEach((f) => f(d)); } catch {} });
  es.addEventListener("chat", (e) => { try { const d = JSON.parse(e.data); chatSubs.forEach((f) => f(d)); } catch {} });
  es.onerror = () => {};
}

// 拉数据：version 变了自动重拉；返回 [data, reload, error]
export function useData(path, params, deps = []) {
  const ver = useStore(version);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const key = path ? `${path}?${JSON.stringify(params || {})}` : "";
  const alive = useRef(true);
  const load = useCallback(() => {
    if (!path) return;
    get(path, params).then((d) => { if (alive.current) { setData(d); setErr(null); } }).catch((e) => alive.current && setErr(e));
  }, [key]);
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [key, ver, ...deps]);
  return [data, load, err];
}

// 文件转 base64
export function fileToB64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name || `粘贴-${Date.now()}.png`, data: String(r.result).split(",")[1] || "" });
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

// ---------- 路由（hash） ----------
export const route = createStore(parseHash());
function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const [p, qs] = h.split("?");
  const parts = p.split("/").filter(Boolean).map(decodeURIComponent);
  return { page: parts[0] || "home", parts: parts.slice(1), q: Object.fromEntries(new URLSearchParams(qs || "")) };
}
window.addEventListener("hashchange", () => route.set(parseHash()));
export function go(page, ...parts) { location.hash = `#/${[page, ...parts].map((x) => encodeURIComponent(x)).join("/")}`; }
// 进了这篇稿件，「打开这篇」的提示就没用了，一起收掉
export const openArticle = (dir, stage) => { toasts.set((l) => l.filter((t) => t.action?.dir !== dir)); go("a", dir, ...(stage ? [stage] : [])); };

// 当前页面的上下文：给全局 Agent 用（在哪一页、选中了什么）
export const pageCtx = createStore({ page: "工作台", text: "" });

// 输入框的草稿：别的地方（编辑器选中一段、意见「让 Agent 改」）可以往里放字
// 没发出去的草稿存在这台电脑的浏览器里，刷新、切页面都不丢
const DRAFT_KEY = "cw-drafts";
let savedDrafts = {};
try { savedDrafts = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}") || {}; } catch {}
export const drafts = createStore(savedDrafts);
let draftTimer;
drafts.sub((d) => { clearTimeout(draftTimer); draftTimer = setTimeout(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.fromEntries(Object.entries(d).filter(([, v]) => v && v.trim())))); } catch {} }, 300); });
export function setDraft(key, text, focus = true) { drafts.set((d) => ({ ...d, [key]: text })); if (focus) setTimeout(() => document.querySelector(`[data-composer="${key}"] textarea`)?.focus(), 30); }

export const dock = createStore({ open: false });

// 引用：在稿子里选中一段点「交给 Agent」，像附件一样挂在输入框上方，可以挂好几段
const QUOTE_KEY = "cw-quotes";
let savedQuotes = {};
try { savedQuotes = JSON.parse(localStorage.getItem(QUOTE_KEY) || "{}") || {}; } catch {}
export const quotes = createStore(savedQuotes);
quotes.sub((q) => { try { localStorage.setItem(QUOTE_KEY, JSON.stringify(Object.fromEntries(Object.entries(q).filter(([, v]) => v?.length)))); } catch {} });
export function addQuote(key, q) {
  const text = String(q.text || "").trim();
  if (!text) return;
  const list = quotes.get()[key] || [];
  if (list.some((x) => x.path === q.path && x.text === text)) { toast("这段已经引用过了"); return; }
  quotes.set((all) => ({ ...all, [key]: [...list, { path: q.path, a: q.a || null, b: q.b || null, text: text.slice(0, 6000) }] }));
  toast(`引用了 ${list.length + 1} 段，在右边说要怎么改`);
  setTimeout(() => document.querySelector(`[data-composer="${key}"] textarea`)?.focus(), 30);
}
export const removeQuote = (key, i) => quotes.set((all) => ({ ...all, [key]: (all[key] || []).filter((_, j) => j !== i) }));
export const clearQuotes = (key) => quotes.set((all) => ({ ...all, [key]: [] }));

// 粘贴的长文字：不塞进输入框，做成一张卡片挂在附件的位置（像 Claude 那样），发出去时原文整段交给模型
// 刷新后不保留（可能很大），回到首页取消建稿时会原样放回
// 只看字数（不算空白）：超过 2000 字才做成卡片，几百字、分了很多行的照常进输入框
export const PASTE_MIN = 2000;
export const isLongPaste = (t) => String(t || "").replace(/\s/g, "").length > PASTE_MIN;
export const pastes = createStore({});
export const setPastes = (key, list) => pastes.set((all) => ({ ...all, [key]: list || [] }));
export const pasteSize = (t) => `${String(t || "").replace(/\s/g, "").length} 字`;
