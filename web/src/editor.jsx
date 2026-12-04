// 文件查看和编辑：Markdown 照 Obsidian 的习惯（实时预览 / 阅读两种模式，开头的 frontmatter 显示成「属性」），
// HTML 默认渲染预览、可以看源码，图片直接看。自动保存、外部改动自动刷新、选中一段可以交给 Agent 或写意见。
import { useEffect, useRef, useState, useMemo } from "preact/hooks";
import { EditorView, basicSetup } from "codemirror";
import { EditorState, Compartment, RangeSetBuilder, Transaction } from "@codemirror/state";
import { Decoration, ViewPlugin, WidgetType } from "@codemirror/view";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { html as htmlLang } from "@codemirror/lang-html";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { get, put, post, fail, toast, useStore, version, rawUrl, openFile, fileToB64 } from "./api";
import { undo, redo, undoDepth, redoDepth } from "@codemirror/commands";
import { lineDiff, foldDiff } from "./diff";
import { countDoc, RULES as WORD_RULES } from "../../server/core/wordcount.js";
import { boot } from "./state";
import { Btn, cx, fileName, Modal, fmtDate } from "./ui";
import { splitFm, joinFm, fmLines, yamlOf, renderObsidian, renderProps, linkNames, isImage, isCaption } from "./mdrender";

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "15.5px", backgroundColor: "transparent" },
  ".cm-scroller": { fontFamily: "var(--sans)", lineHeight: "1.8" },
  ".cm-content": { padding: "8px 0 40vh", maxWidth: "760px", margin: "0 auto", caretColor: "var(--clay)" },
  ".cm-gutters": { display: "none" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "var(--claysoft) !important" },
  ".cm-line": { padding: "0 28px" },
});
const codeTheme = EditorView.theme({ ".cm-scroller": { fontFamily: "var(--mono)", fontSize: "12.5px", lineHeight: "1.6" }, ".cm-content": { maxWidth: "none" } });

// 和 Obsidian 一样：标题按级别放大、加粗斜体直接显示、标记符号变淡
const obsidianStyle = HighlightStyle.define([
  { tag: t.heading1, fontSize: "1.6em", fontWeight: "700", fontFamily: "var(--serif)" },
  { tag: t.heading2, fontSize: "1.38em", fontWeight: "700", fontFamily: "var(--serif)" },
  { tag: t.heading3, fontSize: "1.2em", fontWeight: "700", fontFamily: "var(--serif)" },
  { tag: [t.heading4, t.heading5, t.heading6], fontSize: "1.05em", fontWeight: "700" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: t.link, color: "var(--clay)" },
  { tag: t.url, color: "var(--mute)" },
  { tag: t.monospace, fontFamily: "var(--mono)", fontSize: "0.88em", backgroundColor: "var(--panel2)", borderRadius: "3px" },
  { tag: t.quote, color: "var(--ink2)" },
  { tag: [t.processingInstruction, t.contentSeparator], color: "var(--mute)" },
  { tag: t.list, color: "var(--clay)" },
]);

