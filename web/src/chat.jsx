// 写作 Agent：对话面板 + 输入框。每一页都用同一套。
import { useEffect, useRef, useState, useMemo } from "preact/hooks";
import { get, post, fail, toast, useStore, version, onChatEvent, drafts, setDraft, pageCtx, fileToB64, rawUrl, useData, dock, modelsVer, openFile, quotes, removeQuote, clearQuotes, openArticle, pastes, setPastes, isLongPaste, pasteSize } from "./api";
import { Btn, Md, Menu, Modal, cx, fileName, Tag, useWidth, Resizer } from "./ui";
import { boot } from "./state";
import { dollarToken, rankCaps } from "../../server/core/caps.js";

// ---------- 数据 ----------
export function useChat(key, file) {
  const [view, setView] = useState(null);
  const ver = useStore(version);
  const cur = useRef(null);
  const load = () => { if (!key) return; get("/api/chat", { key, file }).then((v) => { cur.current = v; setView(v); }).catch(fail); };
  useEffect(() => { setView(null); cur.current = null; load(); }, [key, file]);
  useEffect(() => { if (cur.current && !cur.current.running) load(); }, [ver]);
  useEffect(() => onChatEvent((d) => {
    const v = cur.current;
    if (!v || d.key !== v.key) return;
    if (d.n === v.messages.length && d.last) {
      const messages = [...v.messages]; messages[messages.length - 1] = d.last;
      const next = { ...v, messages, running: d.running, queued: d.queued, pending: d.pending, usage: d.usage };
      cur.current = next; setView(next);
      if (v.running && !d.running) setTimeout(load, 200);
    } else load();
  }), [key]);
  return [view, load, setView];
}

let modelsCache = null, modelsAt = -1;
function useModels() {
  const mv = useStore(modelsVer);
  const [m, setM] = useState(modelsCache);
  useEffect(() => { if (modelsAt !== mv) { modelsAt = mv; get("/api/models").then((d) => { modelsCache = d; setM(d); }).catch(() => {}); } else if (modelsCache) setM(modelsCache); }, [mv]);
  return m;
}
const hhmm = (t) => { if (!t) return ""; const d = new Date(t); return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// ---------- 选项块 ----------
export function splitOptions(text) {
  const t = String(text || "");
  const m = t.match(/```options[^\n]*\n([\s\S]*?)```/);
  if (!m) { const i = t.indexOf("```options"); return { body: i >= 0 ? t.slice(0, i).trim() : t, opt: null }; }
  const lines = m[1].split("\n").map((l) => l.trim()).filter(Boolean);
  const isOpt = (l) => /^([-*•]|\d+[.)、])\s+/.test(l);
  const options = lines.filter(isOpt).map((l) => l.replace(/^([-*•]|\d+[.)、])\s+/, ""));
  return { body: t.replace(m[0], "").trim(), opt: options.length ? { q: lines.find((l) => !isOpt(l)) || "选一个", options } : null };
}

function OptionCard({ opt, onPick, disabled }) {
  const [sel, setSel] = useState(null);
  const [extra, setExtra] = useState("");
  const pick = (o) => { if (disabled) return; setSel(o); onPick(extra.trim() ? `${o}\n补充：${extra.trim()}` : o); };
  return (
    <div class={cx("optcard", disabled && "is-done")}>
      <div class="optcard-q">{opt.q}</div>
      {opt.options.map((o, i) => <button key={i} class={cx("opt", sel === o && "sel")} onClick={() => pick(o)} disabled={disabled}>{o}</button>)}
      {!disabled && <input class="opt-extra" placeholder="补充说明…（选的时候一起带上）" value={extra} onInput={(e) => setExtra(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && extra.trim()) { setSel("补充"); onPick(extra.trim()); } }} />}
    </div>
  );
}

// ---------- 对话面板 ----------
const fmtDur = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
function Elapsed({ from }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <span>{fmtDur(Math.max(0, Math.round((Date.now() - from) / 1000)))}</span>;
}

