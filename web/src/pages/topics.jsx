// 选题：卡片按系列成簇，多选后派活、自己写、放进系列。原来的画布和系列页收在这里。
import { useEffect, useMemo, useState } from "preact/hooks";
import { useData, useStore, post, fail, toast, pageCtx, openArticle, setDraft, dock, get } from "../api";
import { boot } from "../state";
import { Btn, Tag, Modal, Field, Seg, Empty, Md, Menu, cx, shortDate } from "../ui";

const KIND = { idea: ["我的想法", "clay"], hot: ["热点", "rose"], suggestion: ["skill 建议", "sky"] };

export function AssignModal({ paths, onClose, title = "派活" }) {
  const b = useStore(boot);
  const [f, setF] = useState({ assignee: b.me.role === "leader" ? "" : b.me.id, due: "", length: "短文", account: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const leader = b.me.role === "leader";
  const go = async () => {
    try {
      const r = await post("/api/topics/assign", { paths, ...f, assignee: f.assignee || b.me.id });
      toast(`建了 ${r.dirs.length} 篇稿件`);
      onClose(true);
      if (r.dirs.length === 1 && (f.assignee || b.me.id) === b.me.id) openArticle(r.dirs[0]);
    } catch (e) { fail(e); }
  };
  return (
    <Modal title={`${title}：${paths.length} 张选题卡`} onClose={() => onClose()} foot={<><Btn onClick={() => onClose()}>取消</Btn><Btn kind="pri" onClick={go}>确认</Btn></>}>
      <Field label="谁来写">
        <select class="input" value={f.assignee} onChange={set("assignee")} disabled={!leader}>
          {leader && <option value="">我自己</option>}
          {b.team.filter((m) => leader || m.id === b.me.id).map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === b.me.id ? "（我）" : ""}</option>)}
        </select>
      </Field>
      <Field label="账号" hint="不选就用选题卡上建议的号">
        <select class="input" value={f.account} onChange={set("account")}><option value="">按选题卡</option>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      </Field>
      <div class="row gap12">
        <Field label="篇幅"><select class="input" value={f.length} onChange={set("length")}><option>短文</option><option>长文</option></select></Field>
        <Field label="截稿日"><input class="input" type="date" value={f.due} onInput={set("due")} /></Field>
      </div>
    </Modal>
  );
}

function TopicModal({ t, onClose, series }) {
  const b = useStore(boot);
  const [title, setTitle] = useState(t?.title || "");
  const [body, setBody] = useState(t?.body || "");
  const [account, setAccount] = useState(t?.account || "");
  const save = async () => {
    try {
      if (t) await post("/api/topic/update", { path: t.path, title, body, account });
      else await post("/api/topic/create", { title, body, account, kind: "idea" });
      toast(t ? "改好了" : "记下了"); onClose(true);
    } catch (e) { fail(e); }
  };
  return (
    <Modal title={t ? "选题卡" : "记一个想法"} onClose={() => onClose()} foot={<>
      {t && <Btn kind="danger" onClick={() => confirm("删掉这张选题卡？（进回收站）") && post("/api/topic/delete", { paths: [t.path] }).then(() => onClose(true)).catch(fail)}>删除</Btn>}
      <span class="grow" /><Btn onClick={() => onClose()}>取消</Btn><Btn kind="pri" disabled={!title.trim()} onClick={save}>保存</Btn></>}>
      <Field label="标题"><input class="input" value={title} onInput={(e) => setTitle(e.target.value)} autoFocus /></Field>
      <Field label="想法"><textarea class="input" rows={6} value={body} onInput={(e) => setBody(e.target.value)} placeholder="100 字左右：写什么、给谁看、为什么现在写" /></Field>
      <Field label="建议账号"><select class="input" value={account} onChange={(e) => setAccount(e.target.value)}><option value="">不指定</option>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      {t?.projects?.length > 0 && <p class="small">已立项：{t.projects.map((d) => <a key={d} onClick={() => { onClose(); openArticle(d); }}>{d.split("/").pop()} </a>)}</p>}
    </Modal>
  );
}