// 实时预览：光标不在这一行时，把 # 和 ** 这些标记藏起来（光标进来就显示，方便改）
const HIDE = new Set(["HeaderMark", "EmphasisMark", "StrikethroughMark"]);
function buildHide(view) {
  const b = new RangeSetBuilder();
  const st = view.state;
  const active = new Set();
  for (const r of st.selection.ranges) for (let l = st.doc.lineAt(r.from).number; l <= st.doc.lineAt(r.to).number; l++) active.add(l);
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(st).iterate({ from, to, enter: (n) => {
      const inline = n.name === "CodeMark" && n.node.parent?.name === "InlineCode";
      if (!HIDE.has(n.name) && !inline) return;
      if (active.has(st.doc.lineAt(n.from).number)) return;
      let end = n.to;
      if (n.name === "HeaderMark" && st.doc.sliceString(end, end + 1) === " ") end++;
      if (end > n.from) b.add(n.from, end, Decoration.replace({}));
    } });
  }
  return b.finish();
}
class ImageWidget extends WidgetType {
  constructor(src, alt) { super(); this.src = src; this.alt = alt; }
  eq(o) { return o.src === this.src && o.alt === this.alt; }
  toDOM() {
    const w = document.createElement("span");
    w.className = "cm-img";
    const img = document.createElement("img");
    img.src = this.src; img.alt = this.alt; img.loading = "lazy";
    img.onerror = () => { w.classList.add("is-broken"); w.title = "图片找不到"; };
    w.appendChild(img);
    if (isCaption(this.alt)) { const c = document.createElement("span"); c.className = "cm-img-cap"; c.textContent = this.alt; w.appendChild(c); }
    return w;
  }
  ignoreEvent() { return false; }
}
// 图片地址：相对路径按文件所在目录算，变成库里文件的地址
const imgSrc = (src, filePath) => {
  if (/^(https?:|data:)/.test(src)) return src;
  const dir = String(filePath || "").split("/").slice(0, -1);
  for (const seg of decodeURIComponent(src).split("/")) { if (seg === "..") dir.pop(); else if (seg && seg !== ".") dir.push(seg); }
  return rawUrl(dir.join("/"));
};
const imagePreview = (filePath) => ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = this.build(v); }
  update(u) { if (u.docChanged || u.selectionSet || u.viewportChanged) this.decorations = this.build(u.view); }
  build(view) {
    const b = new RangeSetBuilder();
    const st = view.state;
    const active = new Set();
    for (const r of st.selection.ranges) for (let l = st.doc.lineAt(r.from).number; l <= st.doc.lineAt(r.to).number; l++) active.add(l);
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = st.doc.lineAt(pos);
        if (!active.has(line.number)) {
          for (const m of line.text.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
            b.add(line.from + m.index, line.from + m.index + m[0].length, Decoration.replace({ widget: new ImageWidget(imgSrc(m[2], filePath), m[1]) }));
          }
        }
        pos = line.to + 1;
      }
    }
    return b.finish();
  }
}, { decorations: (v) => v.decorations });

const livePreview = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = buildHide(v); }
  update(u) { if (u.docChanged || u.selectionSet || u.viewportChanged) this.decorations = buildHide(u.view); }
}, { decorations: (v) => v.decorations });

const kindOf = (p) => (/\.html?$/i.test(p) ? "html" : isImage(p) ? "image" : /\.(md|markdown)$/i.test(p) ? "md" : "text");
const MODE_KEY = "cw-md-mode";
const savedMode = () => { try { return localStorage.getItem(MODE_KEY) || "edit"; } catch { return "edit"; } };

// ---------- 属性面板（编辑模式）：像 Obsidian 一样逐项改 ----------
// compact：沉浸式改稿里默认收成一行（标题 · 状态 · 日期 · 正文字数），点开才是完整表格
function Properties({ raw, data, readOnly, onChange, compact, words, onWords }) {
  const [open, setOpen] = useState(!compact);
  const [src, setSrc] = useState(false);
  useEffect(() => { setOpen(!compact); }, [compact]);
  if (raw == null) return null;
  const obj = data && typeof data === "object" && !Array.isArray(data) ? data : null;
  if (compact && !open) {
    const pick = (k) => (obj && obj[k] != null && typeof obj[k] !== "object" ? String(obj[k]) : "");
    const bits = [pick("status"), pick("date")].filter(Boolean);
    return (
      <div class="props props-line">
        <a class="props-line-k" onClick={() => setOpen(true)} title="展开全部属性">▸ 属性{obj ? ` ${Object.keys(obj).length}` : ""}</a>
        {pick("title") && <span class="props-line-title clamp1" title={pick("title")}>{pick("title")}</span>}
        {bits.map((b, i) => <span key={i} class="props-line-bit">{b}</span>)}
        <span class="grow" />
        {words != null && <a class="props-line-wc" title="字数统计（公众号口径），点开看构成" onClick={onWords}>正文 {words.toLocaleString("en-US")} 字</a>}
      </div>
    );
  }
  const set = (k, v) => onChange(yamlOf({ ...obj, [k]: v }));
  const del = (k) => { const n = { ...obj }; delete n[k]; onChange(Object.keys(n).length ? yamlOf(n) : ""); };
  return (
    <div class="props props-edit">
      <div class="props-head"><a onClick={() => setOpen(!open)}>{open ? "▾" : "▸"} 属性{obj ? ` ${Object.keys(obj).length}` : ""}</a><span class="grow" />{open && <a class="small" onClick={() => setSrc(!src)}>{src ? "表格" : "源码"}</a>}</div>
      {open && (src || !obj ? <textarea class="props-src" defaultValue={raw} readOnly={readOnly} rows={Math.min(14, raw.split("\n").length + 1)} onBlur={(e) => e.target.value !== raw && onChange(e.target.value)} />
        : Object.entries(obj).map(([k, v]) => (
          <div class="prop" key={k}>
            <span class="prop-k" title={k}>{k}</span>
            <span class="prop-v">
              {Array.isArray(v) ? <span class="prop-list">{v.map((x, i) => <span key={i} class="prop-chip">{typeof x === "object" ? JSON.stringify(x) : String(x)}{!readOnly && <i onClick={() => set(k, v.filter((_, j) => j !== i))}>×</i>}</span>)}
                {!readOnly && <input class="prop-add" placeholder="+" onKeyDown={(e) => { if (e.key === "Enter" && e.target.value.trim()) { set(k, [...v, e.target.value.trim()]); e.target.value = ""; } }} />}</span>
                : v && typeof v === "object" ? <code class="small">{JSON.stringify(v)}</code>
                : <input class="prop-input" defaultValue={v == null ? "" : String(v)} readOnly={readOnly} key={String(v)} onBlur={(e) => { const nv = e.target.value; if (nv !== String(v ?? "")) set(k, typeof v === "number" && nv !== "" && !isNaN(+nv) ? +nv : nv); }} onKeyDown={(e) => e.key === "Enter" && e.target.blur()} />}
            </span>
            {!readOnly && <a class="prop-del" title="删掉这项" onClick={() => del(k)}>×</a>}
          </div>
        )))}
    </div>
  );
}