function Tools({ m, running }) {
  const [open, setOpen] = useState(false);
  if (!m.tools?.length && !running) return null;
  const dur = m.dur != null ? fmtDur(m.dur) : null;
  return (
    <div class="tools">
      <button class="tools-head" onClick={() => setOpen(!open)}>{running ? <>工作中 <Elapsed from={m.startedAt || Date.now()} /></> : <>工作了 {dur || "--:--"}</>}{m.tools?.length ? ` · ${m.tools.length} 步` : ""} {open ? "▾" : "▸"}</button>
      {open && <div class="tools-list">{m.tools.map((t, i) => <div key={i} class={`tool tool-${t.kind}`}>{t.text}</div>)}</div>}
    </div>
  );
}

// 粘贴的文字：一张小卡片，露出开头几行，点开看全文 / 改
export function PasteCard({ text, onOpen, onRemove }) {
  return (
    <div class="paste-card" title="点开看全文" onClick={onOpen}>
      <div class="paste-text">{text.trim().slice(0, 300)}</div>
      <div class="paste-foot"><span class="paste-tag">粘贴 · {pasteSize(text)}</span>{onRemove && <i title="不要这段" onClick={(e) => { e.stopPropagation(); onRemove(); }}>×</i>}</div>
    </div>
  );
}

function Message({ m, i, last, running, chatKey, onPick, onUndo, readOnly }) {
  const [viewP, setViewP] = useState(null);
  if (m.role === "user") {
    return (
      <div class="msg msg-me">
        {m.quotes?.length > 0 && <div class="msg-quotes">{m.quotes.map((q, k) => <div key={k} class="msg-quote" title="打开原文件" onClick={() => openFile(q.path)}>
          <div class="small"><span class="quote-mark">❝</span><b>{fileName(q.path)}</b>{q.a ? ` · 第 ${q.a}${q.b && q.b !== q.a ? `–${q.b}` : ""} 行` : ""}</div>
          <div class="msg-quote-text">{q.text}</div>
        </div>)}</div>}
        {m.pastes?.length > 0 && <div class="paste-cards in-msg">{m.pastes.map((x, k) => <PasteCard key={k} text={x.text} onOpen={() => setViewP(x.text)} />)}</div>}
        {viewP && <Modal title={`粘贴的文字 · ${pasteSize(viewP)}`} wide onClose={() => setViewP(null)}><div class="paste-view">{viewP}</div></Modal>}
        <Md text={m.text} />
        {m.attach?.length > 0 && <div class="msg-attach">{m.attach.map((f) => /\.(png|jpe?g|gif|webp)$/i.test(f) ? <img key={f} src={rawUrl(f)} title={f} onClick={() => openFile(f)} /> : <span key={f} class="chip link" onClick={() => openFile(f)}>{fileName(f)}</span>)}</div>}
        <div class="msg-foot"><span>{m.at}</span><a onClick={() => { setDraft(chatKey, m.text); if (m.pastes?.length) setPastes(chatKey, m.pastes); }}>放回输入框</a></div>
      </div>
    );
  }
  const live = last && running;
  const { body, opt } = splitOptions(m.text);
  return (
    <div class="msg msg-ai">
      {m.model && <div class="msg-model">{m.model}</div>}
      <Tools m={m} running={live} />
      {body ? <Md text={body} /> : live && !m.live ? <div class="muted small">思考中…</div> : null}
      {live && m.live?.path && <div class="livecard" onClick={() => openFile(m.live.path)}><span class="pulse" />{m.live.tool === "Edit" ? "正在改" : "正在写"} <code>{fileName(m.live.path)}</code><span class="muted small"> · {m.live.text.length} 字 · 内容在左边实时显示</span></div>}
      {opt && <OptionCard opt={opt} disabled={!last || running || readOnly} onPick={onPick} />}
      {m.changes?.length > 0 && <div class="changes">
        <div class="changes-head">改了 {m.changes.length} 个文件{m.undone ? "（已撤销）" : ""}</div>
        {m.changes.map((c) => <div key={c.rel} class="change"><code class="pathlink" title={`打开 ${c.rel}`} onClick={() => openFile(c.rel)}>{c.rel.split("/").slice(-2).join("/")}</code><span class="muted small">{c.created ? "新建" : `+${c.added} −${c.removed}`}</span></div>)}
        {m.undo && !m.undone && !running && <Btn small onClick={() => onUndo(i)}>撤销这一步</Btn>}
      </div>}
      {!live && <div class="msg-foot"><span>{m.at}</span><a onClick={() => navigator.clipboard.writeText(m.text).then(() => toast("复制了"))}>复制</a></div>}
    </div>
  );
}

