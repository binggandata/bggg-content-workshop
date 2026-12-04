// 团队（负责人）：谁手上有几篇、哪些等我审、这周三短两长还差几篇；加人、改角色
import { useEffect, useState } from "preact/hooks";
import { useData, useStore, post, fail, toast, pageCtx } from "../api";
import { boot, loadBoot } from "../state";
import { Btn, Avatar, Empty, Field, Modal, STATUS_TONE, shortDate } from "../ui";
import { ArticleRow } from "./home";

function MemberModal({ m, onClose }) {
  const [name, setName] = useState(m?.name || "");
  const [role, setRole] = useState(m?.role || "writer");
  const save = async () => { try { await post("/api/team/member", { id: m?.id, name, role }); toast(m ? "改好了" : "加好了"); await loadBoot(); onClose(true); } catch (e) { fail(e); } };
  return (
    <Modal title={m ? `改 ${m.name}` : "加成员"} onClose={() => onClose()} foot={<>
      {m && <Btn kind="danger" onClick={() => confirm(`把 ${m.name} 移出团队？他名下的稿件会显示成负责人的。`) && post("/api/team/remove", { id: m.id }).then(loadBoot).then(() => onClose(true)).catch(fail)}>移出团队</Btn>}
      <span class="grow" /><Btn onClick={() => onClose()}>取消</Btn><Btn kind="pri" disabled={!name.trim()} onClick={save}>保存</Btn></>}>
      <Field label="名字"><input class="input" value={name} onInput={(e) => setName(e.target.value)} autoFocus /></Field>
      <Field label="角色" hint="负责人能派活、审稿、发布、改设置；作者领任务、写、提交">
        <select class="input" value={role} onChange={(e) => setRole(e.target.value)}><option value="writer">作者</option><option value="leader">负责人</option></select>
      </Field>
      <p class="muted small">同事的电脑上第一次打开工作台时选「我是谁」。现在是本机版，大家共用这台电脑上的写作库；接上云中枢后改成各自登录。</p>
    </Modal>
  );
}

export function TeamPage() {
  const b = useStore(boot);
  const [d, reload] = useData("/api/team");
  const [modal, setModal] = useState(null);
  useEffect(() => { pageCtx.set({ page: "团队", text: "当前页：团队（负责人看团队进度）" }); }, []);
  if (!d) return <div class="page muted">加载…</div>;
  const w = d.week;
  const cols = d.statuses.filter((s) => s !== "已发");
  return (
    <div class="page">
      <div class="page-head"><h2>团队</h2><span class="grow" />{b.me.role === "leader" && <Btn kind="pri" onClick={() => setModal({})}>+ 加成员</Btn>}</div>
      <div class="week">
        <div><b>本周节奏</b><span class="muted small"> {shortDate(w.from)} 到 {shortDate(w.to)}</span></div>
        <div class="week-bars">
          <div>短文 <b>{w.short}</b> / {w.target.short}<div class="bar"><i style={{ width: `${Math.min(100, (w.short / w.target.short) * 100)}%` }} /></div></div>
          <div>长文 <b>{w.long}</b> / {w.target.long}<div class="bar"><i style={{ width: `${Math.min(100, (w.long / w.target.long) * 100)}%` }} /></div></div>
        </div>
        <p class="muted small">{w.short >= w.target.short && w.long >= w.target.long ? "这周排够了。" : `还差短文 ${Math.max(0, w.target.short - w.short)} 篇、长文 ${Math.max(0, w.target.long - w.long)} 篇。到「稿件 → 日历」把待发的拖上去。`}</p>
      </div>
      <div class="tablewrap"><table>
        <thead><tr><th>成员</th>{cols.map((s) => <th key={s}>{s}</th>)}<th>等他审</th><th /></tr></thead>
        <tbody>{d.members.map((m) => <tr key={m.id}>
          <td><span class="who-sm"><Avatar m={m} />{m.name}</span> <span class="muted small">{m.role === "leader" ? "负责人" : "作者"}</span></td>
          {cols.map((s) => <td key={s}>{m.count[s] ? <span class={`tag tag-${STATUS_TONE[s]}`}>{m.count[s]}</span> : <span class="muted">0</span>}</td>)}
          <td>{m.reviewing || <span class="muted">0</span>}</td>
          <td>{b.me.role === "leader" && <a onClick={() => setModal({ m })}>改</a>}</td>
        </tr>)}</tbody>
      </table></div>
      <section><h3>等审的稿件 <span class="muted">{d.review.length}</span></h3>{d.review.length ? d.review.map((a) => <ArticleRow key={a.dir} a={a} showWriter />) : <Empty>没有等审的稿件</Empty>}</section>
      {modal && <MemberModal m={modal.m} onClose={(changed) => { setModal(null); if (changed) reload(); }} />}
    </div>
  );
}