// ---------- 历史版本：看每一版、和现在对比、一键恢复 ----------
function HistoryModal({ path, current, writable, onClose, onRestored }) {
  const [items, setItems] = useState(null);
  const [sel, setSel] = useState(null);
  const [content, setContent] = useState(null);
  const [view, setView] = useState("diff");
  useEffect(() => { get("/api/history", { path }).then((r) => { setItems(r.items); if (r.items[0]) setSel(r.items[0].id); }).catch(fail); }, [path]);
  useEffect(() => { if (!sel) return; setContent(null); get("/api/history/item", { path, id: sel }).then((r) => setContent(r.content)).catch(fail); }, [sel]);
  const diff = useMemo(() => (content == null ? [] : foldDiff(lineDiff(content, current))), [content, current]);
  const stats = diff.reduce((a, x) => (x.t === "add" ? { ...a, add: a.add + 1 } : x.t === "del" ? { ...a, del: a.del + 1 } : a), { add: 0, del: 0 });
  const restore = async () => {
    if (!confirm("恢复到这一版？现在的内容会先存一份，恢复错了还能在这里找回来。")) return;
    try { await post("/api/history/restore", { path, id: sel }); toast("恢复好了"); onRestored(); onClose(); } catch (e) { fail(e); }
  };
  const it = items?.find((x) => x.id === sel);
  return (
    <Modal title={`历史版本 · ${fileName(path)}`} wide onClose={onClose} foot={<>
      <span class="muted small grow">你自己的编辑每 5 分钟存一份；Agent 每次改之前、每次提交的版本也都在。只存在这台电脑上。</span>
      <Btn onClick={onClose}>关闭</Btn>
      {writable && <Btn kind="pri" disabled={!sel || content == null || (stats.add === 0 && stats.del === 0)} onClick={restore}>恢复到这一版</Btn>}
    </>}>
      <div class="hist">
        <div class="hist-list">
          {!items ? <p class="muted small">加载…</p> : !items.length ? <p class="muted small">还没有历史版本。改过、Agent 动过或者提交过之后才会有。</p>
            : items.map((x) => <div key={x.id} class={cx("hist-item", sel === x.id && "on")} onClick={() => setSel(x.id)}>
              <div class="small"><b>{fmtDate(x.at)}</b></div>
              <div class={`small hist-kind k-${x.kind}`}>{x.label}</div>
            </div>)}
        </div>
        <div class="hist-view">
          {it && <div class="row gap8" style={{ marginBottom: 8 }}>
            <span class="seg seg-sm"><button class={cx(view === "diff" && "on")} onClick={() => setView("diff")}>和现在对比</button><button class={cx(view === "full" && "on")} onClick={() => setView("full")}>这一版全文</button></span>
            {view === "diff" && content != null && <span class="muted small">恢复后：<span class="d-add-t">+{stats.del}</span> 行回来，<span class="d-del-t">−{stats.add}</span> 行去掉</span>}
          </div>}
          {content == null ? (sel && <p class="muted small">加载…</p>) : view === "full" ? <pre class="hist-full">{content}</pre> : (
            <div class="diff">{stats.add === 0 && stats.del === 0 ? <p class="muted small">和现在一模一样。</p> : diff.map((x, i) => x.t === "fold"
              ? <div key={i} class="d-fold">… {x.n} 行没变 …</div>
              : <div key={i} class={`d-line d-${x.t}`}><i>{x.t === "add" ? "+" : x.t === "del" ? "−" : ""}</i><span>{x.s || " "}</span></div>)}</div>
          )}
          {view === "diff" && content != null && <p class="muted small" style={{ marginTop: 8 }}>绿色是现在才有的，红色是这一版有、现在没有的。</p>}
        </div>
      </div>
    </Modal>
  );
}

