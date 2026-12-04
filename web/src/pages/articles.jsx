// 稿件：看板（6 个状态）和日历（排期）两种看法。原来的项目看板和排期页收在这里。
import { useEffect, useMemo, useState } from "preact/hooks";
import { useData, useStore, post, fail, toast, pageCtx, openArticle, route } from "../api";
import { boot } from "../state";
import { Btn, StatusTag, Dots, Avatar, Seg, Empty, cx, shortDate, Modal, Field, STATUS_TONE } from "../ui";

export function NewArticleModal({ onClose, preset = {} }) {
  const b = useStore(boot);
  const leader = b.me.role === "leader";
  const [f, setF] = useState({ title: "", account: b.accounts[0]?.id || "", length: "短文", assignee: b.me.id, due: "", task: "", ...preset });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = async () => { try { const r = await post("/api/article/create", f); toast("立项了"); onClose(); openArticle(r.dir); } catch (e) { fail(e); } };
  return (
    <Modal title="立项" onClose={onClose} foot={<><Btn onClick={onClose}>取消</Btn><Btn kind="pri" disabled={!f.title.trim()} onClick={go}>立项</Btn></>}>
      <p class="muted small">也可以直接在输入框里跟 Agent 说一句「写一篇 XX，发到 YY 号」。</p>
      <Field label="标题"><input class="input" value={f.title} onInput={set("title")} autoFocus /></Field>
      <div class="row gap12">
        <Field label="账号"><select class="input" value={f.account} onChange={set("account")}>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="篇幅"><select class="input" value={f.length} onChange={set("length")}><option>短文</option><option>长文</option></select></Field>
      </div>
      {leader && <div class="row gap12">
        <Field label="谁来写"><select class="input" value={f.assignee} onChange={set("assignee")}>{b.team.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === b.me.id ? "（我）" : ""}</option>)}</select></Field>
        <Field label="截稿日"><input class="input" type="date" value={f.due} onInput={set("due")} /></Field>
      </div>}
      {leader && <Field label="任务单" hint="一段话写清楚要求，作者和他的 Agent 都会看到"><textarea class="input" rows={3} value={f.task} onInput={set("task")} /></Field>}
    </Modal>
  );
}

function Card({ a, draggable }) {
  return (
    <div class="kcard" onClick={() => openArticle(a.dir)} draggable={draggable} onDragStart={(e) => e.dataTransfer.setData("text/cw-article", a.dir)}>
      <div class="kcard-title">{a.title}</div>
      <div class="row-meta">
        <span>{a.accountName}</span>
        {a.writer && <span class="who-sm"><Avatar m={a.writer} size={16} />{a.writer.name}</span>}
        {a.due && <span>{shortDate(a.due)} 交</span>}
        {a.publish_at && <span>排 {shortDate(a.publish_at)}</span>}
        {a.seriesName && <span class="tag tag-plum">{a.seriesName}</span>}
      </div>
      <div class="kcard-foot"><Dots stages={a.stages} /><span class="muted small clamp1">{a.next.text}</span></div>
    </div>
  );
}

function Board({ items, statuses }) {
  return (
    <div class="board">{statuses.map((s) => {
      const list = items.filter((a) => a.status === s);
      return (
        <div key={s} class="col">
          <div class="col-head"><span class={`dot-${STATUS_TONE[s] || "none"}`} />{s}<span class="muted">{list.length}</span></div>
          {list.slice(0, s === "已发" ? 15 : 200).map((a) => <Card key={a.dir} a={a} />)}
        </div>
      );
    })}</div>
  );
}

