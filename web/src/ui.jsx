// 小组件：按钮、标签、头像、五个点、弹窗、菜单、Markdown、提示
import { useEffect, useRef, useState } from "preact/hooks";
import { marked } from "marked";
import { useStore, toasts, openFile, openArticle, dismissToast, post, fail, toast, rawUrl } from "./api";

export const cx = (...a) => a.filter(Boolean).join(" ");

export function Btn({ kind = "", small, children, ...p }) {
  return <button type="button" class={cx("btn", kind && `btn-${kind}`, small && "btn-sm")} {...p}>{children}</button>;
}

export const STATUS_TONE = { 待开始: "", 在写: "clay", 待审: "gold", 要改: "rose", 待发: "sky", 已发: "sage" };
export function Tag({ tone = "", children, title }) { return <span class={cx("tag", tone && `tag-${tone}`)} title={title}>{children}</span>; }
export function StatusTag({ s }) { return <Tag tone={STATUS_TONE[s]}>{s}</Tag>; }

const AV = ["sky", "clay", "sage", "gold", "rose"];
export function Avatar({ m, size = 20 }) {
  if (!m) return null;
  const i = [...String(m.id || m.name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length;
  return <span class={`av av-${AV[i]}`} style={{ width: size, height: size, fontSize: size * 0.55 }} title={m.name}>{String(m.name).slice(0, 1)}</span>;
}

const SN = { done: "完成", live: "进行中", stale: "该更新", empty: "空" };
export function Dots({ stages }) {
  return <span class="dots">{(stages || []).map((s) => <i key={s.id} class={`d-${s.state}`} title={`${s.name}：${SN[s.state]}`} />)}</span>;
}

// 右键菜单：贴着鼠标弹出，点外面、滚动、Esc 都会关
export function CtxMenu({ x, y, items, onClose }) {
  const ref = useRef();
  useEffect(() => {
    const off = (e) => { if (!ref.current?.contains(e.target)) onClose(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onClose(); } };
    setTimeout(() => document.addEventListener("mousedown", off), 0);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", onClose);
    document.addEventListener("scroll", onClose, true);
    return () => { document.removeEventListener("mousedown", off); window.removeEventListener("keydown", key, true); window.removeEventListener("resize", onClose); document.removeEventListener("scroll", onClose, true); };
  }, []);
  const left = Math.max(8, Math.min(x, window.innerWidth - 230)), top = Math.max(8, Math.min(y, window.innerHeight - 40 * items.length - 16));
  return (
    <div class="menu ctx-menu" ref={ref} style={{ position: "fixed", left: `${left}px`, top: `${top}px` }} onContextMenu={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
      {items.filter(Boolean).map((it, i) => it === "-" ? <div key={i} class="menu-sep" /> :
        <div key={i} class="menu-item" onClick={() => { onClose(); it.onClick?.(); }}><span class="grow">{it.label}</span>{it.hint && <span class="muted small">{it.hint}</span>}</div>)}
    </div>
  );
}

// 工作台里能直接打开的文件：文本类和图片进标签页，PDF / 音视频交给浏览器，别的（docx、zip…）在访达里找
const TAB_EXT = /\.(md|markdown|txt|html?|json|ya?ml|csv|tsv|log|js|ts|py|sh|css|xml|srt|vtt|png|jpe?g|webp|gif|svg)$/i;
const BROWSER_EXT = /\.(pdf|mp4|mov|webm|m4a|mp3|wav)$/i;
export const revealFile = (path) => post("/api/reveal", { path }).catch(fail);
export function openAny(path) {
  if (TAB_EXT.test(path)) return openFile(path);
  if (BROWSER_EXT.test(path)) return window.open(rawUrl(path), "_blank", "noopener");
  revealFile(path);
}
export function fileMenu(path, extra = []) {
  const how = TAB_EXT.test(path) ? "新标签页" : BROWSER_EXT.test(path) ? "浏览器" : "访达";
  return [...extra, { label: "打开", hint: how, onClick: () => openAny(path) }, { label: "在访达中显示", onClick: () => revealFile(path) },
    { label: "复制路径", onClick: () => navigator.clipboard?.writeText(path).then(() => toast("路径复制好了"), fail) }];
}
export function useCtx() {
  const [m, setM] = useState(null);
  const open = (items) => (e) => { e.preventDefault(); e.stopPropagation(); setM({ x: e.clientX, y: e.clientY, items }); };
  return [open, m && <CtxMenu {...m} onClose={() => setM(null)} />];
}
export function FileChip({ path, label }) {
  const [ctx, menu] = useCtx();
  return <span class="chip file-chip" title={`${path}\n点击打开，右键更多`} onClick={() => openAny(path)} onContextMenu={ctx(fileMenu(path))}>{label || fileName(path)}{menu}</span>;
}

// 看图：点缩略图在当前页放大，←/→ 翻页，Esc 或点空白关掉
export function Lightbox({ list, index, onClose, src = (f) => f, name = (f) => f }) {
  const [i, setI] = useState(index);
  const n = list.length, f = list[i];
  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") onClose?.();
      else if (e.key === "ArrowRight") setI((x) => (x + 1) % n);
      else if (e.key === "ArrowLeft") setI((x) => (x - 1 + n) % n);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [n]);
  if (!f) return null;
  const step = (d) => (e) => { e.stopPropagation(); setI((x) => (x + d + n) % n); };
  return (
    <div class="lightbox" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div class="lb-top"><span class="clamp1">{name(f)}</span>{n > 1 && <span class="lb-count">{i + 1} / {n}</span>}<button class="lb-x" onClick={onClose} title="关闭 (Esc)">×</button></div>
      {n > 1 && <button class="lb-nav lb-prev" onClick={step(-1)} title="上一张 (←)">‹</button>}
      <img src={src(f)} onClick={(e) => e.stopPropagation()} />
      {n > 1 && <button class="lb-nav lb-next" onClick={step(1)} title="下一张 (→)">›</button>}
    </div>
  );
}

export function Thumbs({ list, src = (f) => f, name = (f) => f, files }) {
  const [open, setOpen] = useState(-1);
  const [ctx, menu] = useCtx();
  return (
    <div class="thumbs">
      {list.map((f, i) => <img key={f} src={src(f)} title={name(f)} onClick={() => setOpen(i)} onContextMenu={files ? ctx(fileMenu(f, [{ label: "放大看", onClick: () => setOpen(i) }, "-"])) : undefined} />)}
      {menu}
      {open >= 0 && <Lightbox list={list} index={open} src={src} name={name} onClose={() => setOpen(-1)} />}
    </div>
  );
}

export function Modal({ title, onClose, children, wide, foot }) {
  const box = useRef();
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose?.(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  // 浏览器只认页面里第一个 autofocus，弹窗里的要手动聚焦
  useEffect(() => { setTimeout(() => box.current?.querySelector("[autofocus], textarea:not([disabled]), input:not([disabled]):not([type=checkbox]):not([type=file])")?.focus(), 30); }, []);
  return (
    <div class="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div class={cx("modal", wide && "modal-wide")} ref={box}>
        <div class="modal-head"><b>{title}</b><button class="x" onClick={onClose}>×</button></div>
        <div class="modal-body">{children}</div>
        {foot && <div class="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

// 下拉菜单：items [{ label, onClick, checked, danger, hint }] 或 "-"
// 菜单按按钮在屏幕上的位置摆：下面放不下就往上开，高度不超过能用的空间，太长就滚动；用 fixed 定位，不会被外层裁掉
function placeMenu(btn, align) {
  const r = btn.getBoundingClientRect();
  const vh = window.innerHeight, vw = window.innerWidth, gap = 6, pad = 8;
  const below = vh - r.bottom - gap - pad, above = r.top - gap - pad;
  const up = below < 320 && above > below;
  const st = { position: "fixed", top: "auto", bottom: "auto", left: "auto", right: "auto", maxHeight: `${Math.max(160, up ? above : below)}px` };
  if (up) st.bottom = `${vh - r.top + gap}px`; else st.top = `${r.bottom + gap}px`;
  if (align === "right") st.right = `${Math.max(pad, vw - r.right)}px`; else st.left = `${Math.max(pad, Math.min(r.left, vw - 220))}px`;
  return st;
}

export function Menu({ button, items, align = "left" }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef();
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const close = () => setOpen(false);
    const onScroll = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    // Esc 先关菜单，不往下传（输入框里的 Esc 是停止 Agent，不能误伤）
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setOpen(false); } };
    window.addEventListener("keydown", onKey, true);
    setTimeout(() => document.addEventListener("mousedown", off), 0);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", onScroll, true);
    return () => { document.removeEventListener("mousedown", off); window.removeEventListener("resize", close); document.removeEventListener("scroll", onScroll, true); window.removeEventListener("keydown", onKey, true); };
  }, [open]);
  const toggle = (e) => { e.stopPropagation(); if (!open) setPos(placeMenu(ref.current, align)); setOpen(!open); };
  return (
    <span class="menu-wrap" ref={ref}>
      <span onClick={toggle}>{button}</span>
      {open && <div class="menu" style={pos || {}}>
        {items.filter(Boolean).map((it, i) => it === "-" ? <div key={i} class="menu-sep" /> : it.head ? <div key={i} class="menu-head">{it.head}</div> :
          <div key={i} class={cx("menu-item", it.danger && "danger", it.disabled && "disabled")} onClick={() => { if (it.disabled) return; setOpen(false); it.onClick?.(); }}>
            <span class="menu-check">{it.checked ? "✓" : ""}</span><span class="grow">{it.label}</span>{it.hint && <span class="muted small">{it.hint}</span>}
          </div>)}
      </div>}
    </span>
  );
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
marked.use({ breaks: true, gfm: true, renderer: { html(t) { return esc(typeof t === "string" ? t : t.text || ""); } } });
// 回复里写的库内路径（`01_Accounts/…`）可以点：稿件目录打开稿件，文件打开查看器
const PATH_RE = /^(0\d_[^\s`]+|Templates\/[^\s`]+|CLAUDE\.md)$/;
const ARTICLE_RE = /^01_Accounts\/[^/]+\/(Drafts|Published)\/[^/]+\/?$/;
export function clickPath(p) {
  const clean = String(p).replace(/\/$/, "").replace(/[，。、；：]$/, "");
  const art = clean.match(/^(01_Accounts\/[^/]+\/(?:Drafts|Published)\/[^/]+)(\/.*)?$/);
  if (art && !art[2]) return openArticle(art[1]);
  if (/\.[a-z0-9]{1,5}$/i.test(clean)) return openFile(clean);
  if (art) return openArticle(art[1]);
  if (clean.startsWith("02_Research/")) return (location.hash = "#/library");
}
export function Md({ text, cls = "" }) {
  const html = marked.parse(String(text || "").replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => `\`${b || a}\``))
    .replace(/<code>([^<]+)<\/code>/g, (m, inner) => (PATH_RE.test(inner.replace(/&amp;/g, "&").trim()) ? `<code class="pathlink" data-p="${inner}">${inner}</code>` : m));
  return <div class={cx("md", cls)} onClick={(e) => { const c = e.target.closest?.(".pathlink"); if (c) clickPath(c.dataset.p.replace(/&amp;/g, "&")); }} dangerouslySetInnerHTML={{ __html: html }} />;
}

// 右侧对话框的宽度：拖左边那条线调，记在这台电脑的浏览器里
export function useWidth(key, def = 400, min = 320) {
  const read = () => { try { return Number(localStorage.getItem(key)) || def; } catch { return def; } };
  const [w, setW] = useState(read);
  const start = (e) => {
    e.preventDefault();
    const sx = e.clientX, sw = w, max = Math.max(min, Math.round(window.innerWidth * 0.62));
    document.body.classList.add("resizing");
    let cur = sw;
    const mv = (ev) => { cur = Math.max(min, Math.min(max, sw + (sx - ev.clientX))); setW(cur); };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); document.body.classList.remove("resizing"); try { localStorage.setItem(key, String(Math.round(cur))); } catch {} };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  const reset = () => { setW(def); try { localStorage.removeItem(key); } catch {} };
  return [w, start, reset];
}
export function Resizer({ onStart, onReset }) {
  return <div class="resizer" title="拖动调宽度，双击恢复" onPointerDown={onStart} onDblClick={onReset} />;
}

export function Empty({ children }) { return <div class="empty">{children}</div>; }

export function Toasts() {
  const list = useStore(toasts);
  return <div class="toasts">{list.map((t) => <div key={t.id} class={cx("toast", t.kind === "err" && "toast-err", t.action && "toast-act")}>{t.text}{t.action && <button class="toast-btn" onClick={() => { dismissToast(t.id); t.action.onClick(); }}>{t.action.label}</button>}</div>)}</div>;
}

export function Field({ label, children, hint }) {
  return <label class="field"><span class="field-label">{label}</span>{children}{hint && <span class="field-hint">{hint}</span>}</label>;
}

export function Seg({ value, options, onChange }) {
  return <span class="seg">{options.map(([v, l]) => <button key={v} class={cx(value === v && "on")} onClick={() => onChange(v)}>{l}</button>)}</span>;
}

export function fmtDate(t) {
  if (!t) return "";
  const d = new Date(t), pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const shortDate = (s) => (s ? String(s).slice(5, 10) : "");
export const fileName = (p) => String(p || "").split("/").pop();