export function ChatPanel({ chatKey, view, reload, empty }) {
  const box = useRef();
  const stick = useRef(true);
  const msgs = view?.messages || [];
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs.length, msgs[msgs.length - 1]?.text, view?.pending]);
  const onScroll = () => { const b = box.current; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60; };
  const send = (text) => post("/api/chat/send", { key: chatKey, text, context: pageCtx.get().text }).catch(fail);
  const undo = async (index, force) => {
    try {
      const r = await post("/api/chat/undo", { key: chatKey, index, force });
      if (!r.ok && r.conflicts) { if (confirm(`这些文件之后又改过：\n${r.conflicts.join("\n")}\n\n还是要撤销吗？`)) return undo(index, true); return; }
      toast("撤销了"); reload();
    } catch (e) { fail(e); }
  };
  if (!view) return <div class="chat-msgs muted small" style={{ padding: 16 }}>加载对话…</div>;
  return (
    <div class="chat-msgs" ref={box} onScroll={onScroll}>
      {!msgs.length && (empty || <div class="chat-empty">和写作 Agent 说你想做什么。它会先给方案，你拍板。</div>)}
      {msgs.map((m, i) => <Message key={i} m={m} i={i} last={i === msgs.length - 1} running={view.running} chatKey={chatKey} onPick={send} onUndo={undo} readOnly={view.readOnly} />)}
      {view.pending && <div class="approve">
        <div><b>Agent 想要：</b>{view.pending.tool}</div>
        <code class="small">{view.pending.input}</code>
        <div class="row gap8" style={{ marginTop: 8 }}>
          <Btn kind="pri" small onClick={() => post("/api/chat/answer", { key: chatKey, how: "allow" })}>允许</Btn>
          <Btn small onClick={() => post("/api/chat/answer", { key: chatKey, how: "all" })}>这一轮都允许</Btn>
          <Btn small onClick={() => post("/api/chat/answer", { key: chatKey, how: "deny" })}>拒绝</Btn>
        </div>
      </div>}
    </div>
  );
}

// ---------- 选择器 ----------
function Picker({ title, items, multi, value = [], onDone, onClose, render }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(value);
  const list = items.filter((x) => !q || (x.label + " " + (x.desc || "")).toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  const toggle = (id) => { if (!multi) { onDone([id]); onClose(); return; } setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]); };
  return (
    <Modal title={title} onClose={onClose} foot={multi && <><span class="muted small grow">选了 {sel.length} 个</span><Btn onClick={onClose}>取消</Btn><Btn kind="pri" onClick={() => { onDone(sel); onClose(); }}>好</Btn></>}>
      <input class="input" placeholder="搜…" value={q} onInput={(e) => setQ(e.target.value)} autoFocus />
      <div class="picker-list">
        {list.map((x) => x.group ? <div key={"g" + x.group} class="picker-group">{x.group}</div> :
          <div key={x.id} class={cx("picker-item", sel.includes(x.id) && "on")} onClick={() => toggle(x.id)}>
            {multi && <span class="chk">{sel.includes(x.id) ? "✓" : ""}</span>}
            <div class="grow"><div>{x.label}</div>{x.desc && <div class="muted small clamp1">{x.desc}</div>}</div>
          </div>)}
        {!list.length && <div class="muted small" style={{ padding: 12 }}>没有找到</div>}
      </div>
    </Modal>
  );
}

