// 稿件工作面：左边 6 个阶段，中间是这个阶段的产物本身，右边是写作 Agent。
import { useEffect, useState, useRef } from "preact/hooks";
import { useData, useStore, post, get, fail, toast, pageCtx, go, setDraft, rawUrl, fileToB64, version, openFile, addQuote, fileTabs } from "../api";
import { boot } from "../state";
import { Btn, Tag, StatusTag, Avatar, Modal, Field, Menu, Md, Empty, Thumbs, FileChip, cx, fmtDate, shortDate, fileName, useWidth, Resizer } from "../ui";
import { ChatPanel, Composer, useChat, ChatHead } from "../chat";
import { FileEditor } from "../editor";
import { renderObsidian, renderProps, splitFm } from "../mdrender";

const IMG = /\.(png|jpe?g|webp|gif)$/i;
const SN = { done: "完成", live: "进行中", stale: "该更新", empty: "空" };
const LEVEL = { ok: ["✓", "ok"], warn: ["!", "warn"], block: ["✕", "block"], info: ["i", "info"] };

function defaultStage(d) {
  if (["待审", "要改"].includes(d.status)) return "review";
  if (["待发", "已发"].includes(d.status)) return "ship";
  if (d.draftLocked || d.files.final) return "review";
  if (d.files.draft) return "draft";
  if (d.files.plan) return "topic";
  return "draft";
}

// 正在写的文件属于哪一步
function stageOfPath(p) {
  const f = String(p || "").split("/").pop();
  if (/^00-plan/.test(f)) return "topic";
  if (/^01-draft/.test(f)) return "draft";
  if (/^0[2-5]-/.test(f)) return "review";
  if (/(^|\/)Derivatives\//.test(p)) return "derive";
  if (/\.html?$/i.test(f) || /cover|06-wechat/.test(p)) return "ship";
  if (/_brief\//.test(p)) return "topic";
  if (/_context\//.test(p)) return "prep";
  return null;
}

const STEP_ICON = { read: "读", edit: "写", cmd: "跑", mcp: "台", other: "·", ok: "✓", deny: "✕" };
// Agent 在干什么：干活时顶部一条，点开看每一步
function AgentStrip({ m, onStop }) {
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const sec = Math.max(0, Math.round((Date.now() - (m.startedAt || Date.now())) / 1000));
  const last = m.tools?.[m.tools.length - 1];
  const doing = m.live?.path ? `${m.live.tool === "Edit" ? "在改" : "在写"} ${fileName(m.live.path)}` : last ? last.text.replace(/^工作台·/, "") : m.text ? "在回复" : "在想";
  return (
    <div class="agentstrip">
      <div class="row gap8" onClick={() => setOpen(!open)}>
        <span class="pulse" /><b>Agent 正在工作</b>
        <span class="muted small">{String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}{m.tools?.length ? ` · 第 ${m.tools.length} 步` : ""}</span>
        <span class="grow clamp1 small">{doing}</span>
        <a class="small">{open ? "收起" : "看步骤"}</a>
        <Btn small onClick={(e) => { e.stopPropagation(); onStop(); }}>停止</Btn>
      </div>
      {open && <div class="steps">{(m.tools || []).slice(-30).map((t, i) => <div key={i} class={`step step-${t.kind}`}><i>{STEP_ICON[t.kind] || "·"}</i><span class="clamp1">{t.text}</span></div>)}{!m.tools?.length && <div class="muted small">还在想，没有动手。</div>}</div>}
    </div>
  );
}

// Agent 正在写的文件：内容一边生成一边显示在左边，不在右边的对话里重复
function LiveWriter({ live }) {
  const box = useRef();
  const md = /\.(md|markdown)$/i.test(live.path || "");
  const doc = md ? splitFm(live.text || "") : null;
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; }, [live.text]);
  return (
    <div class="livewriter">
      <div class="editor-bar"><span class="pulse" /><b class="small">Agent {live.tool === "Edit" ? "正在改" : "正在写"}</b><code class="muted small clamp1">{live.path || "…"}</code><span class="grow" /><span class="muted small">{(live.text || "").length} 字</span></div>
      <div class="livewriter-body" ref={box}>
        {live.tool === "Edit" && <div class="muted small" style={{ maxWidth: 760, margin: "12px auto 0", padding: "0 28px" }}>改动的这一段：</div>}
        {md ? <div class="reading md-ob" dangerouslySetInnerHTML={{ __html: renderProps(doc.data) + renderObsidian(doc.body, { path: live.path }) + '<span class="caret"></span>' }} />
          : <pre class="reading">{live.text}<span class="caret" /></pre>}
      </div>
    </div>
  );
}

// ---------- 自查 / 提交 ----------
function CheckModal({ d, submit, onClose }) {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { post("/api/article/checks", { dir: d.dir }).then(setR).catch((e) => { fail(e); onClose(); }); }, []);
  const doSubmit = async () => {
    setBusy(true);
    try {
      const x = await post("/api/article/submit", { dir: d.dir });
      if (!x.ok) { setR(x); toast("有没通过的项，先处理", "err"); } else { onClose(); }
    } catch (e) { fail(e); }
    setBusy(false);
  };
  const fixWithAgent = () => {
    const bad = r.gates.filter((g) => g.level === "block" || g.level === "warn");
    setDraft(d.dir, `提交前自查没过，帮我处理这些问题（改终稿 ${r.final || ""}，改完说清楚改了哪几处）：\n${bad.map((g) => `- ${g.label}：${g.detail}${g.examples.length ? `\n  ${g.examples.join("\n  ")}` : ""}`).join("\n")}`);
    onClose();
  };
  return (
    <Modal title={submit ? "提交前自查" : "自查"} onClose={onClose} wide foot={r && <>
      {(r.block > 0 || r.warn > 0) && <Btn onClick={fixWithAgent}>让 Agent 处理</Btn>}
      <span class="grow" /><Btn onClick={onClose}>关闭</Btn>
      {submit && <Btn kind="pri" disabled={!r.ok || busy} onClick={doSubmit} title={r.ok ? "" : "有拦住的项，处理完才能提交"}>{busy ? "提交中…" : "确认提交"}</Btn>}
    </>}>
      {!r ? <p class="muted">检查中…</p> : <>
        <p class={r.ok ? "" : "err-text"}>{r.ok ? `可以提交${r.warn ? `，有 ${r.warn} 项提醒` : ""}。` : `有 ${r.block} 项没通过，改完才能提交。`}</p>
        <div class="gates">{r.gates.map((g) => <div key={g.id} class={`gate gate-${g.level}`}>
          <i>{LEVEL[g.level][0]}</i>
          <div class="grow"><b>{g.label}</b>{g.detail && <span class="muted small"> {g.detail}</span>}
            {g.examples.length > 0 && <div class="gate-ex">{g.examples.map((x, i) => <div key={i}>{x}</div>)}</div>}</div>
        </div>)}</div>
      </>}
    </Modal>
  );
}