// ---------- 字数：公众号口径，点开看构成、和后台对一下 ----------
function WordCountModal({ path, content, html, rule, onClose }) {
  const b = useStore(boot);
  const c = useMemo(() => countDoc(content, { html, rule }), [content, rule]);
  const [n, setN] = useState("");
  const [res, setRes] = useState(null);
  const check = async () => { try { setRes(await post("/api/wordcount/calibrate", { path, content, backend: n })); } catch (e) { fail(e); } };
  const fmt = (x) => Number(x).toLocaleString("en-US");
  const parts = [["汉字", c.cjk], ["英文字母", c.latin], ["数字", c.digit], ["标点符号", c.punct], ["emoji", c.emoji], ["空格", c.space], ["换行", c.newline]].filter(([, v]) => v);
  return (
    <Modal title="字数统计" onClose={onClose}>
      <div class="wc-big"><b>{fmt(c.total)}</b> 字<span class="muted small">　按「{WORD_RULES[c.rule].label}」算 · {c.form}</span></div>
      {!b?.wordRuleSet && <p class="small wc-warn">还没和公众号后台对过。后台的算法没公开，几种算法在技术类文章上能差出一半（英文多的时候「按字符」和「按词」差很多），下面填一次后台的数字就定下来了。</p>}
      <p class="muted small">{html ? "这是排好版的 HTML，粘进公众号后台的就是这些字，和后台最接近。" : "按 Markdown 去掉格式符号、图片和链接地址后算。排完版的 HTML 和后台最接近，出品阶段可以在 HTML 上再对一次。"}</p>
      <div class="wc-parts">{parts.map(([k, v]) => <div key={k}><span class="muted small">{k}</span><b>{fmt(v)}</b></div>)}</div>
      <div class="wc-rules">
        {Object.entries(WORD_RULES).map(([k, r]) => <div key={k} class={cx("wc-rule", k === c.rule && "on")} title={r.desc}><span>{r.label}{k === c.rule ? "（现在用的）" : ""}</span><b>{fmt(c.rules[k])}</b></div>)}
      </div>
      <p class="small">原创声明要求不含标点至少 300 字：现在 <b>{fmt(c.rules.no_punct)}</b>{c.rules.no_punct >= 300 ? "，够了" : "，还不够"}。</p>
      <div class="wc-cal">
        <div class="small"><b>和后台对一下</b>　把这篇粘进公众号后台，编辑器底部会显示字数，填在这里，自动挑出对得上的算法{b?.me?.role === "leader" ? "并存成团队设置" : "（负责人对上才会存成团队设置）"}。</div>
        <div class="row gap8" style={{ marginTop: 6 }}><input class="input input-sm" style={{ width: 140 }} type="number" placeholder="后台显示的字数" value={n} onInput={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === "Enter" && n && check()} /><Btn small kind="pri" disabled={!n} onClick={check}>对一下</Btn></div>
        {res && <p class={cx("small", res.close ? "ok-text" : "err-text")} style={{ marginTop: 6 }}>
          {res.exact ? `对上了：后台用的是「${res.label}」。` : res.close ? `差 ${res.diff} 字，最接近「${res.label}」。` : `对不上：最接近的是「${res.label}」（${fmt(res.value)}），差 ${fmt(res.diff)} 字。可能后台里的内容和这个文件不一样，比如排版时加了图注或删了段落。`}
          {res.saved ? " 已存成团队设置，以后所有字数都按这个算。" : res.close && !res.leader ? " 让负责人在他那边对一次就能存下来。" : ""}
        </p>}
      </div>
    </Modal>
  );
}