// ---------- 输入框 ----------
// opts: { account, library, length } 打开哪些工具条标签；quick: 快捷指令（点了只往输入框里放字）
export function Composer({ chatKey, view, big, quick = [], placeholder, opts = {}, extraContext = "", onSent, readOnlyText, intercept, fresh }) {
  const b = useStore(boot);
  const d = useStore(drafts);
  const text = d[chatKey] || "";
  const allQ = useStore(quotes);
  const qs = allQ[chatKey] || [];
  const [openQ, setOpenQ] = useState(-1);
  const allP = useStore(pastes);
  const ps = allP[chatKey] || [];
  const [editP, setEditP] = useState(null); // { i, text }
  const setText = (t) => drafts.set((x) => ({ ...x, [chatKey]: t }));
  const [attach, setAttach] = useState([]);
  const [skipDefault, setSkipDefault] = useState([]);
  const [skill, setSkill] = useState(null);
  const [account, setAccount] = useState("");
  const [libs, setLibs] = useState([]);
  const [length, setLength] = useState("");
  const [refs, setRefs] = useState([]);
  const [picker, setPicker] = useState(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef();
  const taRef = useRef();
  const models = useModels();
  const running = view?.running;
  // 输入 $（中文输入法下是 ¥ ￥）弹出这家模型能用的 skill / 子 agent / MCP
  const capsRef = useRef({});
  const [pop, setPop] = useState(null);
  const provider = view?.model?.provider || "claude";
  const capItems = async (prov) => {
    const c = capsRef.current[prov];
    if (c && Date.now() - c.at < 60000) return c.items;
    const r = await get("/api/chat/caps", { provider: prov });
    capsRef.current[prov] = { items: r.items || [], at: Date.now() };
    return r.items || [];
  };
  const checkPop = async (el) => {
    const tok = el && el.selectionStart === el.selectionEnd ? dollarToken(el.value, el.selectionStart) : null;
    if (!tok) return setPop(null);
    try {
      const items = rankCaps(await capItems(provider), tok.query, 40);
      if (taRef.current !== el || dollarToken(el.value, el.selectionStart)?.start !== tok.start) return;
      setPop(items.length ? { ...tok, items, sel: 0, down: el.getBoundingClientRect().top < 340 } : null);
    } catch { setPop(null); }
  };
  const pickCap = (it) => {
    const el = taRef.current;
    if (!el || !pop) return;
    const end = el.selectionStart;
    const v = text.slice(0, pop.start) + "$" + it.name + " " + text.slice(end);
    const caret = pop.start + it.name.length + 2;
    setText(v); setPop(null);
    setTimeout(() => { el.focus(); el.setSelectionRange(caret, caret); }, 0);
  };
  const popKey = (e) => {
    if (!pop || e.isComposing || e.keyCode === 229) return false;
    const n = pop.items.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setPop({ ...pop, sel: (pop.sel + (e.key === "ArrowDown" ? 1 : n - 1)) % n }); return true; }
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); pickCap(pop.items[pop.sel]); return true; }
    if (e.key === "Escape") { e.preventDefault(); setPop(null); return true; }
    return false;
  };
  useEffect(() => { if (!pop) return; document.querySelector(`[data-composer="${chatKey}"] .cap-item.on`)?.scrollIntoView({ block: "nearest" }); }, [pop?.sel]);

  useEffect(() => { const ta = taRef.current; if (!ta) return; ta.style.height = "auto"; ta.style.height = Math.min(big ? 260 : 200, ta.scrollHeight) + "px"; }, [text]);

  const upload = async (files) => {
    if (!files?.length) return;
    try {
      const payload = await Promise.all([...files].map(fileToB64));
      const r = await post("/api/chat/upload", { key: chatKey, files: payload });
      setAttach((a) => [...new Set([...a, ...r.files])]);
    } catch (e) { fail(e); }
  };

  const defaults = (view?.defaultAttach || []).filter((f) => !skipDefault.includes(f));
  const send = async () => {
    const t = text.trim() || (qs.length ? "看看引用的这几段，怎么改更好" : ps.length ? "看看我粘贴的这段文字" : "");
    if (!t || busy) return;
    const ctx = [pageCtx.get().text, extraContext,
      account && `账号：${b?.accounts.find((a) => a.id === account)?.name || account}（${account}）`,
      libs.length && `挂这些资料库：${libs.join("、")}`, length && `篇幅：${length}`, refs.length && `引用：${refs.join("、")}`].filter(Boolean).join("\n");
    const full = skill ? `$${skill.name} ${t}` : t;
    setBusy(true);
    if (intercept) {
      try {
        const handled = await intercept({ text: full, display: skill ? `【${skill.label}】${t}` : t, attach: [...defaults, ...attach], context: ctx, raw: t, pastes: ps });
        if (handled) { setText(""); setAttach([]); setSkill(null); setRefs([]); setSkipDefault([]); setPastes(chatKey, []); setBusy(false); return; }
      } catch (e) { fail(e); }
    }
    try {
      await post("/api/chat/send", { key: chatKey, text: full, display: skill ? `【${skill.label}】${t}` : undefined, attach: [...defaults, ...attach], context: ctx, quotes: qs, pastes: ps, fresh: !!fresh });
      clearQuotes(chatKey); setOpenQ(-1); setPastes(chatKey, []);
      setText(""); setAttach([]); setSkill(null); setRefs([]); setSkipDefault([]);
      onSent?.();
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const openSkills = async () => {
    try {
      const s = await get("/api/settings").catch(() => null);
      const shelf = (s?.modules || []).filter((m) => m.skill && !m.skill.startsWith("@")).map((m) => ({ id: m.skill, label: m.name, desc: `${m.stage} · ${m.skill}` }));
      const caps = await get("/api/chat/caps", { provider: view?.model?.provider || "claude" });
      const seen = new Set(shelf.map((x) => x.id));
      const rest = caps.items.filter((x) => !seen.has(x.name)).map((x) => ({ id: x.name, label: x.name, desc: x.desc }));
      setPicker({ kind: "skill", title: "选一个技能", items: [{ group: "团队技能" }, ...shelf, { group: "全部" }, ...rest] });
    } catch (e) { fail(e); }
  };
  const openLibs = async () => { try { const r = await get("/api/library"); setPicker({ kind: "lib", title: "挂哪些资料库", multi: true, items: r.items.map((x) => ({ id: x.dir, label: x.name, desc: `${x.files} 个文件 · ${x.status}` })) }); } catch (e) { fail(e); } };
  const openRefs = async () => {
    try {
      const [a, t, l] = await Promise.all([get("/api/articles", { scope: "all" }), get("/api/topics"), get("/api/library")]);
      setPicker({ kind: "ref", title: "引用", multi: true, items: [{ group: "稿件" }, ...a.items.map((x) => ({ id: x.dir, label: x.title, desc: `${x.accountName} · ${x.status}` })), { group: "选题卡" }, ...t.topics.map((x) => ({ id: x.path, label: x.title, desc: x.body })), { group: "资料库" }, ...l.items.map((x) => ({ id: x.dir, label: x.name, desc: x.status }))] });
    } catch (e) { fail(e); }
  };

  const m = view?.model;
  const setOver = (patch) => post("/api/chat/over", { key: chatKey, ...patch }).then(() => version.set((n) => n + 1)).catch(fail);
  const custom = m?.from === "本次";
  // 模型：按厂商分组，最上面是「跟随默认」（团队或这篇稿件配的）
  // 模型清单是命令行实时报的（agy models、codex app-server），Claude 用别名，永远是最新版
  const st = models?.status || {};
  const modelItems = models ? [
    { label: `跟随默认（${m?.defaultLabel || "团队配置"}）`, hint: m?.defaultFrom === "项目" ? "这篇的设置" : "团队设置", checked: !custom, onClick: () => setOver({ model: "" }) },
    ...Object.values(models.models.reduce((acc, x) => { (acc[x.provider] = acc[x.provider] || []).push(x); return acc; }, {})).flatMap((list) => {
      const s = st[list[0].provider];
      const note = list[0].provider === "claude" ? "别名，自动跟最新" : s?.loading ? "正在更新…" : s?.at ? `${s.error ? "上次" : ""}更新于 ${hhmm(s.at)}` : s?.error ? "没拿到实时清单" : "";
      return ["-", { head: `${list[0].providerLabel}${note ? ` · ${note}` : ""}` },
        ...list.filter((x) => !x.legacy || (custom && m.key === x.key)).map((x) => ({ label: x.name, hint: x.isDefault ? "默认" : x.desc ? (x.desc.length > 12 ? x.desc.slice(0, 12) + "…" : x.desc) : "", checked: custom && m.key === x.key, onClick: () => setOver({ model: x.key }) }))];
    }),
    "-", { label: "刷新模型清单", hint: "问一遍本机命令行", onClick: () => { toast("正在问命令行要最新模型…"); post("/api/models/refresh").then(() => { modelsVer.set((n) => n + 1); toast("模型清单更新了"); }).catch(fail); } },
  ] : [];
  const effortItems = models && m ? [{ head: "推理强度：越高越慢，想得越深" }, ...(m.efforts || []).map((e) => ({ label: models.efforts[e] || e, checked: m.effort === e, onClick: () => setOver({ effort: e }) }))] : [];
  const permItems = models ? [{ head: "Agent 能做什么" }, ...Object.entries(models.permissions).map(([k, v]) => ({ label: v.label, hint: v.desc.length > 14 ? v.desc.slice(0, 14) + "…" : v.desc, checked: m?.permission === k, onClick: () => setOver({ permission: k }) }))] : [];
  const PERM_SHORT = { yolo: "完全访问", ask: "逐步确认", plan: "只读规划" };

  return (
    <div class={cx("composer", big && "composer-big", drag && "is-drag")} data-composer={chatKey}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
      {view?.queued && <div class="queued"><span class="grow clamp1">排队中：{view.queued.text}</span><a onClick={() => post("/api/chat/queue", { key: chatKey, action: "now" })}>现在发</a><a onClick={() => { setText(view.queued.text); post("/api/chat/queue", { key: chatKey, action: "drop" }); }}>放回输入框</a><a onClick={() => post("/api/chat/queue", { key: chatKey, action: "drop" })}>删掉</a></div>}
      {ps.length > 0 && <div class="paste-cards">
        {ps.map((x, i) => <PasteCard key={i} text={x.text} onOpen={() => setEditP({ i, text: x.text })} onRemove={() => setPastes(chatKey, ps.filter((_, j) => j !== i))} />)}
      </div>}
      {editP && <Modal title={`粘贴的文字 · ${pasteSize(editP.text)}`} wide onClose={() => setEditP(null)} foot={<>
        <Btn onClick={() => { setPastes(chatKey, ps.filter((_, j) => j !== editP.i)); setEditP(null); }}>删掉</Btn>
        <Btn onClick={() => { setPastes(chatKey, ps.filter((_, j) => j !== editP.i)); setText(text ? `${text}\n${editP.text}` : editP.text); setEditP(null); }}>放回输入框</Btn>
        <span class="grow" />
        <Btn kind="pri" onClick={() => { setPastes(chatKey, editP.text.trim() ? ps.map((x, j) => j === editP.i ? { text: editP.text } : x) : ps.filter((_, j) => j !== editP.i)); setEditP(null); }}>保存</Btn></>}>
        <textarea class="input paste-edit" value={editP.text} onInput={(e) => setEditP({ ...editP, text: e.target.value })} />
      </Modal>}
      {(defaults.length > 0 || attach.length > 0 || skill || refs.length > 0 || (view?.defaultAttach || []).length > defaults.length) && <div class="chips">
        {skill && <span class="chip set">技能：{skill.label}<i onClick={() => setSkill(null)}>×</i></span>}
        {defaults.map((f) => <span key={f} class="chip link" title={f} onClick={(e) => e.target.tagName !== "I" && openFile(f)}>带上 {fileName(f)}<i onClick={() => setSkipDefault([...skipDefault, f])}>×</i></span>)}
        {attach.map((f) => <span key={f} class="chip" title={f}>{/\.(png|jpe?g|gif|webp)$/i.test(f) ? <img src={rawUrl(f)} /> : null}{fileName(f)}<i onClick={() => setAttach(attach.filter((x) => x !== f))}>×</i></span>)}
        {refs.map((f) => <span key={f} class="chip">@{fileName(f)}<i onClick={() => setRefs(refs.filter((x) => x !== f))}>×</i></span>)}
      </div>}
      {qs.length > 0 && <div class="quotes">
        {qs.map((q, i) => <div key={i} class={cx("quote-chip", openQ === i && "open")}>
          <div class="quote-head" onClick={() => setOpenQ(openQ === i ? -1 : i)}>
            <span class="quote-mark">❝</span>
            <b class="small">{fileName(q.path)}{q.a ? ` · 第 ${q.a}${q.b && q.b !== q.a ? `–${q.b}` : ""} 行` : ""}</b>
            <span class="grow clamp1 small muted">{q.text.replace(/\s+/g, " ").slice(0, 60)}</span>
            <i class="quote-x" title="不引用这段" onClick={(e) => { e.stopPropagation(); removeQuote(chatKey, i); if (openQ === i) setOpenQ(-1); }}>×</i>
          </div>
          {openQ === i && <div class="quote-body">{q.text}</div>}
        </div>)}
        {qs.length > 1 && <a class="small muted" onClick={() => { clearQuotes(chatKey); setOpenQ(-1); }}>全部清掉</a>}
      </div>}
      {readOnlyText && <div class="readonly-note">{readOnlyText}</div>}
      {pop && <div class={cx("cap-pop", pop.down && "down")} onMouseDown={(e) => e.preventDefault()}>
        <div class="cap-head">{models?.models?.find((x) => x.provider === provider)?.providerLabel || provider} 能用的技能 · ↑↓ 选，回车或 Tab 插入，Esc 关</div>
        {pop.items.map((it, i) => <div key={it.name} class={cx("cap-item", i === pop.sel && "on")} onMouseEnter={() => setPop({ ...pop, sel: i })} onClick={() => pickCap(it)}>
          <div class="cap-line"><b>${it.name}</b><span class="cap-group">{it.group}</span></div>
          {it.desc && <div class="cap-desc clamp1">{it.desc}</div>}
        </div>)}
      </div>}
      <textarea ref={taRef} rows={big ? 3 : 2} placeholder={qs.length ? `说说这 ${qs.length} 段要怎么改（不写就让 Agent 先给建议）` : placeholder || "说你想做什么…"} value={text}
        onInput={(e) => { setText(e.target.value); checkPop(e.target); }}
        onClick={(e) => checkPop(e.target)} onBlur={() => setTimeout(() => setPop(null), 150)}
        onPaste={(e) => {
          const fs = [...(e.clipboardData?.files || [])];
          if (fs.length) { e.preventDefault(); upload(fs); return; }
          // 一大段文字：做成卡片挂在附件的位置，不塞满输入框
          const pt = e.clipboardData?.getData("text/plain") || "";
          if (isLongPaste(pt)) { e.preventDefault(); setPastes(chatKey, [...ps, { text: pt }]); }
        }}
        onKeyDown={(e) => { if (popKey(e)) return; if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } if (e.key === "Escape" && running) { post("/api/chat/stop", { key: chatKey }); toast("已停止（按了 Esc）"); } }} />
      <div class="composer-bar">
        <button class="chipbtn" title="上传文件" onClick={() => fileRef.current.click()}>＋ 文件</button>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        <button class="chipbtn" onClick={openRefs}>@ 引用</button>
        <button class={cx("chipbtn", skill && "set")} onClick={openSkills}>技能</button>
        {opts.account && <Menu button={<button class={cx("chipbtn", account && "set")}>{account ? b?.accounts.find((a) => a.id === account)?.name : "账号"}</button>} items={[{ label: "不指定", checked: !account, onClick: () => setAccount("") }, ...(b?.accounts || []).map((a) => ({ label: a.name, checked: account === a.id, onClick: () => setAccount(a.id) }))]} />}
        {opts.library && <button class={cx("chipbtn", libs.length && "set")} onClick={openLibs}>{libs.length ? `资料 × ${libs.length}` : "资料"}</button>}
        {opts.length && <Menu button={<button class={cx("chipbtn", length && "set")}>{length || "篇幅"}</button>} items={[{ label: "不指定", checked: !length, onClick: () => setLength("") }, { label: "短文（2500 字以内）", checked: length === "短文", onClick: () => setLength("短文") }, { label: "长文", checked: length === "长文", onClick: () => setLength("长文") }]} />}
        <span class="grow" />
        {m && <span class="modelbar">
          <Menu align="right" button={<button class={cx("pick", custom && "set")} title={custom ? "这次对话自己选的模型" : `跟随默认：${m.defaultLabel}`}>{m.label}<i>▾</i></button>} items={modelItems} />
          <Menu align="right" button={<button class="pick" title="推理强度">{models?.efforts?.[m.effort] || m.effort}<i>▾</i></button>} items={effortItems} />
          {view?.readOnly ? <span class="pick ro" title="这篇现在你只读，Agent 只能读和给意见">只读</span>
            : <Menu align="right" button={<button class={cx("pick", m.permission === "plan" && "set")} title="Agent 能做什么">{PERM_SHORT[m.permission] || m.permission}<i>▾</i></button>} items={permItems} />}
        </span>}
        {running ? <button class="send stop" title="停止（Esc）" onClick={() => post("/api/chat/stop", { key: chatKey })}>■</button>
          : <button class="send" disabled={(!text.trim() && !qs.length) || busy} onClick={send}>↑</button>}
      </div>
      {quick.length > 0 && <div class="quick">{quick.map((q) => <button key={q.label} onClick={() => { setText(q.text); setTimeout(() => taRef.current?.focus(), 0); if (q.skill) setSkill(q.skill); }}>/ {q.label}</button>)}</div>}
      {picker && <Picker {...picker} value={picker.kind === "lib" ? libs : picker.kind === "ref" ? refs : []} onClose={() => setPicker(null)}
        onDone={(ids) => { if (picker.kind === "skill") { const it = picker.items.find((x) => x.id === ids[0]); setSkill({ name: ids[0], label: it?.label || ids[0] }); } else if (picker.kind === "lib") setLibs(ids); else setRefs(ids); }} />}
    </div>
  );
}

