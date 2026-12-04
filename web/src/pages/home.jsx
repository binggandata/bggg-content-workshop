import { useEffect, useState } from "preact/hooks";
import { useData, useStore, openArticle, openFile, pageCtx, dock, post, fail, toast, setDraft, setPastes } from "../api";
import { boot } from "../state";
import { StatusTag, Dots, Btn, Avatar, Empty, shortDate, Modal, Field, fileName } from "../ui";
import { Composer, useChat, PasteCard } from "../chat";
import { QUICK } from "../quick";

export function ArticleRow({ a, showWriter }) {
  const btn = a.next.action || "打开";
  return (
    <div class="row-card" onClick={() => openArticle(a.dir)}>
      <StatusTag s={a.status} />
      <div class="grow">
        <div class="row-title">{a.title}</div>
        <div class="row-meta">
          <span>{a.accountName}</span>
          {showWriter && a.writer && <span class="who-sm"><Avatar m={a.writer} size={16} />{a.writer.name}</span>}
          {a.length && <span>{a.length}</span>}
          {a.due && <span>{shortDate(a.due)} 交</span>}
          {a.publish_at && <span>排 {shortDate(a.publish_at)}</span>}
          <span class="muted">{a.next.text}</span>
        </div>
      </div>
      <Dots stages={a.stages} />
      <Btn kind={a.next.action ? "pri" : ""} small onClick={(e) => { e.stopPropagation(); openArticle(a.dir); }}>{btn}</Btn>
    </div>
  );
}

// 判断哪类事、起标题时，粘贴的文字也算作者说的话
const withPastes = (msg) => [msg.raw, ...(msg.pastes || []).map((x) => x.text)].join("\n\n");

const PAGE = { schedule: ["稿件日历", "#/articles?view=cal"], topics: ["选题", "#/topics"], library: ["资料", "#/library"], team: ["团队", "#/team"] };