// ---------- 阅读模式 ----------
function Reading({ path, doc, onLink }) {
  const [resolved, setResolved] = useState({});
  const names = useMemo(() => linkNames(doc.body), [doc.body]);
  useEffect(() => { if (names.length) post("/api/resolve", { names, from: path }).then((r) => setResolved(r.map)).catch(() => {}); else setResolved({}); }, [path, names.join("|")]);
  const html = useMemo(() => renderProps(doc.data) + renderObsidian(doc.body, { path, resolved }), [doc.body, doc.data, resolved]);
  return <div class="reading md-ob" onClick={(e) => { const a = e.target.closest?.("[data-path]"); if (a) { e.preventDefault(); onLink(a.dataset.path); } }} dangerouslySetInnerHTML={{ __html: html }} />;
}

// props: path, readOnly, onAsk(text, a, b)（交给 Agent，a/b 是行号，阅读模式下为空），onComment(text)（写意见），emptyHint, actions, defaultMode
export function FileEditor({ path, readOnly, onAsk, onComment, emptyHint, actions, defaultMode }) {
  const kind = kindOf(path);
  const host = useRef();
  const mount = useRef();
  const view = useRef();
  const ro = useRef(new Compartment());
  const doc = useRef({ raw: null, body: "", data: null });
  const meta = useRef({ mtime: 0, dirty: false, loading: false });
  const timer = useRef();
  const [, bump] = useState(0);
  const [state, setState] = useState("");
  const [sel, setSel] = useState(null);
  const [exists, setExists] = useState(true);
  const [writable, setWritable] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [focus, setFocus] = useState(false);
  const [hist, setHist] = useState(false);
  const [wcOpen, setWcOpen] = useState(false);
  const [docVer, setDocVer] = useState(0);
  const bt = useStore(boot);
  const [canUndo, setCanUndo] = useState([false, false]);
  const [mode, setModeRaw] = useState(() => defaultMode || (kind === "html" ? "preview" : readOnly ? "read" : savedMode()));
  const ver = useStore(version);
  const locked = readOnly || !writable;
  const setMode = (m) => { flush(); setModeRaw(m); if (kind === "md" && !readOnly) try { localStorage.setItem(MODE_KEY, m); } catch {} };

  const content = () => (kind === "md" ? joinFm(doc.current.raw, doc.current.body) : doc.current.body);
  const setFrom = (text) => { doc.current = kind === "md" ? splitFm(text) : { raw: null, body: text, data: null }; };

  const save = async (force) => {
    if (!meta.current.dirty) return;
    setState("保存中…");
    try {
      const r = await put("/api/file", { path, content: content(), baseMtime: meta.current.mtime, force });
      if (r.conflict) {
        if (confirm("这个文件在别处（可能是 Agent）改过了。\n确定：用你现在的版本覆盖\n取消：放弃你的修改，载入新版本")) return save(true);
        meta.current.dirty = false; setFrom(r.content); meta.current.mtime = r.mtime; pushToView(); setState("已载入新版本");
      } else { meta.current.mtime = r.mtime; meta.current.dirty = false; setState("已保存"); }
    } catch (e) { fail(e); setState("没保存上"); }
  };
  const flush = () => { clearTimeout(timer.current); if (meta.current.dirty) save(); };
  const changed = () => { meta.current.dirty = true; setState("未保存"); clearTimeout(timer.current); timer.current = setTimeout(() => save(), 1200); };

  const pushToView = () => {
    const v = view.current;
    if (v && v.state.doc.toString() !== doc.current.body) { meta.current.loading = true; v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: doc.current.body }, annotations: Transaction.addToHistory.of(false) }); meta.current.loading = false; }
    bump((n) => n + 1);
  };

  const load = async (first) => {
    if (kind === "image") { setLoaded(true); return; }
    try {
      const r = await get("/api/file", { path });
      setExists(r.exists); setWritable(r.writable);
      if (!first && (meta.current.dirty || r.mtime === meta.current.mtime)) return;
      meta.current.mtime = r.mtime;
      setFrom(r.content || "");
      pushToView(); setLoaded(true);
      if (!first) setState("已更新为最新版本");
    } catch (e) { fail(e); }
  };

  useEffect(() => { meta.current = { mtime: 0, dirty: false, loading: false }; doc.current = { raw: null, body: "", data: null }; setLoaded(false); setSel(null); load(true); return () => flush(); }, [path]);
  useEffect(() => { if (loaded) load(false); }, [ver]);
  useEffect(() => {
    const warn = (e) => { if (meta.current.dirty) { flush(); e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [path]);

  // CodeMirror 只在编辑 / 源码模式下挂
  const cmOn = (kind === "md" || kind === "text") ? mode === "edit" : kind === "html" ? mode === "source" : false;
  useEffect(() => {
    if (!cmOn || !mount.current) return;
    const lang = kind === "html" ? [htmlLang(), codeTheme] : kind === "md" ? [markdown({ base: markdownLanguage }), syntaxHighlighting(obsidianStyle), livePreview, imagePreview(path)] : [];
    const v = new EditorView({
      parent: mount.current,
      state: EditorState.create({
        doc: doc.current.body,
        extensions: [basicSetup, ...lang, EditorView.lineWrapping, theme, ro.current.of(EditorState.readOnly.of(locked)),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !meta.current.loading) { doc.current = { ...doc.current, body: u.state.doc.toString() }; changed(); }
            if (u.docChanged) setDocVer((n) => n + 1);
            if (u.docChanged || u.transactions.length) setCanUndo([undoDepth(u.state) > 0, redoDepth(u.state) > 0]);
            if (u.selectionSet || u.docChanged) {
              const r = u.state.selection.main;
              if (r.empty) return setSel(null);
              const text = u.state.sliceDoc(r.from, r.to);
              const off = fmLines(doc.current.raw);
              const a = u.state.doc.lineAt(r.from).number + off, b = u.state.doc.lineAt(r.to).number + off;
              const c = u.view.coordsAtPos(r.to), box = host.current.getBoundingClientRect();
              setSel(text.trim() ? { text, a, b, top: c ? c.bottom - box.top + host.current.scrollTop : 0, left: c ? Math.min(c.left - box.left, box.width - 240) : 0 } : null);
            }
          }),
          EditorView.domEventHandlers({ blur: () => { flush(); }, keydown: (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); flush(); return true; } },
            // md 里直接粘贴 / 拖进图片：存到同目录 assets/，插入 ![](assets/xx.png)
            paste: (e, v) => pasteImages(e, v, [...(e.clipboardData?.files || [])], null),
            drop: (e, v) => pasteImages(e, v, [...(e.dataTransfer?.files || [])], v.posAtCoords({ x: e.clientX, y: e.clientY })) }),
        ],
      }),
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
  }, [cmOn, path, loaded]);
  useEffect(() => { view.current?.dispatch({ effects: ro.current.reconfigure(EditorState.readOnly.of(locked)) }); }, [locked]);

  const lockedRef = useRef(locked); lockedRef.current = locked;
  function pasteImages(e, v, files, at) {
    const imgs = files.filter((f) => /^image\//.test(f.type));
    if (kind !== "md" || !imgs.length) return false;
    e.preventDefault();
    if (lockedRef.current) { toast("这个文件现在只读，不能贴图"); return true; }
    // 先放占位，上传完换成真正的图片链接；上传期间接着打字也不会错位
    const tag = `![上传中…${Date.now().toString(36)}]()`;
    const pos = at ?? v.state.selection.main.from, end = at ?? v.state.selection.main.to;
    const line = v.state.doc.lineAt(pos);
    // 图片单独成段（前后空行），阅读模式和公众号排版才会单独一行显示
    const prevText = line.number > 1 ? v.state.doc.line(line.number - 1).text.trim() : "";
    const pre = pos > line.from ? "\n\n" : prevText ? "\n" : "", post_ = "\n\n";
    v.dispatch({ changes: { from: pos, to: end, insert: pre + tag + post_ }, selection: { anchor: pos + pre.length + tag.length + post_.length } });
    (async () => {
      try {
        const r = await post("/api/paste-image", { path, files: await Promise.all(imgs.map(fileToB64)) });
        const md = r.files.map((f) => `![](${f.replace(/[ ()]/g, encodeURIComponent)})`).join("\n\n");
        const cur = view.current; if (!cur) return;
        const i = cur.state.doc.toString().indexOf(tag);
        if (i >= 0) cur.dispatch({ changes: { from: i, to: i + tag.length, insert: md } });
        toast(`图片已存到 ${r.files.join("、")}`);
      } catch (err) {
        fail(err);
        const cur = view.current; if (!cur) return;
        const i = cur.state.doc.toString().indexOf(tag);
        if (i >= 0) cur.dispatch({ changes: { from: i, to: i + tag.length, insert: "" } });
      }
    })();
    return true;
  }

  // 阅读模式下选中文字
  const onMouseUp = () => {
    if (cmOn) return;
    const s = window.getSelection();
    if (s?.anchorNode && s.anchorNode.parentElement?.closest?.(".sel-pop")) return;
    // 去掉三击时顺带选进来的按钮文字
    const text = (s?.toString() || "").replace(/\s*(引用给 Agent( 改)?|写意见)\s*$/g, "").trim();
    if (!text || !host.current?.contains(s.anchorNode)) return setSel(null);
    // 阅读模式选的是渲染后的字：回到原文里找它在第几行（去掉 Markdown 符号再比）
    const strip = (l) => l.replace(/[*_`#>~=]|\[\[|\]\]|!?\[|\]\([^)]*\)/g, "").replace(/^\s*([-+]|\d+[.)])\s+/, "").trim();
    const lines = String(doc.current.body || "").split("\n");
    const first = strip(text.split("\n").find((l) => l.trim()) || "").slice(0, 16);
    const last = strip(text.split("\n").filter((l) => l.trim()).pop() || "").slice(-16);
    const off = fmLines(doc.current.raw);
    let a = null, b = null;
    if (first.length >= 4) {
      const i = lines.findIndex((l) => strip(l).includes(first));
      if (i >= 0) { a = i + 1 + off; const j = last.length >= 4 ? lines.findIndex((l, k) => k >= i && strip(l).includes(last)) : -1; b = (j >= 0 ? j : i) + 1 + off; }
    }
    const rc = s.getRangeAt(0).getBoundingClientRect(), box = host.current.getBoundingClientRect();
    setSel({ text, a, b, top: rc.bottom - box.top + host.current.scrollTop, left: Math.min(rc.left - box.left, box.width - 240) });
  };

  const setProps = (raw) => {
    const r = raw && raw.trim() ? raw.replace(/\s+$/, "") : null;
    const parsed = r == null ? { raw: null, data: null } : splitFm(joinFm(r, ""));
    doc.current = { raw: r, data: parsed.data, body: doc.current.body };
    changed(); bump((n) => n + 1);
  };

  const wordRule = bt?.wordRule || "wechat";
  const words = useMemo(() => (loaded && (kind === "md" || kind === "html") ? countDoc(content(), { html: kind === "html", rule: wordRule }).total : 0), [docVer, loaded, wordRule, path, doc.current.raw, doc.current.body]);
  // 沉浸式改稿：编辑器铺满整个窗口，Esc 退出（有弹窗时 Esc 先关弹窗）
  useEffect(() => {
    if (!focus) return;
    const k = (e) => { if (e.key === "Escape" && !document.querySelector(".modal-bg, .lightbox")) { e.preventDefault(); setFocus(false); } };
    window.addEventListener("keydown", k);
    document.body.classList.add("no-scroll");
    return () => { window.removeEventListener("keydown", k); document.body.classList.remove("no-scroll"); };
  }, [focus]);
  useEffect(() => { setFocus(false); }, [path]);
  useEffect(() => { view.current?.requestMeasure?.(); }, [focus]);
  const modes = kind === "md" ? [["edit", "编辑"], ["read", "阅读"]] : kind === "html" ? [["preview", "预览"], ["source", "源码"]] : kind === "text" ? [["edit", "编辑"]] : [];
  return (
    <div class={cx("editor", focus && "editor-focus")}>
      <div class="editor-bar">
        {focus ? <b class="focus-title clamp1" title={path}>沉浸式改稿 · {fileName(path)}</b> : <code class="muted small clamp1" title={path}>{path}</code>}
        <span class="grow" />
        {kind !== "image" && (locked ? <span class="tag">只读</span> : <span class="muted small">{state}</span>)}
        {cmOn && !locked && <span class="undo-btns">
          <button class="iconbtn" title="撤销（⌘Z）" disabled={!canUndo[0]} onClick={() => { view.current && undo(view.current); view.current?.focus(); }}>↶</button>
          <button class="iconbtn" title="重做（⇧⌘Z）" disabled={!canUndo[1]} onClick={() => { view.current && redo(view.current); view.current?.focus(); }}>↷</button>
        </span>}
        {(kind === "md" || kind === "html") && loaded && exists && <button class="iconbtn wc-chip" title="字数统计（公众号口径），点开看构成、和后台对一下" onClick={() => setWcOpen(true)}>{sel?.text ? `选中 ${countDoc(sel.text, { rule: wordRule }).total} / ` : ""}{bt?.wordRuleSet ? "" : "≈"}{words.toLocaleString("en-US")} 字{bt?.wordRuleSet ? "" : <span class="wc-unset">未对过后台</span>}</button>}
        {kind !== "image" && exists && <button class="iconbtn" title="看之前的版本，一键恢复" onClick={() => { flush(); setHist(true); }}>历史版本</button>}
        {modes.length > 1 && <span class="seg seg-sm">{modes.map(([k, l]) => <button key={k} class={cx(mode === k && "on")} onClick={() => setMode(k)}>{l}</button>)}</span>}
        {kind === "html" && <a class="small" href={rawUrl(path)} target="_blank" rel="noreferrer">新窗口打开</a>}
        {!focus && actions}
        {kind !== "image" && (focus
          ? <button class="iconbtn focus-exit" title="退出沉浸式改稿（Esc）" onClick={() => setFocus(false)}>退出沉浸 <kbd>Esc</kbd></button>
          : <button class="iconbtn" title="编辑器铺满全屏，专心看稿改稿（Esc 退出）" onClick={() => setFocus(true)}>沉浸式改稿</button>)}
      </div>
      <div class={cx("editor-host", cmOn && kind === "md" && "is-live")} ref={host} onMouseUp={onMouseUp}>
        {kind === "image" ? <div class="img-view"><img src={rawUrl(path)} /></div>
          : kind === "html" && mode === "preview" ? (exists ? <iframe class="html-view" src={`${rawUrl(path)}?v=${meta.current.mtime}`} sandbox="allow-same-origin allow-popups" /> : <div class="editor-empty">还没有这个文件。</div>)
          : <>
            {!exists && <div class="editor-empty">{emptyHint || "还没有这个文件。直接在这里写，或者让右边的 Agent 写。"}</div>}
            {kind === "md" && cmOn && <div class="props-wrap"><Properties raw={doc.current.raw} data={doc.current.data} readOnly={locked} onChange={setProps} compact={focus} words={loaded && exists ? words : null} onWords={() => setWcOpen(true)} /></div>}
            {cmOn ? <div class="cm-mount" ref={mount} /> : loaded && <Reading path={path} doc={doc.current} onLink={(p) => openFile(p)} />}
          </>}
        {wcOpen && <WordCountModal path={path} content={content()} html={kind === "html"} rule={wordRule} onClose={() => setWcOpen(false)} />}
        {hist && <HistoryModal path={path} current={content()} writable={!locked} onClose={() => setHist(false)} onRestored={() => { meta.current.dirty = false; meta.current.mtime = 0; load(false); }} />}
        {sel && (onAsk || onComment) && <div class="sel-pop" style={{ top: sel.top + 6, left: Math.max(8, sel.left) }} onMouseDown={(e) => e.preventDefault()}>
          {onAsk && <Btn small kind={locked ? "" : "pri"} onClick={() => { onAsk(sel.text, sel.a, sel.b); setSel(null); }}>{locked ? "引用给 Agent" : "引用给 Agent 改"}</Btn>}
          {onComment && <Btn small kind="pri" onClick={() => { onComment(sel.text); setSel(null); }}>写意见</Btn>}
        </div>}
      </div>
    </div>
  );
}
