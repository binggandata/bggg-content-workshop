// 资料：三个号共用的调研库。点开看内容，贴链接或拖文件就是加内容。
import { useEffect, useMemo, useState } from "preact/hooks";
import { useData, post, fail, toast, pageCtx, openArticle, fileToB64, setDraft, dock, openFile } from "../api";
import { Btn, Tag, Modal, Field, Empty, Md, cx, fmtDate, fileName } from "../ui";
import { FileEditor } from "../editor";

function NewLibrary({ onClose }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const go = async () => { try { const r = await post("/api/library/create", { name, text }); toast(`建好了${r.links ? `，认出 ${r.links} 条链接` : ""}`); onClose(r.dir); } catch (e) { fail(e); } };
  return (
    <Modal title="新建资料库" onClose={() => onClose()} foot={<><Btn onClick={() => onClose()}>取消</Btn><Btn kind="pri" disabled={!name.trim()} onClick={go}>建</Btn></>}>
      <Field label="名字" hint="一个主题一个库，三个号共用"><input class="input" value={name} onInput={(e) => setName(e.target.value)} autoFocus /></Field>
      <Field label="链接或说明" hint="一行一个链接，链接上一行的文字当标题；不带 https:// 也认"><textarea class="input" rows={6} value={text} onInput={(e) => setText(e.target.value)} /></Field>
    </Modal>
  );
}

function Detail({ dir, onClose }) {
  const [d, reload] = useData("/api/library/item", { dir });
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [open, setOpen] = useState(null);
  const [drag, setDrag] = useState(false);
  useEffect(() => { pageCtx.set({ page: "资料", text: `当前页：资料；打开了资料库「${d?.name || dir.split("/").pop()}」（${dir}）` }); }, [d?.name]);
  const add = async () => {
    try {
      const payload = await Promise.all(files.map(fileToB64));
      const r = await post("/api/library/add", { dir, text, files: payload });
      toast([r.added && `加了 ${r.added} 条链接`, r.note && "存成了一篇笔记", r.files.length && `传了 ${r.files.length} 个文件`].filter(Boolean).join("，") || "没有新内容（链接可能已经在了）");
      setText(""); setFiles([]); reload();
    } catch (e) { fail(e); }
  };
  const ingest = () => post("/api/library/ingest", { dir }).then(() => toast("开始在后台整理入库，完成后这里会更新")).catch(fail);
  return (
    <aside class="drawer">
      <div class="drawer-head"><b>{d?.name || "…"}</b>{d && <Tag tone={d.status === "可用" ? "sage" : "gold"}>{d.status}</Tag>}<span class="grow" /><button class="iconbtn" onClick={onClose}>关闭</button></div>
      {!d ? <p class="muted">加载…</p> : <div class="drawer-body">
        <p class="muted small">{d.files} 个文件 · {d.images} 张图 · 更新于 {fmtDate(d.latest)}{d.usedBy.length ? ` · 被 ${d.usedBy.length} 篇稿件用了` : ""}</p>
        {d.usedBy.length > 0 && <div class="chips">{d.usedBy.map((u) => <span key={u.dir} class="chip" onClick={() => openArticle(u.dir)}>{u.title}</span>)}</div>}
        <div class={cx("addbox", drag && "is-drag")} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); setFiles([...files, ...e.dataTransfer.files]); }}>
          <textarea class="input" rows={3} placeholder="贴链接（一行一个），或者写一段笔记；文件直接拖进来" value={text} onInput={(e) => setText(e.target.value)} />
          {files.length > 0 && <div class="chips">{files.map((f, i) => <span key={i} class="chip">{f.name}<i onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</i></span>)}</div>}
          <div class="row gap8"><label class="btn btn-sm">选文件<input type="file" multiple hidden onChange={(e) => setFiles([...files, ...e.target.files])} /></label><span class="grow" /><Btn small kind="pri" disabled={!text.trim() && !files.length} onClick={add}>加进去</Btn></div>
        </div>
        {d.pendingLinks.length > 0 && <div class="pending">
          <div class="row"><b>{d.pendingLinks.length} 条新资料没整理</b><span class="grow" /><Btn small kind="pri" onClick={ingest}>整理入库</Btn></div>
          {d.pendingLinks.slice(0, 20).map((l, i) => <div key={i} class="small clamp1"><a href={l.url} target="_blank" rel="noreferrer">{l.title || l.url}</a></div>)}
        </div>}
        <div class="row gap8"><Btn small onClick={() => { setDraft("@global", `看看资料库「${d.name}」（${d.dir}），能写哪几个选题？每个给一句角度`); dock.set({ open: true }); }}>这个库能写什么</Btn></div>
        {d.intro && <details class="intro" open><summary>{fileName(d.intro.path)} <a class="small" onClick={(e) => { e.preventDefault(); openFile(d.intro.path); }}>打开</a></summary><Md text={d.intro.content.replace(/^---\n[\s\S]*?\n---\n?/, "")} /></details>}
        <h4>文件</h4>
        <div class="list">{d.mdFiles.map((f) => <div key={f.path} class="list-row" onClick={() => openFile(f.path)}><span class="grow clamp1">{f.path.replace(dir + "/", "")}</span><span class="muted small">{fmtDate(f.t)}</span></div>)}</div>
      </div>}
      {open && <Modal title={fileName(open)} wide onClose={() => setOpen(null)}><div style={{ height: "65vh" }}><FileEditor path={open} /></div></Modal>}
    </aside>
  );
}

export function Library() {
  const [d, reload] = useData("/api/library");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("latest");
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => { if (!open) pageCtx.set({ page: "资料", text: "当前页：资料库列表" }); }, [open]);
  const items = useMemo(() => (d?.items || []).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => sort === "latest" ? b.latest - a.latest : b.created - a.created), [d, q, sort]);
  return (
    <div class="page">
      <div class="page-head"><h2>资料</h2><span class="muted small">每个资料库是一个主题的知识库，三个号共用</span><span class="grow" /><Btn kind="pri" onClick={() => setCreating(true)}>+ 新建资料库</Btn></div>
      <div class="toolbar">
        <input class="input input-sm grow" placeholder="搜资料库" value={q} onInput={(e) => setQ(e.target.value)} />
        <select class="input input-sm" value={sort} onChange={(e) => setSort(e.target.value)}><option value="latest">最近更新</option><option value="created">建立时间</option></select>
      </div>
      {!d ? <p class="muted">加载…</p> : !items.length ? <Empty>没有资料库</Empty> :
        <div class="cards">{items.map((x) => (
          <div key={x.dir} class={cx("lcard", open === x.dir && "on")} onClick={() => setOpen(x.dir)}>
            <div class="row"><b class="grow clamp1">{x.name}</b><Tag tone={x.status === "可用" ? "sage" : "gold"}>{x.status}</Tag></div>
            <div class="muted small">{x.files} 个文件 · {fmtDate(x.latest)}</div>
            {x.pending > 0 && <div class="small" style={{ color: "var(--gold)" }}>{x.pending} 条新资料没整理</div>}
            <div class="muted small">{x.usedBy.length ? `${x.usedBy.length} 篇稿件在用` : "还没有稿件用"}</div>
          </div>))}</div>}
      {open && <Detail dir={open} onClose={() => setOpen(null)} />}
      {creating && <NewLibrary onClose={(dir) => { setCreating(false); if (dir) { reload(); setOpen(dir); } }} />}
    </div>
  );
}