// ---------- 全局 Agent（不在稿件里时，右侧抽屉） ----------
// 对话框头部：标题、新对话、历史（按标题列）、收起
export function ChatHead({ chatKey, view, reload, onClose, label = "写作 Agent" }) {
  const fresh = () => { if (view?.running) return toast("这一轮还在跑，停下来再开新对话"); post("/api/chat/new", { key: chatKey }).then(() => { reload(); setTimeout(() => document.querySelector(`[data-composer="${chatKey}"] textarea`)?.focus(), 50); }).catch(fail); };
  const hist = view?.history || [];
  return (
    <div class="dock-head">
      <b class="clamp1" title={view?.title || ""}>{view?.messages?.length ? view.title || label : label}</b>
      <span class="grow" />
      <button class="iconbtn strong" onClick={fresh} title="开一个新对话，之前的留在历史里">+ 新对话</button>
      <Menu align="right" button={<button class="iconbtn" title="之前的对话">历史{hist.length ? ` ${hist.length}` : ""}</button>} items={hist.length ? hist.map((h) => ({ label: h.title.length > 26 ? h.title.slice(0, 26) + "…" : h.title, hint: h.updated ? h.updated.slice(5, 16) : "", checked: view?.file?.endsWith("/" + h.name), onClick: () => post("/api/chat/open", { key: chatKey, name: h.name }).then(reload).catch(fail) })) : [{ label: "还没有历史对话", disabled: true }]} />
      {onClose && <button class="iconbtn" onClick={onClose} title="收起">收起</button>}
    </div>
  );
}

export function AgentDock({ quick }) {
  const st = useStore(dock);
  const [view, reload] = useChat("@global");
  const [w, startDrag, resetW] = useWidth("cw-chat-w", 420);
  const close = () => dock.set({ open: false });
  if (!st.open) return <button class="dock-fab" onClick={() => dock.set({ open: true })}>写作 Agent{view?.running ? " · 在干活" : ""}</button>;
  return (
    <aside class="dock" style={{ width: w }}>
      <Resizer onStart={startDrag} onReset={resetW} />
      <ChatHead chatKey="@global" view={view} reload={reload} onClose={close} />
      {view?.writing && <div class="writing-bar" onClick={() => openArticle(view.writing.dir)}><span class={view.running ? "pulse" : "dot-idle"} />正在写《{view.writing.title}》<span class="grow" /><b>打开稿件 →</b></div>}
      <ChatPanel chatKey="@global" view={view} reload={reload} />
      <Composer chatKey="@global" view={view} quick={quick} opts={{ account: true, library: true, length: true }} />
    </aside>
  );
}