function SeriesModal({ dir, onClose }) {
  const [d] = useData("/api/series/item", { dir });
  return (
    <Modal title={d ? `系列 · ${d.name}` : "系列"} onClose={onClose} wide>
      {!d ? <p class="muted">加载…</p> : <>
        <p class="muted small">{d.accountName} · 共 {d.progress.total} 篇，已发 {d.progress.done}，在写 {d.progress.writing}</p>
        {d.desc && <p>{d.desc}</p>}
        <div class="list">{d.members.map((m, i) => <div key={i} class="list-row">
          <span class="muted small" style={{ width: 28 }}>{m.no}</span><span class="grow">{m.title}</span><Tag>{m.status || m.kind}</Tag>
          {m.project && <a onClick={() => { onClose(); openArticle(m.project); }}>打开</a>}
        </div>)}</div>
      </>}
    </Modal>
  );
}

export function Topics() {
  const b = useStore(boot);
  const [d, reload] = useData("/api/topics");
  const [kind, setKind] = useState("all");
  const [account, setAccount] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState([]);
  const [modal, setModal] = useState(null);

  const topics = useMemo(() => (d?.topics || []).filter((t) => (kind === "all" || t.kind === kind) && (!account || t.account === account) && (showDone || t.status !== "adopted") && (!q || (t.title + t.body).toLowerCase().includes(q.toLowerCase()))), [d, kind, account, showDone, q]);
  const selTopics = (d?.topics || []).filter((t) => sel.includes(t.path));
  useEffect(() => {
    pageCtx.set({ page: "选题", text: `当前页：选题${selTopics.length ? `；选中了 ${selTopics.length} 张选题卡：${selTopics.map((t) => `「${t.title}」（${t.path}）`).join("、")}` : ""}` });
  }, [sel.join("|"), d]);

  const groups = useMemo(() => {
    const m = new Map();
    // 系列一直显示（选题卡都立项了也留着这一组，只是换成进度），没进系列的选题单独一组放最后
    const all = !q && (kind === "all" || kind === "idea");
    if (all) for (const s of d?.series || []) if (!account || s.account === account) m.set(s.dir, []);
    for (const t of topics) { const k = t.series || ""; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    if (all && !m.has("")) m.set("", []);
    return [...m.entries()].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length);
  }, [topics, d, account, kind, q]);
  const seriesInfo = (dir) => d?.series.find((s) => s.dir === dir);
  const seriesName = (dir) => d?.series.find((s) => s.dir === dir)?.name || dir.split("/").pop();
  const toggle = (p) => setSel(sel.includes(p) ? sel.filter((x) => x !== p) : [...sel, p]);
  const close = (changed) => { setModal(null); if (changed) { setSel([]); reload(); } };

  return (
    <div class="page">
      <div class="page-head">
        <h2>选题</h2>
        <span class="muted small">{d ? `${d.topics.filter((t) => t.status !== "adopted").length} 张没立项` : ""}</span>
        <span class="grow" />
        <Btn kind="pri" onClick={() => setModal({ kind: "new" })}>+ 记想法</Btn>
      </div>
      <div class="toolbar">
        <Seg value={kind} onChange={setKind} options={[["all", "全部"], ["idea", "我的想法"], ["hot", "热点"], ["suggestion", "skill 建议"], ["history", "历史爆款"]]} />
        <select class="input input-sm" value={account} onChange={(e) => setAccount(e.target.value)}><option value="">全部账号</option>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <label class="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> 显示已立项</label>
        <input class="input input-sm grow" placeholder="搜选题" value={q} onInput={(e) => setQ(e.target.value)} />
      </div>
      {!d ? <p class="muted">加载…</p> : kind === "history" ? (
        <div class="cards">{d.history.filter((h) => !account || h.account === account).map((h, i) => (
          <div key={i} class="tcard tcard-history">
            <div class="tcard-top"><Tag tone="sage">历史发布</Tag><span class="muted small">{h.accountName}</span></div>
            <div class="tcard-title">{h.title}</div>
            <div class="muted small">阅读 {Number(h.reads).toLocaleString()} · {String(h.time).slice(0, 10)}</div>
            <a class="small" onClick={() => { setDraft("@global", `参考这篇历史爆款「${h.title}」（${h.accountName}，阅读 ${h.reads}），换当下最火的工具或角度，出 3 个新选题`); dock.set({ open: true }); }}>基于它出新选题</a>
          </div>))}</div>
      ) : !groups.length ? <Empty>没有符合条件的选题卡。点「+ 记想法」，或者让右边的 Agent 出一批。</Empty> : groups.map(([s, list]) => (
        <section key={s || "_"} class={cx("tgroup", s && "tgroup-series")}>
          {s ? <div class="tgroup-head"><Tag tone="plum">系列</Tag><b>{seriesName(s)}</b><span class="muted small">{seriesInfo(s)?.accountName ? `${seriesInfo(s).accountName} · ` : ""}{list.length} 张{seriesInfo(s)?.progress ? ` · 共 ${seriesInfo(s).progress.total} 篇，在写 ${seriesInfo(s).progress.writing}，已发 ${seriesInfo(s).progress.done}` : ""}</span><a class="small" onClick={() => setModal({ kind: "series", dir: s })}>看系列</a></div>
            : <div class="tgroup-head"><b>没进系列的选题</b><span class="muted small">{list.length} 张</span></div>}
          {!list.length && <div class="muted small tgroup-empty">{s ? (showDone ? "这个系列还没有选题卡，篇目在「看系列」里。" : "这个系列的选题都立项了，篇目和进度在「看系列」里；勾「显示已立项」能看到立项过的卡。") : "现在没有单独的选题卡。点「+ 记想法」记一张，或者让右边的 Agent 出一批。"}</div>}
          <div class="cards">{list.map((t) => (
            <div key={t.path} class={cx("tcard", sel.includes(t.path) && "on", t.status === "adopted" && "adopted")} onClick={() => toggle(t.path)}>
              <div class="tcard-top">
                <span class="chk">{sel.includes(t.path) ? "✓" : ""}</span>
                <Tag tone={KIND[t.kind]?.[1]}>{KIND[t.kind]?.[0] || t.kind}</Tag>
                {t.account && <span class="muted small">{b.accounts.find((a) => a.id === t.account)?.name || t.account}</span>}
                {t.status === "adopted" && <Tag>已立项</Tag>}
                <span class="grow" />
                <button class="iconbtn" onClick={(e) => { e.stopPropagation(); setModal({ kind: "edit", t }); }}>…</button>
              </div>
              <div class="tcard-title">{t.title}</div>
              {t.body && <div class="tcard-body">{t.body}</div>}
              {t.scores && <div class="muted small">评分 {typeof t.scores === "object" ? Object.values(t.scores).join(" / ") : t.scores}</div>}
            </div>))}</div>
        </section>
      ))}
      {sel.length > 0 && <div class="selbar">
        <b>选了 {sel.length} 张</b>
        {b.me.role === "leader" && <Btn kind="pri" onClick={() => setModal({ kind: "assign" })}>派活…</Btn>}
        <Btn onClick={() => setModal({ kind: "self" })}>我来写</Btn>
        <Menu button={<Btn>放进系列</Btn>} items={[{ label: "移出系列", onClick: () => post("/api/topics/series", { paths: sel, series: "" }).then(() => close(true)).catch(fail) }, "-", ...(d?.series || []).map((s) => ({ label: `${s.name}（${s.accountName}）`, onClick: () => post("/api/topics/series", { paths: sel, series: s.dir }).then(() => { toast("放好了"); close(true); }).catch(fail) }))]} />
        <Btn onClick={() => { setDraft("@global", `给这 ${sel.length} 张选题卡打分（好玩、有流量、能落地），排个顺序`); dock.set({ open: true }); }}>让 Agent 打分</Btn>
        <Btn kind="danger" onClick={() => confirm(`删掉这 ${sel.length} 张？（进回收站）`) && post("/api/topic/delete", { paths: sel }).then(() => close(true)).catch(fail)}>删除</Btn>
        <span class="grow" /><a onClick={() => setSel([])}>取消选择</a>
      </div>}
      {modal?.kind === "new" && <TopicModal onClose={close} />}
      {modal?.kind === "edit" && <TopicModal t={modal.t} onClose={close} />}
      {modal?.kind === "series" && <SeriesModal dir={modal.dir} onClose={() => setModal(null)} />}
      {modal?.kind === "assign" && <AssignModal paths={sel} onClose={close} />}
      {modal?.kind === "self" && <AssignModal paths={sel} onClose={close} title="我来写" />}
    </div>
  );
}