const WEEK = ["一", "二", "三", "四", "五", "六", "日"];
const pad = (n) => String(n).padStart(2, "0");
function Calendar({ leader }) {
  const now = new Date();
  const [ym, setYm] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`);
  const [d, reload] = useData("/api/schedule", { month: ym });
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(y, m - 1, 1 - ((first.getDay() + 6) % 7));
  const weeks = [];
  for (let w = 0; w < 6; w++) { const row = []; for (let i = 0; i < 7; i++) { const x = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i); row.push(x); } if (w < 5 || row.some((x) => x.getMonth() === m - 1)) weeks.push(row); }
  const key = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  const today = key(now);
  const shift = (n) => { const x = new Date(y, m - 1 + n, 1); setYm(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`); };
  const drop = async (e, date) => {
    e.preventDefault(); e.currentTarget.classList.remove("over");
    const dir = e.dataTransfer.getData("text/cw-article"); if (!dir) return;
    try { await post("/api/article/update", { dir, patch: { publish_at: date || "" } }); toast(date ? `排到 ${date.slice(5)}` : "取消排期"); reload(); } catch (err) { fail(err); }
  };
  const over = (e) => { if (!leader) return; e.preventDefault(); e.currentTarget.classList.add("over"); };
  return (
    <div class="cal-wrap">
      <div class="cal">
        <div class="cal-head"><Btn small onClick={() => shift(-1)}>‹</Btn><b>{y} 年 {m} 月</b><Btn small onClick={() => shift(1)}>›</Btn><Btn small onClick={() => setYm(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`)}>今天</Btn>
          <span class="grow" /><span class="muted small">{leader ? "把右边的稿件拖到某一天就排上了" : "排期由负责人安排"}</span></div>
        <div class="cal-grid">
          {[...WEEK.map((w) => `周${w}`), "本周"].map((w) => <div key={w} class="cal-wd">{w}</div>)}
          {weeks.map((row, wi) => {
            const items = row.flatMap((x) => (d?.days[key(x)] || []).filter((i) => i.kind === "article"));
            const short = items.filter((i) => i.form !== "长文").length, long = items.filter((i) => i.form === "长文").length;
            return [...row.map((x) => {
              const list = d?.days[key(x)] || [];
              return (
                <div key={key(x)} class={cx("cal-day", x.getMonth() !== m - 1 && "out", key(x) === today && "today")} onDragOver={over} onDragLeave={(e) => e.currentTarget.classList.remove("over")} onDrop={(e) => leader && drop(e, key(x))}>
                  <div class="cal-num">{x.getDate()}</div>
                  {list.filter((i) => i.kind === "article").map((i) => <div key={i.dir} class={`cal-item tone-${STATUS_TONE[i.status] || "none"}`} draggable={leader} onDragStart={(e) => e.dataTransfer.setData("text/cw-article", i.dir)} onClick={() => openArticle(i.dir)} title={`${i.title} · ${i.status}`}>{i.title}</div>)}
                  {list.filter((i) => i.kind === "history").map((i, k) => <div key={"h" + k} class="cal-hist" title={`${i.accountName}：${i.title}，阅读 ${i.reads}`}>● {i.title}</div>)}
                </div>
              );
            }), <div key={"w" + wi} class={cx("cal-week", short >= 3 && long >= 2 && "ok")}>短 {short}/3<br />长 {long}/2</div>];
          })}
        </div>
      </div>
      <aside class="cal-side" onDragOver={over} onDragLeave={(e) => e.currentTarget.classList.remove("over")} onDrop={(e) => leader && drop(e, "")}>
        <b>待排期</b>
        <p class="muted small">待发的排在最前面。拖回这里就是取消排期。</p>
        {(d?.unscheduled || []).map((i) => <div key={i.dir} class="side-item" draggable={leader} onDragStart={(e) => e.dataTransfer.setData("text/cw-article", i.dir)} onClick={() => openArticle(i.dir)}><StatusTag s={i.status} /><span class="clamp2">{i.title}</span></div>)}
        {d && !d.unscheduled.length && <Empty>没有待排期的稿件</Empty>}
      </aside>
    </div>
  );
}

export function Articles() {
  const b = useStore(boot);
  const leader = b.me.role === "leader";
  const rq = useStore(route);
  const [view, setView] = useState(rq.q.view === "cal" ? "cal" : "board");
  useEffect(() => { if (rq.q.view === "cal") setView("cal"); }, [rq.q.view]);
  const [scope, setScope] = useState(leader ? "all" : "mine");
  const [account, setAccount] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [d] = useData("/api/articles", { scope, account, published: "1" });
  useEffect(() => { pageCtx.set({ page: "稿件", text: `当前页：稿件（${view === "board" ? "看板" : "日历"}，${scope === "mine" ? "只看我的" : "全部"}）` }); }, [view, scope]);
  const items = useMemo(() => (d?.items || []).filter((a) => !q || (a.title + a.dir + (a.writer?.name || "")).toLowerCase().includes(q.toLowerCase())), [d, q]);
  return (
    <div class="page page-wide">
      <div class="page-head">
        <h2>稿件</h2>
        <Seg value={view} onChange={setView} options={[["board", "看板"], ["cal", "日历"]]} />
        <span class="grow" />
        <Btn kind="pri" onClick={() => setCreating(true)}>+ 立项</Btn>
      </div>
      {view === "board" ? <>
        <div class="toolbar">
          <Seg value={scope} onChange={setScope} options={[["mine", "我的"], ["all", "全部"]]} />
          <select class="input input-sm" value={account} onChange={(e) => setAccount(e.target.value)}><option value="">全部账号</option>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <input class="input input-sm grow" placeholder="搜标题、作者" value={q} onInput={(e) => setQ(e.target.value)} />
        </div>
        {!d ? <p class="muted">加载…</p> : <Board items={items} statuses={b.statuses} />}
      </> : <Calendar leader={leader} />}
      {creating && <NewArticleModal onClose={() => setCreating(false)} />}
    </div>
  );
}