// 首页的一句话先判断是哪类事，再在左边引导：新稿件建项目并打开，旧稿件跳过去，排期 / 选题 / 资料去对应页面
function RouteCard({ r, msg, onClose }) {
  const b = useStore(boot);
  const [title, setTitle] = useState(r.title || "");
  const [account, setAccount] = useState(r.account || "");
  const [length, setLength] = useState(r.length || "长文");
  const [research, setResearch] = useState(r.research || []);
  const [busy, setBusy] = useState(false);
  // 话里没明说标题：请模型读懂这段话起一个；看不出写什么就用暂定标题，Agent 读完资料再改
  const [naming, setNaming] = useState(!!r.titlePending);
  const [titleWhy, setTitleWhy] = useState("");
  useEffect(() => {
    if (!r.titlePending) return;
    let live = true;
    post("/api/route/title", { text: withPastes(msg).slice(0, 6000), attach: msg.attach || [] })
      .then((x) => { if (!live) return; setTitle((cur) => cur.trim() ? cur : (x.title || (r.mode === "rewrite" ? "待定标题（读完原稿再定）" : "待定标题（读完资料再定）"))); setTitleWhy(x.title ? x.reason : x.ok ? "话里看不出要写什么，先用暂定标题" : "模型没回上来，先用暂定标题"); })
      .catch(() => live && setTitle((cur) => cur.trim() ? cur : "待定标题（读完资料再定）"))
      .finally(() => live && setNaming(false));
    return () => { live = false; };
  }, []);
  const pasted = msg.pastes || [];
  // 输入框上挂的文件（上传的 md / txt / 图片）：弹窗里列出来，可以去掉，建稿后一起交给这篇的 Agent
  const [att, setAtt] = useState(msg.attach || []);
  const [viewP, setViewP] = useState(null);
  const toGlobal = () => post("/api/chat/send", { key: "@global", text: msg.text, display: msg.display, attach: att, pastes: pasted, context: msg.context, fresh: true }).then(() => dock.set({ open: true })).catch(fail);
  const stay = () => { onClose(); toGlobal(); };
  const cancel = () => { onClose(); setDraft("@global", msg.raw); setPastes("@global", pasted); };
  const toArticle = async (dir, stage) => {
    openArticle(dir, stage);
    dock.set({ open: false });
    await post("/api/chat/send", { key: dir, text: msg.text, display: msg.display, attach: att, pastes: pasted, inherit: "@global" }).catch(fail);
  };
  const create = async () => {
    if (!account) return toast("先选发哪个号", "err");
    setBusy(true);
    try {
      const x = await post("/api/article/create", { title, account, length, research, task: [msg.raw, ...pasted.map((x) => x.text)].join("\n\n").slice(0, 2000) });
      onClose();
      toast("建好了，Agent 开始干活");
      await toArticle(x.dir, "draft");
    } catch (e) { fail(e); setBusy(false); }
  };
  if (r.kind === "new") return (
    <Modal title={r.mode === "rewrite" ? "这是一篇要改写的稿件" : "这是一篇新稿件"} onClose={cancel} foot={<><Btn onClick={stay}>只在右边聊聊</Btn><span class="grow" /><Btn kind="pri" disabled={busy || !title.trim()} onClick={create}>{busy ? "正在建…" : naming && !title.trim() ? "在想标题…" : "进入新项目，让 Agent 开始"}</Btn></>}>
      {r.reason && <p class="small route-why">判断依据：{r.reason}{r.via === "model" ? "（拿不准，请模型判断的）" : ""}</p>}
      <p class="muted small">{r.mode === "rewrite" ? "建好后左边打开这篇稿件，Agent 先把原稿取下来存进这篇，再按这个号的风格改写，改写的过程在左边一行行出来。" : "建好后左边打开这篇稿件，你这段话交给这篇的 Agent：它先说打算怎么写，动笔后初稿在左边一行行写出来。"}</p>
      <Field label="标题" hint={naming ? "模型在读你这段话起标题，也可以直接自己填" : /^待定标题/.test(title) ? `${titleWhy ? titleWhy + "，" : ""}Agent 读完资料会改成正式的` : titleWhy ? `模型起的：${titleWhy}` : ""}><input class="input" value={title} placeholder={naming ? "在想标题…" : ""} onInput={(e) => setTitle(e.target.value)} /></Field>
      {r.sources?.length > 0 && <Field label={r.mode === "rewrite" ? "原稿" : "来源链接"}><div class="chips">{r.sources.map((u) => <a key={u} class="chip" href={u} target="_blank" rel="noreferrer" title={u}>{u.replace(/^https?:\/\//, "").slice(0, 40)}</a>)}</div></Field>}
      <div class="row gap12">
        <Field label="发哪个号"><select class="input" value={account} onChange={(e) => setAccount(e.target.value)}><option value="">选一个</option>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="篇幅"><select class="input" value={length} onChange={(e) => setLength(e.target.value)}><option>短文</option><option>长文</option></select></Field>
      </div>
      {research.length > 0 && <Field label="挂上这些资料"><div class="chips">{research.map((x) => <span key={x} class="chip">{x.split("/").pop()}<i onClick={() => setResearch(research.filter((y) => y !== x))}>×</i></span>)}</div></Field>}
      <Field label="任务单（你刚才说的）"><div class="routemsg">{msg.raw}</div>{pasted.length > 0 && <div class="paste-cards in-msg">{pasted.map((x, k) => <PasteCard key={k} text={x.text} onOpen={() => setViewP(x.text)} />)}</div>}</Field>
      {att.length > 0 && <Field label="附件"><div class="chips">{att.map((f) => <span key={f} class="chip link" title={f} onClick={(e) => e.target.tagName !== "I" && openFile(f)}>{fileName(f)}<i title="不带这个文件" onClick={() => setAtt(att.filter((x) => x !== f))}>×</i></span>)}</div></Field>}
      {viewP && <Modal title="粘贴的文字" wide onClose={() => setViewP(null)}><div class="paste-view">{viewP}</div></Modal>}
    </Modal>
  );
  if (r.kind === "existing") return (
    <Modal title="这件事和一篇已有的稿件有关" onClose={cancel} foot={<><Btn onClick={stay}>留在首页聊</Btn><span class="grow" /><Btn kind="pri" onClick={() => { onClose(); toArticle(r.project.dir); }}>去这篇稿件，在那里做</Btn></>}>
      <div class="row-card" style={{ cursor: "default" }}>
        <StatusTag s={r.project.status} />
        <div class="grow"><div class="row-title">{r.project.title}</div><div class="row-meta"><span>{r.project.accountName}</span>{r.project.writer && <span>{r.project.writer.name}</span>}<span class="muted">{r.project.next?.text}</span></div></div>
        <Dots stages={r.project.stages} />
      </div>
      <p class="muted small">在稿件里做，Agent 能看到这篇的任务单、当前阶段和审稿意见，改动也直接落在左边的稿子上。</p>
    </Modal>
  );
  const [label, href] = PAGE[r.kind] || ["", ""];
  return (
    <Modal title={`这件事和「${label}」有关`} onClose={cancel} foot={<><Btn onClick={stay}>留在首页</Btn><span class="grow" /><Btn kind="pri" onClick={() => { onClose(); location.hash = href; toGlobal(); }}>去{label}，对话在右边继续</Btn></>}>
      {r.reason && <p class="small route-why">判断依据：{r.reason}{r.via === "model" ? "（拿不准，请模型判断的）" : ""}</p>}
      <p class="muted small">左边打开{label}，你这段话照样交给右边的 Agent。它做完的结果（新的选题卡、排好的日期、入库的资料）会直接出现在左边。</p>
      <div class="routemsg">{msg.raw}</div>
    </Modal>
  );
}

export function Home() {
  const b = useStore(boot);
  const [d] = useData("/api/home");
  const [view] = useChat("@global");
  useEffect(() => { pageCtx.set({ page: "工作台", text: "当前页：工作台首页" }); }, []);
  const me = b.me;
  const ds = useStore(dock);
  // 对话已经在右边进行：首页不再放第二个输入框，收成一行，避免两个地方都能打字
  const talking = ds.open && (view?.messages?.length || 0) > 0;
  const [routed, setRouted] = useState(null);
  const intercept = async (msg) => {
    const slow = setTimeout(() => toast("在判断这是哪类事…"), 700);
    const r = await post("/api/route", { text: withPastes(msg).slice(0, 6000), context: msg.context }).finally(() => clearTimeout(slow));
    if (r.kind === "chat") return false;
    setRouted({ r, msg });
    return true;
  };
  const n = d ? d.todo.length + d.review.length : 0;
  const w = d?.week;
  return (
    <div class="page home">
      <div class="home-hero">
        <h1>{me.name}，{d ? (n ? `有 ${n} 件事等你` : "今天没有等你处理的事") : "…"}</h1>
        {talking ? (
          <div class="talking">
            <span class={view.running ? "pulse" : "dot-idle"} />
            <span class="grow clamp1">{view.writing ? `Agent 正在写《${view.writing.title}》` : `${view.running ? "Agent 正在右边干活" : "对话在右边继续"}：${view.title || "新对话"}`}</span>
            {view.writing && <Btn small kind="pri" onClick={() => openArticle(view.writing.dir)}>打开稿件</Btn>}
            <Btn small onClick={() => post("/api/chat/new", { key: "@global" }).then(() => dock.set({ open: false })).catch(fail)}>开个新话题</Btn>
          </div>
        ) : (
          <Composer chatKey="@global" view={view} big quick={QUICK.home} opts={{ account: true, library: true, length: true }}
            placeholder="和写作 Agent 说你想做什么，比如「写一篇 XX 工具的上手教程，发到 YY 号」" onSent={() => dock.set({ open: true })} intercept={intercept} fresh />
        )}
        {routed && <RouteCard r={routed.r} msg={routed.msg} onClose={() => setRouted(null)} />}
      </div>
      {me.role === "leader" && (b.accounts || []).some((a) => !a.styleReady) && <div class="card small" style={{ maxWidth: 760, margin: "0 auto 16px" }}>
        <b>{b.accounts.filter((a) => !a.styleReady).map((a) => a.name).join("、")}</b> 还没有风格指南。把你之前写过的一批文章，或者喜欢的作者的文章扔进来，蒸馏成人设和风格，写出来会更像你。 <a href="#/settings" onClick={() => setTimeout(() => [...document.querySelectorAll("button")].find((x) => x.textContent === "账号")?.click(), 300)}>去放文章 →</a>
      </div>}
      {d && <div class="home-lists">
        {d.review.length > 0 && <section><h3>等我审 <span class="muted">{d.review.length}</span></h3>{d.review.map((a) => <ArticleRow key={a.dir} a={a} showWriter />)}</section>}
        <section><h3>等我处理 <span class="muted">{d.todo.length}</span></h3>{d.todo.length ? d.todo.map((a) => <ArticleRow key={a.dir} a={a} />) : <Empty>没有待开始或要改的稿件</Empty>}</section>
        <section><h3>我在写的 <span class="muted">{d.writing.length}</span></h3>{d.writing.length ? d.writing.slice(0, 10).map((a) => <ArticleRow key={a.dir} a={a} />) : <Empty>没有在写的稿件</Empty>}
          {d.writing.length > 10 && <a class="more" href="#/articles">全部 {d.writing.length} 篇 →</a>}</section>
        {d.ship.length > 0 && <section><h3>待发 <span class="muted">{d.ship.length}</span></h3>{d.ship.slice(0, 8).map((a) => <ArticleRow key={a.dir} a={a} showWriter />)}</section>}
        {w && me.role === "leader" && <p class="muted small">本周（{shortDate(w.from)} 到 {shortDate(w.to)}）排了短文 {w.short} / {w.target.short}，长文 {w.long} / {w.target.long}。</p>}
      </div>}
    </div>
  );
}