function DecideModal({ d, decision, onClose }) {
  const [summary, setSummary] = useState("");
  const rv = d.reviews[d.reviews.length - 1];
  const n = rv?.comments?.length || 0;
  const go2 = () => post("/api/article/decide", { dir: d.dir, decision, summary }).then(onClose).catch(fail);
  return (
    <Modal title={decision === "approve" ? "通过" : "退回"} onClose={onClose} foot={<><Btn onClick={onClose}>取消</Btn><Btn kind={decision === "approve" ? "pri" : "danger"} onClick={go2}>{decision === "approve" ? "通过，进入待发" : `退回给 ${d.writer?.name || "作者"}`}</Btn></>}>
      <p>{decision === "approve" ? "通过后进入待发，等排期和同步公众号。" : `这一轮写了 ${n} 条意见。${n ? "" : "退回至少要写一条意见，或者在下面写总评。"}`}</p>
      <Field label="总评（可选）"><textarea class="input" rows={3} value={summary} onInput={(e) => setSummary(e.target.value)} /></Field>
    </Modal>
  );
}

function InfoModal({ d, onClose }) {
  const b = useStore(boot);
  const leader = b.me.role === "leader";
  const [f, setF] = useState({ title: d.title, assignee: d.writer?.id || "", reviewer: d.reviewer?.id || "", due: d.due, length: d.length, publish_at: d.publish_at, task: d.task, account: d.account });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const orig = { title: d.title, assignee: d.writer?.id || "", reviewer: d.reviewer?.id || "", due: d.due, length: d.length, publish_at: d.publish_at, task: d.task, account: d.account };
    const patch = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== orig[k]));
    if (!Object.keys(patch).length) return onClose();
    try { await post("/api/article/update", { dir: d.dir, patch }); toast("改好了"); onClose(); } catch (e) { fail(e); }
  };
  return (
    <Modal title="稿件信息" onClose={onClose} foot={<><Btn onClick={onClose}>取消</Btn><Btn kind="pri" onClick={save}>保存</Btn></>}>
      <Field label="标题"><input class="input" value={f.title} onInput={set("title")} /></Field>
      <div class="row gap12">
        <Field label="作者"><select class="input" disabled={!leader} value={f.assignee} onChange={set("assignee")}>{b.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="审稿人"><select class="input" disabled={!leader} value={f.reviewer} onChange={set("reviewer")}>{b.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
      </div>
      <div class="row gap12">
        <Field label="账号"><select class="input" disabled={!leader} value={f.account} onChange={set("account")}>{b.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="篇幅"><select class="input" disabled={!leader} value={f.length} onChange={set("length")}><option value="">不限</option><option>短文</option><option>长文</option></select></Field>
      </div>
      <div class="row gap12">
        <Field label="截稿日"><input class="input" type="date" disabled={!leader} value={f.due} onInput={set("due")} /></Field>
        <Field label="排期"><input class="input" type="date" disabled={!leader} value={f.publish_at} onInput={set("publish_at")} /></Field>
      </div>
      <Field label="任务单"><textarea class="input" rows={4} disabled={!leader} value={f.task} onInput={set("task")} /></Field>
      {!leader && <p class="muted small">作者、截稿、排期、任务单由负责人定。</p>}
    </Modal>
  );
}

// ---------- 审稿意见 ----------
function CommentModal({ quote, onSave, onClose }) {
  const [t, setT] = useState("");
  return (
    <Modal title="写意见" onClose={onClose} foot={<><Btn onClick={onClose}>取消</Btn><Btn kind="pri" disabled={!t.trim()} onClick={() => onSave(t)}>记下</Btn></>}>
      {quote && <blockquote class="quote">{quote}</blockquote>}
      <textarea class="input" rows={4} placeholder="问题在哪、建议怎么改" value={t} onInput={(e) => setT(e.target.value)} autoFocus />
    </Modal>
  );
}

function Comments({ d, rv, mode }) {
  if (!rv) return null;
  const upd = (c, patch) => post("/api/article/comment-update", { dir: d.dir, round: rv.round, id: c.id, ...patch }).catch(fail);
  const open = rv.comments.filter((c) => !c.done).length;
  return (
    <div class="comments">
      <div class="row gap8"><b>第 {rv.round} 轮意见</b>{rv.decision && <Tag tone={rv.decision === "通过" ? "sage" : "rose"}>{rv.decision}</Tag>}<span class="muted small">{rv.comments.length} 条{mode === "writer" ? `，${open} 条没处理` : ""}</span></div>
      {rv.summary && <p class="small">总评：{rv.summary}</p>}
      {rv.comments.map((c, i) => <div key={c.id} class={cx("comment", c.done && "done")}>
        <div class="muted small">{i + 1}</div>
        <div class="grow">
          {c.quote && <blockquote class="quote">{c.quote}</blockquote>}
          <div>{c.text}</div>
          <div class="row gap8 small">
            {mode === "writer" && !c.done && <a onClick={() => setDraft(d.dir, `按这条审稿意见改终稿，只动相关的地方：\n${c.quote ? `原文：${c.quote}\n` : ""}意见：${c.text}`)}>让 Agent 改这条</a>}
            {mode === "writer" && <a onClick={() => upd(c, { done: !c.done })}>{c.done ? "标成没处理" : "标成已处理"}</a>}
            {mode === "reviewer" && !rv.decision && <a onClick={() => upd(c, { remove: true })}>删掉</a>}
          </div>
        </div>
      </div>)}
      {!rv.comments.length && <p class="muted small">{mode === "reviewer" ? "在终稿里选中一段，点「写意见」。" : "没有意见。"}</p>}
    </div>
  );
}

// ---------- 阶段 ----------
function useRun(d) {
  return (module, text = "") => post("/api/chat/send", { key: d.dir, module, text }).then(() => toast("交给 Agent 了，右边看进度")).catch(fail);
}
const ask = (d, path) => (text, a, b) => addQuote(d.dir, { path, a, b, text });

function UploadBtn({ d, sub, label }) {
  const up = async (files) => { try { const payload = await Promise.all([...files].map(fileToB64)); await post("/api/article/upload", { dir: d.dir, sub, files: payload }); toast("传好了"); } catch (e) { fail(e); } };
  return <label class="btn btn-sm">{label}<input type="file" multiple hidden onChange={(e) => { up(e.target.files); e.target.value = ""; }} /></label>;
}

function TopicStage({ d }) {
  const run = useRun(d);
  const leader = d.perms.isLeader;
  return (
    <div class="stage">
      <section>
        <h4>任务单</h4>
        {leader ? <textarea class="input" rows={3} defaultValue={d.task} placeholder="一段话写清楚要求：写什么、给谁看、篇幅、必须提到的点" onBlur={(e) => e.target.value !== d.task && post("/api/article/update", { dir: d.dir, patch: { task: e.target.value } }).then(() => toast("任务单存好了")).catch(fail)} />
          : d.task ? <p>{d.task}</p> : <p class="muted small">负责人没写任务单。</p>}
      </section>
      {d.topic && <section><h4>选题卡 <span class="muted small">{fileName(d.topic.path)}</span></h4><Md text={d.topic.body || "（空）"} /></section>}
      <section>
        <div class="row gap8"><h4 class="grow">大纲 / SOP</h4>
          {d.perms.canEdit && <><Btn small onClick={() => run("topic")}>出 3 个切入角度</Btn><Btn small kind="pri" onClick={() => run("plan")}>写大纲</Btn></>}</div>
        <div class="stage-editor"><FileEditor path={d.files.plan || `${d.dir}/Pipeline/00-plan.md`} readOnly={!d.perms.canEdit} onAsk={ask(d, d.files.plan || `${d.dir}/Pipeline/00-plan.md`)} emptyHint="还没有大纲。实操类稿件先把步骤理顺；观点短文可以跳过这一步直接写初稿。" /></div>
      </section>
      <section>
        <div class="row gap8"><h4 class="grow">客户要求 <span class="muted small">商单才需要</span></h4>
          {d.perms.canEdit && <UploadBtn d={d} sub="brief" label="上传客户文件" />}
          {d.perms.canEdit && d.files.brief.length > 0 && <Btn small onClick={() => run("brief")}>解析成要求清单</Btn>}</div>
        {d.files.brief.length ? <div class="chips">{d.files.brief.map((f) => <span key={f} class="chip">{fileName(f)}</span>)}</div> : <p class="muted small">没有客户文件。</p>}
      </section>
    </div>
  );
}

function PrepStage({ d }) {
  const run = useRun(d);
  const [pick, setPick] = useState(null);
  const setResearch = (list) => post("/api/article/update", { dir: d.dir, patch: { research: list } }).then(() => toast("资料改好了")).catch(fail);
  const openPick = async () => { try { const r = await get("/api/library"); setPick(r.items); } catch (e) { fail(e); } };
  const can = d.perms.canEdit || d.perms.isLeader;
  return (
    <div class="stage">
      <section>
        <div class="row gap8"><h4 class="grow">挂的资料库</h4>{can && <Btn small onClick={openPick}>+ 挂资料</Btn>}
          {d.perms.canEdit && <Btn small onClick={() => confirm("在后台让 Agent 补调研：判断还缺什么资料，下载入库。可能要跑一阵，确定吗？") && post("/api/run", { dir: d.dir, module: "research" }).then(() => toast("开始在后台补调研")).catch(fail)}>补调研（后台）</Btn>}</div>
        {d.research.length ? d.research.map((r) => <div key={r.dir} class="list-row">
          <b class="grow">{r.name}</b>{r.missing ? <Tag tone="rose">找不到了</Tag> : <><Tag tone={r.status === "可用" ? "sage" : "gold"}>{r.status}</Tag><span class="muted small">{r.files} 个文件{r.pending ? ` · ${r.pending} 条没整理` : ""}</span></>}
          {can && <a onClick={() => setResearch(d.research.filter((x) => x.dir !== r.dir).map((x) => x.dir))}>×</a>}
        </div>) : <Empty>还没挂资料。可以从资料页挑，也可以让 Agent 找。</Empty>}
      </section>
      <section>
        <div class="row gap8"><h4 class="grow">上下文文件 <span class="muted small">截图、跑过的项目记录、参考稿</span></h4>
          {d.perms.canEdit && <UploadBtn d={d} sub="context" label="上传" />}
          {d.perms.canEdit && d.files.context.length > 0 && <Btn small onClick={() => run("context")}>整理成摘要</Btn>}</div>
        {d.files.context.length ? <div class="thumbs"><Thumbs files list={d.files.context.filter((f) => IMG.test(f))} src={rawUrl} name={fileName} />{d.files.context.filter((f) => !IMG.test(f)).map((f) => <FileChip key={f} path={f} />)}</div> : <p class="muted small">没有上传的文件。对话框里拖进去的文件也会放到这里。</p>}
      </section>
      {pick && <Modal title="挂哪些资料库" onClose={() => setPick(null)}>
        <div class="picker-list">{pick.map((x) => { const on = d.research.some((r) => r.dir === x.dir); return (
          <div key={x.dir} class={cx("picker-item", on && "on")} onClick={() => setResearch(on ? d.research.filter((r) => r.dir !== x.dir).map((r) => r.dir) : [...d.research.map((r) => r.dir), x.dir])}>
            <span class="chk">{on ? "✓" : ""}</span><div class="grow"><div>{x.name}</div><div class="muted small">{x.files} 个文件 · {x.status}</div></div></div>); })}</div>
      </Modal>}
    </div>
  );
}

function DraftStage({ d }) {
  const run = useRun(d);
  const [idea, setIdea] = useState("");
  const path = d.files.draft || `${d.dir}/Pipeline/01-draft.md`;
  const pg = d.draftProgress;
  return (
    <div class="stage stage-fill">
      <div class="stage-bar">
        <span class="muted small">{pg.total ? `结构 ${pg.total} 节 · 已写 ${pg.written} 节` : d.files.draft ? "初稿" : "还没有初稿"}</span>
        {d.draftLocked && <Tag tone="sage">{String(d.draftLocked).slice(5, 16)} 定稿</Tag>}
        <span class="grow" />
        {d.perms.canEdit && !d.draftLocked && <>
          <input class="input input-sm idea" placeholder="这一轮想怎么写（可选）" value={idea} onInput={(e) => setIdea(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (run("draft", idea), setIdea(""))} />
          <Btn small kind="pri" onClick={() => { run("draft", idea); setIdea(""); }}>{d.files.draft ? "按想法改一轮" : "出初稿"}</Btn>
          {pg.total > pg.written && <Btn small onClick={() => run("draft", "接着写还没写的下一节")}>接着写</Btn>}
          {d.files.draft && <Btn small onClick={() => confirm("初稿定了？定稿后进入审改（critic → editor → scorer）。") && post("/api/article/lock", { dir: d.dir, locked: true }).then(() => go("a", d.dir, "review")).catch(fail)}>初稿定了，去审改</Btn>}
        </>}
        {d.perms.canEdit && d.draftLocked && <Btn small onClick={() => post("/api/article/lock", { dir: d.dir, locked: false }).catch(fail)}>重新打开初稿</Btn>}
      </div>
      <div class="stage-editor grow"><FileEditor path={path} readOnly={!d.perms.canEdit} onAsk={ask(d, path)} emptyHint="还没有初稿。在上面写一句想法点「出初稿」，或者直接在这里写。" /></div>
    </div>
  );
}

function ReviewStage({ d }) {
  const run = useRun(d);
  const [tab, setTab] = useState("final");
  const [check, setCheck] = useState(false);
  const finalPath = d.files.final || `${d.dir}/Pipeline/05-final.md`;
  const tabs = [["final", d.files.final ? fileName(d.files.final) : "终稿"], ["critique", "审稿意见"], ["score", d.score != null ? `评分 ${d.score}` : "评分"]];
  const cur = d.reviews[d.reviews.length - 1];
  return (
    <div class="stage stage-fill">
      {d.status === "要改" && cur && <Comments d={d} rv={cur} mode={d.perms.isWriter ? "writer" : "view"} />}
      <div class="stage-bar">
        <span class="seg">{tabs.map(([k, l]) => <button key={k} class={cx(tab === k && "on")} onClick={() => setTab(k)}>{l}</button>)}</span>
        <span class="grow" />
        {!d.draftLocked && d.perms.canEdit && <span class="muted small">初稿还没定，先在「初稿」阶段点「初稿定了」</span>}
        {d.perms.canEdit && <Btn small kind="pri" onClick={() => run("write", d.status === "要改" ? "按 _review/ 里最新一轮还没处理的审稿意见修改" : "")}>{d.files.final ? "再跑一轮审改" : "跑审改"}</Btn>}
        <Btn small onClick={() => setCheck(true)}>自查</Btn>
      </div>
      <div class="stage-editor grow">
        {tab === "final" && <FileEditor path={finalPath} readOnly={!d.perms.canEdit} onAsk={ask(d, finalPath)} emptyHint="还没有终稿。初稿定了之后点「跑审改」：审稿、修改、打分，达标出终稿。" />}
        {tab === "critique" && (d.files.critique ? <FileEditor path={d.files.critique} readOnly /> : <Empty>还没有审稿意见</Empty>)}
        {tab === "score" && (d.files.score ? <FileEditor path={d.files.score} readOnly /> : <Empty>还没有评分</Empty>)}
      </div>
      {check && <CheckModal d={d} onClose={() => setCheck(false)} />}
    </div>
  );
}

function ShipStage({ d }) {
  const run = useRun(d);
  const [html, setHtml] = useState(d.files.html[0] || null);
  const [pub, setPub] = useState(false);
  const can = d.perms.canEdit;
  return (
    <div class="stage">
      <section class="row gap12">
        <div class="grow"><h4>排期</h4>{d.perms.isLeader ? <input class="input input-sm" type="date" value={d.publish_at} onChange={(e) => post("/api/article/update", { dir: d.dir, patch: { publish_at: e.target.value } }).then(() => toast("排好了")).catch(fail)} /> : <span>{d.publish_at || "还没排"}</span>}</div>
        <div class="grow"><h4>公众号草稿箱</h4>{d.upload ? <span><Tag tone={d.upload.status === "uploaded" ? "sage" : "rose"}>{d.upload.status === "uploaded" ? "已同步" : "同步失败"}</Tag> <span class="muted small">{d.upload.date}</span></span> : <span class="muted small">还没同步</span>}</div>
      </section>
      <section>
        <div class="row gap8"><h4 class="grow">封面和配图 <span class="muted small">{d.files.covers.length} 张</span></h4>{can && <Btn small onClick={() => run("cover")}>出封面和配图</Btn>}</div>
        {d.files.covers.length ? <Thumbs files list={d.files.covers} src={rawUrl} name={fileName} /> : <p class="muted small">还没有图。</p>}
      </section>
      <section>
        <div class="row gap8"><h4 class="grow">排版</h4>
          {d.files.html.length > 1 && <select class="input input-sm" value={html} onChange={(e) => setHtml(e.target.value)}>{d.files.html.map((f) => <option key={f} value={f}>{fileName(f)}</option>)}</select>}
          {html && <Btn small onClick={() => openFile(html)}>放大看</Btn>}
          {can && <Btn small onClick={() => run("layout")}>{d.files.html.length ? "重新排版" : "排版"}</Btn>}
          {d.perms.canPublish && d.files.html.length > 0 && <Btn small kind="pri" onClick={() => setPub(true)}>同步到草稿箱</Btn>}</div>
        {html ? <iframe class="preview" src={rawUrl(html)} sandbox="allow-same-origin" /> : <p class="muted small">还没排版。终稿定了之后点「排版」，用账号配置的排版 skill 和主题。</p>}
      </section>
      <section class="row gap8"><span class="muted small grow">圈子完整版、小红书、X、视频口播这些改形式的活，在左边「一鱼多吃」里做。</span><Btn small onClick={() => go("a", d.dir, "derive")}>去一鱼多吃 ›</Btn></section>
      {pub && <Modal title="同步到公众号草稿箱" onClose={() => setPub(false)} foot={<><Btn onClick={() => setPub(false)}>取消</Btn><Btn kind="pri" onClick={() => { run("publish"); setPub(false); }}>确认同步</Btn></>}>
        <p>账号：{d.accountName}</p><p>排版：<code>{fileName(html)}</code></p><p>封面：{d.files.covers.find((f) => /cover/i.test(f)) ? fileName(d.files.covers.find((f) => /cover/i.test(f))) : "没找到 cover 开头的图，会用正文第一张"}</p>
        <p class="muted small">传进草稿箱，不会直接发布。传完拉回来核对一遍样式。</p>
      </Modal>}
    </div>
  );
}

// 一鱼多吃：把终稿改成别的形式，每种形式一个子目录（Derivatives/<形式>/）
const FORMS = [
  { name: "circle", label: "圈子完整版", desc: "提示词、SOP、skill，给圈子成员的完整包" },
  { name: "xiaohongshu", label: "小红书", desc: "图文笔记，标题 + 正文 + 配图建议" },
  { name: "x", label: "X", desc: "长推、thread 和单条推文" },
  { name: "video", label: "视频口播", desc: "口播稿，按镜头分段" },
  { name: "sharing", label: "课程分享", desc: "实战分享逐字稿，带投屏代码和提示词" },
];
const foldKey = "cw-derive-fold";
const readFold = () => { try { return localStorage.getItem(foldKey) === "1"; } catch { return false; } };
function DeriveStage({ d }) {
  const run = useRun(d);
  const can = d.perms.canEdit || d.perms.isLeader;
  const have = Object.fromEntries(d.files.derive.map((g) => [g.name, g.files]));
  const forms = [...FORMS, ...d.files.derive.filter((g) => !FORMS.some((f) => f.name === g.name)).map((g) => ({ name: g.name, label: g.name || "散落的文件", desc: g.name ? "自定义形式" : "Derivatives/ 根目录下的文件", custom: true }))];
  const all = d.files.derive.flatMap((g) => g.files);
  const [sel, setSel] = useState(null);
  const [want, setWant] = useState("");
  const [fold, setFold0] = useState(readFold);
  const setFold = (v) => { setFold0(v); try { localStorage.setItem(foldKey, v ? "1" : "0"); } catch {} };
  const labelOf = (name) => forms.find((f) => f.name === name)?.label || name;
  const cur = sel && all.some((f) => f.path === sel) ? sel : all[0]?.path || null;
  const src = d.files.final ? `终稿 ${fileName(d.files.final)}` : "最新稿子";
  const doForm = (f) => {
    const files = have[f.name] || [];
    const where = f.name ? `Derivatives/${f.name}/` : "Derivatives/";
    run("derive", files.length
      ? `升级「${f.label}」这一种：在 ${where} 现有的稿子基础上改，对照${src}补上新内容、去掉过时的，其他形式不动。改完说清楚改了哪几处。`
      : `只做「${f.label}」这一种（${f.desc}）：基于${src}，放进 ${where}，其他形式不动。`);
  };
  const custom = () => {
    const t = want.trim(); if (!t) return;
    run("derive", `按这个要求把${src}改成新形式：${t}\n放进 Derivatives/ 下一个新的英文子目录（已有同类形式就在那个目录里改），只做这一种。`);
    setWant("");
  };
  return (
    <div class="stage stage-fill">
      <div class="stage-bar">
        <span class="muted small">从{src}改形式{all.length ? ` · 已有 ${all.length} 份` : ""}</span>
        <span class="grow" />
        {can && <>
          <input class="input input-sm idea derive-want" placeholder="想改成什么形式，比如「拆成 3 条小红书，口语一点」" value={want} onInput={(e) => setWant(e.target.value)} onKeyDown={(e) => e.key === "Enter" && custom()} />
          <Btn small kind="pri" disabled={!want.trim()} onClick={custom}>交给 Agent</Btn>
          <Btn small onClick={() => run("derive", all.length ? `对照${src}把 Derivatives/ 里所有形式都过一遍：缺的补上，过时的改掉。` : "")}>{all.length ? "全部过一遍" : "全部做一遍"}</Btn>
        </>}
      </div>
      {fold ? <div class="derive-strip">
        {d.files.derive.flatMap((g) => g.files.map((x) => <a key={x.path} class={cx("chip", x.path === cur && "on")} onClick={() => setSel(x.path)} title={x.path}><b>{labelOf(g.name) || "散落"}</b> · {fileName(x.path)}</a>))}
        {!all.length && <span class="muted small">还没有衍生稿</span>}
        <span class="grow" /><a class="small" onClick={() => setFold(false)}>展开形式 ▾</a>
      </div> : <div class="derive-forms">
        <a class="derive-fold small" onClick={() => setFold(true)}>收起 ▴</a>
        {forms.map((f) => {
          const files = have[f.name] || [];
          const on = files.some((x) => x.path === cur);
          return (
            <div key={f.name || "_loose"} class={cx("derive-card", on && "on", !files.length && "empty")} onClick={() => files[0] && setSel(files[0].path)}>
              <div class="row gap8"><b class="grow">{f.label}</b>{files.length ? <Tag tone="sage">{files.length} 份</Tag> : <span class="muted small">没做</span>}</div>
              <div class="muted small clamp1">{f.desc}</div>
              {files.length > 0 && <div class="derive-files">{files.map((x) => <a key={x.path} class={cx(x.path === cur && "on")} onClick={(e) => { e.stopPropagation(); setSel(x.path); }} title={x.path}>{fileName(x.path)}</a>)}</div>}
              <div class="row gap8 small" style={{ marginTop: "auto" }}>
                <span class="muted grow">{files.length ? fmtDate(Math.max(...files.map((x) => x.t || 0))) : ""}</span>
                {can && (f.name || !f.custom) && <a onClick={(e) => { e.stopPropagation(); doForm(f); }}>{files.length ? "升级这份" : "做这个"}</a>}
              </div>
            </div>
          );
        })}
      </div>}
      <div class="stage-editor grow">
        {cur ? <FileEditor key={cur} path={cur} readOnly={!d.perms.canEdit} onAsk={ask(d, cur)} />
          : <Empty>还没有衍生稿。点上面某一种的「做这个」，或者写一句想改成什么形式交给 Agent；选中正文里一段也可以直接让右边的 Agent 改。</Empty>}
      </div>
    </div>
  );
}

// 审稿视图：审稿人看待审的稿件
function ReviewMode({ d }) {
  const [quote, setQuote] = useState(null);
  const [check, setCheck] = useState(null);
  const rv = d.reviews[d.reviews.length - 1];
  useEffect(() => { post("/api/article/checks", { dir: d.dir }).then(setCheck).catch(() => {}); }, [d.dir, d.round]);
  const save = (text) => post("/api/article/comment", { dir: d.dir, quote: quote || "", text }).then(() => { setQuote(null); toast("记下了"); }).catch(fail);
  return (
    <div class="stage stage-fill">
      <div class="review-top">
        <div class="row gap8"><b>第 {d.round} 轮</b><span class="muted small">{d.writer?.name} 提交{d.score != null ? ` · 评分 ${d.score}` : ""}{d.words ? ` · ${(d.words.html?.total ?? d.words.chars).toLocaleString("en-US")} 字` : ""}</span>
          <span class="grow" /><Btn small onClick={() => setDraft(d.dir, "先帮我审一遍这篇终稿：按团队规范、账号风格和任务单逐条挑问题，每条给出原文和改法，最多 8 条，最重要的放前面")}>让我的 Agent 先审一遍</Btn><Btn small onClick={() => setQuote("")}>写一条总的意见</Btn></div>
        {check && <div class="gates gates-inline">{check.gates.map((g) => <span key={g.id} class={`gate-chip gate-${g.level}`} title={`${g.detail} ${g.examples.join(" ")}`}>{LEVEL[g.level][0]} {g.label}</span>)}</div>}
      </div>
      <div class="review-split grow">
        <div class="stage-editor grow">{d.files.final ? <FileEditor path={d.files.final} readOnly onComment={(t) => setQuote(t)} onAsk={(t, a, b) => addQuote(d.dir, { path: d.files.final, a, b, text: t })} /> : <Empty>没有终稿文件</Empty>}</div>
        <div class="review-side"><Comments d={d} rv={rv} mode="reviewer" /></div>
      </div>
      {quote !== null && <CommentModal quote={quote} onSave={save} onClose={() => setQuote(null)} />}
    </div>
  );
}

// 这篇稿件的所有文件（不用再去 Obsidian 的文件树里找）
function FilesModal({ dir, onClose }) {
  const [d] = useData("/api/files", { dir });
  const [hide, setHide] = useState(true);
  const items = (d?.items || []).filter((x) => !hide || !/\/(_chat|_runs|_versions)(\/|$)/.test(x.path));
  return (
    <Modal title="这篇的文件" wide onClose={onClose}>
      <label class="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> 不看对话记录、运行日志和版本快照</label>
      <div class="list files">{!d ? <p class="muted">加载…</p> : items.map((x) => x.dir
        ? <div key={x.path} class="list-row file-dir" style={{ paddingLeft: 4 + x.depth * 16 }}>▸ {x.name}</div>
        : <div key={x.path} class="list-row" style={{ paddingLeft: 4 + x.depth * 16 }} onClick={() => { onClose(); openFile(x.path); }}>
          <span class="file-ico">{/\.html?$/i.test(x.name) ? "◧" : /\.(png|jpe?g|webp|gif)$/i.test(x.name) ? "▣" : "≡"}</span><span class="grow clamp1">{x.name}</span><span class="muted small">{fmtDate(x.t)}</span></div>)}</div>
    </Modal>
  );
}

// ---------- 主体 ----------
export function Workspace({ dir, stage }) {
  const b = useStore(boot);
  const [d, reload, err] = useData("/api/article", { dir });
  const [ownView, reloadChat] = useChat(dir);
  // 首页的 Agent 正在写这篇、这篇自己还没有对话：右边直接显示那段对话的实时进度，这一轮写完会整段接过来
  const linked = ownView?.linked || null;
  const [linkedView] = useChat(linked?.key || "", linked?.file || "");
  const view = linked && linkedView ? { ...linkedView, readOnly: true, defaultAttach: [] } : ownView;
  const [modal, setModal] = useState(null);
  const [cw, startDrag, resetW] = useWidth("cw-chat-w", 420);
  // 中间的多标签：第一个是当前阶段，后面是对话里点开的文件；按稿件记住开了哪些
  const tabKey = `cw-tabs:${dir}`;
  const [tabs, setTabs0] = useState(() => { try { return JSON.parse(localStorage.getItem(tabKey) || "[]"); } catch { return []; } });
  const [act, setAct] = useState(null);
  const setTabs = (f) => setTabs0((old) => { const n = typeof f === "function" ? f(old) : f; try { localStorage.setItem(tabKey, JSON.stringify(n)); } catch {} return n; });
  useEffect(() => { try { setTabs0(JSON.parse(localStorage.getItem(tabKey) || "[]")); } catch { setTabs0([]); } setAct(null); }, [dir]);
  useEffect(() => {
    fileTabs.open = (p) => { setTabs((l) => (l.includes(p) ? l : [...l, p])); setAct(p); };
    return () => { fileTabs.open = null; };
  }, [dir]);
  const closeTab = (p) => { setTabs((l) => { const i = l.indexOf(p); const n = l.filter((x) => x !== p); if (act === p) setAct(n[Math.min(i, n.length - 1)] ?? null); return n; }); };
  const st = d ? (stage || defaultStage(d)) : stage;
  const stageName = d?.stagesFull.find((s) => s.id === st)?.name || "";
  const lastMsg = view?.messages?.[view.messages.length - 1];
  const working = view?.running && lastMsg?.role === "assistant" ? lastMsg : null;
  const live = working?.live?.path && d && working.live.path.startsWith(d.dir + "/") ? working.live : null;
  // Agent 开始写哪个文件，左边就切到那一步
  useEffect(() => { if (!live || !d) return; if (act && act !== live.path) setAct(null); const s2 = stageOfPath(live.path); if (s2 && s2 !== st) go("a", d.dir, s2); }, [live?.path]);
  useEffect(() => { if (d) pageCtx.set({ page: "稿件", text: `稿件工作面：${d.title}（${d.dir}），当前阶段：${stageName}` }); }, [d?.dir, stageName]);
  if (err) return <div class="page"><Empty>{err.message}</Empty><Btn onClick={() => go("articles")}>回稿件列表</Btn></div>;
  if (!d) return <div class="page muted">加载…</div>;
  const reviewing = d.status === "待审" && d.perms.canReview;
  const waiting = d.status === "待审" && !d.perms.canReview;
  const readOnlyText = linked ? "首页的 Agent 正在写这篇。这一轮写完，这段对话会整段接到这里，你就能接着聊。" : view?.readOnly ? (d.status === "待审" ? "正在审，正文锁定。Agent 只读，可以帮你挑问题。" : "这篇不是你在写的，Agent 只读。") : "";
  return (
    <div class="ws">
      <div class="ws-head">
        <button class="btn btn-ghost btn-sm" onClick={() => go("articles")}>← 稿件</button>
        <b class="ws-title clamp1" title={d.title}>{d.title}</b>
        <span class="chip">{d.accountName}</span>
        {d.seriesName && <span class="chip">系列 · {d.seriesName}</span>}
        {d.research.length > 0 && <span class="chip">资料 × {d.research.length}</span>}
        {d.length && <span class="chip">{d.length}</span>}
        {d.due && <span class="chip">{shortDate(d.due)} 交</span>}
        {d.words && <span class="chip" title={d.words.html ? `排好版的 HTML ${d.words.html.total} 字（粘进后台的就是它）；稿子 ${d.words.chars} 字` : `按公众号口径算，${d.words.file.split("/").pop()}`}>{(d.words.html?.total ?? d.words.chars).toLocaleString("en-US")} 字 · {d.words.form}</span>}
        <span class="grow" />
        <span class="who-sm" title="作者 → 审稿人"><Avatar m={d.writer} />→<Avatar m={d.reviewer} /></span>
        <StatusTag s={d.status} />
        {d.perms.canSubmit && <Btn kind="pri" onClick={() => setModal("submit")}>{d.status === "要改" ? "再提交" : "提交"}</Btn>}
        {reviewing && <><Btn kind="danger" onClick={() => setModal("return")}>退回</Btn><Btn kind="pri" onClick={() => setModal("approve")}>通过</Btn></>}
        <Menu align="right" button={<button class="btn btn-ghost btn-sm">…</button>} items={[
          { label: "稿件信息", onClick: () => setModal("info") },
          { label: "记录", onClick: () => setModal("log") },
          { label: "在访达中显示", onClick: () => post("/api/reveal", { path: d.dir }).catch(fail) },
          d.perms.isLeader && "-",
          d.perms.isLeader && { head: "手动改状态（负责人）" },
          ...(d.perms.isLeader ? b.statuses.map((s) => ({ label: s, checked: d.status === s, onClick: () => post("/api/article/update", { dir: d.dir, patch: { stage: s } }).catch(fail) })) : []),
          d.perms.isLeader && "-",
          d.perms.isLeader && { label: "删除稿件", danger: true, onClick: () => confirm(`删掉「${d.title}」？整个文件夹进库里的 .trash/`) && post("/api/article/delete", { dir: d.dir }).then(() => go("articles")).catch(fail) },
        ]} />
      </div>
      <div class="ws-body" style={{ "--chat-w": `${cw}px` }}>
        <nav class="ws-nav">
          {d.stagesFull.map((s) => {
            const dis = (s.id === "review" && !d.files.draft && !d.files.final) || ((s.id === "ship" || s.id === "derive") && !d.files.final);
            return <a key={s.id} class={cx("stg", st === s.id && !reviewing && "on", dis && "dis")} onClick={() => { setAct(null); go("a", d.dir, s.id); }} title={s.modules.map((m) => `${m.name}：${SN[m.state]}`).join("\n")}><i class={`d-${s.state}`} />{s.name}</a>;
          })}
          {reviewing && <a class="stg on"><i class="d-live" />审稿</a>}
          {d.task && <div class="ws-task"><div class="muted small">任务单</div><div class="small">{d.task}</div></div>}
          {d.reviews.length > 0 && <div class="ws-task"><div class="muted small">审稿</div>{d.reviews.map((r) => <div key={r.round} class="small">第 {r.round} 轮：{r.decision || "在审"}{r.comments.length ? `，${r.comments.length} 条意见` : ""}</div>)}</div>}
          {d.health.length > 0 && <div class="ws-task"><div class="muted small">提醒</div>{d.health.map((h) => <div key={h} class="small">{h}</div>)}</div>}
          <a class="ws-log" onClick={() => setModal("files")}>文件 ›</a>
          <a class="ws-log" onClick={() => setModal("log")}>记录 ›</a>
        </nav>
        <section class="ws-main">
          {waiting && <div class="banner">已提交第 {d.round} 轮，等 {d.reviewer?.name} 审。正文锁定。</div>}
          {working && <AgentStrip m={working} onStop={() => post("/api/chat/stop", { key: d.dir })} />}
          {tabs.length > 0 && <div class="ws-tabs">
            <a class={cx("ws-tab", !act && "on")} onClick={() => setAct(null)} title="当前阶段">{reviewing ? "审稿" : stageName || "阶段"}</a>
            {tabs.map((p) => <a key={p} class={cx("ws-tab", act === p && "on")} title={p} onClick={() => setAct(p)} onAuxClick={(e) => e.button === 1 && closeTab(p)}>
              <span class="clamp1">{fileName(p)}</span><i onClick={(e) => { e.stopPropagation(); closeTab(p); }}>×</i></a>)}
            <span class="grow" />
            {tabs.length > 1 && <a class="ws-tab-all small" onClick={() => { setTabs([]); setAct(null); }}>全部关掉</a>}
          </div>}
          {act && !(live && live.path === act) ? <div class="ws-filetab"><FileEditor key={act} path={act} readOnly={d.status === "待审"} onAsk={(t, a, b2) => addQuote(d.dir, { path: act, a, b: b2, text: t })} actions={<a class="small" onClick={() => post("/api/reveal", { path: act }).catch(fail)}>在访达中显示</a>} /></div>
          : live ? <LiveWriter live={live} /> : reviewing ? <ReviewMode d={d} /> : st === "topic" ? <TopicStage d={d} /> : st === "prep" ? <PrepStage d={d} /> : st === "draft" ? <DraftStage d={d} /> : st === "review" ? <ReviewStage d={d} /> : st === "derive" ? <DeriveStage d={d} /> : <ShipStage d={d} />}
        </section>
        <aside class="ws-chat">
          <Resizer onStart={startDrag} onReset={resetW} />
          <ChatHead chatKey={d.dir} view={view} reload={reloadChat} />
          <ChatPanel chatKey={d.dir} view={view} reload={reloadChat} empty={view?.suggestFrom ? <div class="chat-empty">
            这篇是在首页的对话里立的项，那段对话还留在首页。<br />接过来之后，Agent 记得你前面说过的想法和它列好的大纲。
            <div style={{ marginTop: 12 }} class="row gap8" ><span class="grow" /><Btn kind="pri" small onClick={() => post("/api/chat/adopt", { key: d.dir, from: view.suggestFrom }).then(() => { reloadChat(); toast("接上了，接着聊"); }).catch(fail)}>接上那段对话，在这里继续</Btn><Btn small onClick={() => openFile(view.suggestFrom)}>先看看</Btn><span class="grow" /></div>
          </div> : <div class="chat-empty">
            {d.fromChat ? <>这篇是从首页的对话里立的项。你在那段对话里说的想法已经带进「初稿」的想法，任务单也写好了。<br /><a onClick={() => openFile(d.fromChat)}>回看那段对话</a></> : <>这篇的写作 Agent。它知道任务单、当前阶段、挂的资料和审稿意见。<br />在中间选中一段，可以直接交给它改。</>}
            {d.perms.canEdit && !d.files.draft && <div style={{ marginTop: 12 }}><Btn kind="pri" small onClick={() => post("/api/chat/send", { key: d.dir, module: "draft", text: "" }).then(() => go("a", d.dir, "draft")).catch(fail)}>{d.fromChat ? "按首页说的想法出初稿" : "出初稿"}</Btn></div>}
          </div>} />
          <Composer chatKey={d.dir} view={view} readOnlyText={readOnlyText} extraContext={`当前阶段：${reviewing ? "审稿" : stageName}`} placeholder={reviewing ? "让 Agent 帮你审，比如「这篇最大的问题是什么」" : "说点什么，或在中间选中一段再说"} />
        </aside>
      </div>
      {modal === "submit" && <CheckModal d={d} submit onClose={() => setModal(null)} />}
      {(modal === "approve" || modal === "return") && <DecideModal d={d} decision={modal} onClose={() => setModal(null)} />}
      {modal === "info" && <InfoModal d={d} onClose={() => setModal(null)} />}
      {modal === "files" && <FilesModal dir={d.dir} onClose={() => setModal(null)} />}
      {modal === "log" && <Modal title="记录" wide onClose={() => setModal(null)}><div class="list">{d.timeline.map((e, i) => <div key={i} class="list-row"><span class="muted small" style={{ width: 92, flex: "none" }}>{fmtDate(e.t)}</span><span class="grow small">{e.text}</span></div>)}{!d.timeline.length && <Empty>还没有记录</Empty>}</div></Modal>}
    </div>
  );
}
