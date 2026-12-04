// 设置：作者只改「我是谁」和本机命令行；技能与模型、账号排版、写作规则只有负责人能改
import { useState } from "preact/hooks";
import { useData, useStore, post, fail, toast } from "../api";
import { boot, loadBoot } from "../state";
import { Btn, Field, Avatar, Seg, Tag, Empty, Modal } from "../ui";
import { AccountForm, StyleBox, CliCheck } from "./account-form";
import { SkillHub } from "./skill-hub";

function Modules({ d, leader, reload }) {
  const set = (id, patch) => post("/api/settings/module", { id, patch }).then(() => { toast("改好了，全团队生效"); reload(); }).catch(fail);
  return (
    <div class="tablewrap"><table>
      <thead><tr><th>阶段</th><th>做什么</th><th>技能（skill）</th><th>模型</th></tr></thead>
      <tbody>{d.modules.map((m) => <tr key={m.id}>
        <td class="muted small">{m.stage}</td>
        <td><b>{m.name}</b><div class="muted small clamp2" title={m.task}>{m.task}</div></td>
        <td>{leader ? <select class="input input-sm" value={m.skill} onChange={(e) => set(m.id, { skill: e.target.value })}>
          <option value="">不用 skill，按任务说明做</option>
          {m.skill && !d.skills.includes(m.skill) && <option value={m.skill}>{m.skill}</option>}
          {d.skills.map((s) => <option key={s} value={s}>{s}</option>)}
        </select> : <code class="small">{m.skill || "无"}</code>}</td>
        <td>{leader ? <select class="input input-sm" value={`${m.provider}/${m.model}`} onChange={(e) => { const [provider, ...rest] = e.target.value.split("/"); set(m.id, { provider, model: rest.join("/") }); }}>
          <option value="none/">人 / 脚本</option>
          {!d.models.some((x) => x.key === `${m.provider}/${m.model}`) && m.provider !== "none" && <option value={`${m.provider}/${m.model}`}>{m.provider}/{m.model}（实时清单里没有，可能已下线）</option>}
          {d.models.map((x) => <option key={x.key} value={x.key}>{x.providerLabel} · {x.name}</option>)}
        </select> : <span class="small">{m.provider}/{m.model}</span>}</td>
      </tr>)}</tbody>
    </table></div>
  );
}

function Accounts({ d, leader, reload }) {
  const [edit, setEdit] = useState(null); // null 不显示，"new" 新建，或者账号对象
  return <>
    {leader && <div class="row gap8"><Btn kind="pri" onClick={() => setEdit("new")}>新建账号</Btn><span class="muted small">一个公众号一个账号，建好会在 01_Accounts/ 下生成它的文件夹。</span></div>}
    {!d.accounts.length && <Empty>还没有账号。</Empty>}
    {edit && <Modal title={edit === "new" ? "新建账号" : `改账号：${edit.name}`} onClose={() => setEdit(null)}>
      <AccountForm acc={edit === "new" ? null : edit} onDone={() => { setEdit(null); reload(); }} onCancel={() => setEdit(null)} />
    </Modal>}
    {d.accounts.map((a) => <AccountCard key={a.id} a={a} d={d} leader={leader} reload={reload} onEdit={() => setEdit(a)} />)}
  </>;
}

function AccountCard({ a, d, leader, reload, onEdit }) {
  return (
    <div class="card">
      <div class="row gap8"><b>{a.name}</b><span class="muted small">{a.id}</span>{a.wechatReady ? <Tag tone="sage">公众号已连</Tag> : <Tag>公众号没连</Tag>}{leader && <a class="small" onClick={onEdit}>改</a>}</div>
      {(a.positioning || a.audience) && <p class="small muted">{[a.positioning, a.audience && `写给${a.audience}`].filter(Boolean).join(" · ")}</p>}
      {a.checks?.length > 0 && <p class="small">提交前检查：{a.checks.map((c) => c.label).join("；")}</p>}
      {leader && <div style={{ marginTop: 8 }}><StyleBox acc={a} onChange={reload} /></div>}
      <div class="row gap12" style={{ marginTop: 8 }}>
        <Field label="排版 skill"><select class="input input-sm" disabled={!leader} value={a.layout?.skill || ""} onChange={(e) => post("/api/settings/layout", { account: a.id, skill: e.target.value, theme: a.layout?.theme || "" }).then(reload).catch(fail)}>{[...new Set([a.layout?.skill, ...d.layoutSkills].filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="主题"><input class="input input-sm" disabled={!leader} defaultValue={a.layout?.theme || ""} onBlur={(e) => e.target.value !== (a.layout?.theme || "") && post("/api/settings/layout", { account: a.id, skill: a.layout?.skill, theme: e.target.value }).then(reload).catch(fail)} /></Field>
      </div>
      <h4>写作规则 <span class="muted small">{a.rules.length} 条生效</span></h4>
      {a.rules.length ? <ul class="rules">{a.rules.map((r) => <li key={r}>{r}{leader && <a class="small" onClick={() => post("/api/rules", { account: a.id, action: "remove", rule: r }).then(reload).catch(fail)}> 删</a>}</li>)}</ul> : <p class="muted small">还没有规则。Agent 从审稿意见和改稿里提的规则会先进下面的收件箱。</p>}
      {a.inbox.length > 0 && <>
        <h4>待确认的提案 <span class="muted small">{a.inbox.length}</span></h4>
        {a.inbox.map((it) => <div key={it.raw} class="proposal">
          <div>{it.rule}</div><div class="muted small">{it.evidence}{it.source ? ` · ${it.source}` : ""}</div>
          {leader && <div class="row gap8"><Btn small kind="pri" onClick={() => post("/api/rules", { account: a.id, action: "accept", raw: it.raw }).then(reload).catch(fail)}>确认生效</Btn><Btn small onClick={() => post("/api/rules", { account: a.id, action: "drop", raw: it.raw }).then(reload).catch(fail)}>不要</Btn></div>}
        </div>)}
      </>}
    </div>
  );
}

// 发布中转：同步草稿走一台固定 IP 的服务器，本机不用 AppSecret，也不用把自己的 IP 加进公众号白名单
function RelayCard({ d, reload }) {
  const r = d.relay || {};
  const [url, setUrl] = useState(r.url || "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const dirty = url.trim().replace(/\/+$/, "") !== (r.url || "") || !!token;
  const save = () => { setBusy(true); post("/api/settings/relay", { url, token }).then(() => { toast(url.trim() ? "存好了" : "已关掉中转，改回本机直连"); setToken(""); setRes(null); reload(); }).catch(fail).finally(() => setBusy(false)); };
  const test = () => { setBusy(true); setRes(null); post("/api/settings/relay/test", {}).then(setRes).catch(fail).finally(() => setBusy(false)); };
  return (
    <div class="card">
      <h4>公众号发布中转 {r.ready ? <Tag tone="sage">已启用</Tag> : <Tag>没启用</Tag>}</h4>
      <p class="muted small">填了以后「同步公众号」会把文章和图片交给中转服务器，由它建草稿。这台电脑不用填 AppSecret，换网络、换 IP 也不影响。地址和令牌找负责人要。</p>
      <div class="row gap12 wrap">
        <Field label="中转地址"><input class="input input-sm" placeholder="https://…" value={url} onInput={(e) => setUrl(e.target.value)} /></Field>
        <Field label="令牌" hint={r.hasToken ? "已填过，留空就不改" : "cwr_ 开头"}><input class="input input-sm" type="password" autoComplete="off" value={token} onInput={(e) => setToken(e.target.value)} /></Field>
      </div>
      <div class="row gap8">
        <Btn small kind="pri" disabled={busy || !dirty || (!!url.trim() && !r.hasToken && !token)} onClick={save}>保存</Btn>
        <Btn small disabled={busy || !r.ready || dirty} onClick={test}>{busy ? "检查中…" : "测试连接"}</Btn>
        {r.ready && <a class="small" onClick={() => { setUrl(""); setToken(""); }}>清空（改回直连）</a>}
      </div>
      {res && (res.ok ? <div class="stack gap4 small" style={{ marginTop: 8 }}>
        <div>令牌对得上：<b>{res.user}</b>，能发 {res.accounts.length} 个号</div>
        {res.accounts.map((a) => <div key={a.alias} class="row gap8">{a.ok ? <Tag tone="sage">通</Tag> : <Tag>不通</Tag>}<b>{a.name}</b><span class="muted">{a.alias}</span>{a.error && <span class="muted">{a.error}</span>}</div>)}
        {res.missing?.length > 0 && <div class="muted">这几个号中转上没有或你没权限，同步时会失败：{res.missing.map((m) => `${m.name}（${m.alias}）`).join("、")}</div>}
      </div> : <p class="small" style={{ color: "var(--rose, #c55)", marginTop: 8 }}>{res.error}</p>)}
    </div>
  );
}

export function Settings() {
  const b = useStore(boot);
  const [d, reload] = useData("/api/settings");
  const [tab, setTab] = useState("me");
  const leader = b.me.role === "leader";
  const [cli, setCli] = useState(null);
  if (!d) return <div class="page muted">加载…</div>;
  const c = cli || d.cli;
  return (
    <div class="page">
      <div class="page-head"><h2>设置</h2><Seg value={tab} onChange={setTab} options={[["me", "我"], ["skills", "技能与模型"], ["hub", "技能库"], ["accounts", "账号"], ["ai", "团队说明"]]} /></div>
      {tab === "me" && <>
        <div class="card">
          <h4>我是谁</h4>
          <div class="row gap8 wrap">{b.team.map((m) => <Btn key={m.id} kind={m.id === b.me.id ? "pri" : ""} onClick={() => post("/api/me", { id: m.id }).then(loadBoot).catch(fail)}><Avatar m={m} /> {m.name}</Btn>)}</div>
          <p class="muted small">本机版所有人共用这台电脑上的写作库，切换身份可以看到作者和负责人各自的视图。</p>
        </div>
        <div class="card">
          <h4>本机命令行</h4>
          <CliCheck />
          <p class="muted small">模型在这台电脑上跑。自动找到的就不用改；装在特别的位置就写完整路径。</p>
          {[["claude", "Claude Code"], ["antigravity", "Gemini（agy）"], ["codex", "Codex"]].map(([k, l]) => <Field key={k} label={l}><input class="input input-sm" value={c[k] || ""} onInput={(e) => setCli({ ...c, [k]: e.target.value })} /></Field>)}
          <Btn small kind="pri" disabled={!cli} onClick={() => post("/api/settings/cli", { cli: c }).then(() => { toast("存好了"); setCli(null); reload(); }).catch(fail)}>保存</Btn>
        </div>
        <RelayCard d={d} reload={reload} />
        <div class="card"><h4>关于</h4><p class="small">写作库：<code>{d.vault}</code></p><p class="small">本机设置：<code>{d.dataDir}/local.json</code></p></div>
      </>}
      {tab === "skills" && <>
        <p class="muted small">每个阶段背后是哪个 skill、用哪个模型。负责人改一次全团队生效；作者的输入框上只显示「自动」。写和审尽量用不同模型。{leader ? "" : "（只有负责人能改）"}</p>
        <Modules d={d} leader={leader} reload={reload} />
        <div class="card">
          <h4>对话默认</h4>
          <div class="row gap12">
            <Field label="默认模型"><select class="input input-sm" disabled={!leader} value={d.ai.default.model} onChange={(e) => post("/api/settings/ai", { default: { model: e.target.value } }).then(reload).catch(fail)}>{d.models.map((x) => <option key={x.key} value={x.key}>{x.providerLabel} · {x.name}</option>)}</select></Field>
            <Field label="推理强度"><select class="input input-sm" disabled={!leader} value={d.ai.default.effort} onChange={(e) => post("/api/settings/ai", { default: { effort: e.target.value } }).then(reload).catch(fail)}>{Object.entries(d.efforts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="权限"><select class="input input-sm" disabled={!leader} value={d.ai.default.permission} onChange={(e) => post("/api/settings/ai", { default: { permission: e.target.value } }).then(reload).catch(fail)}>{Object.entries(d.permissions).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          </div>
        </div>
      </>}
      {tab === "hub" && <SkillHub leader={leader} />}
      {tab === "accounts" && <Accounts d={d} leader={leader} reload={reload} />}
      {tab === "ai" && <div class="card">
        <h4>团队说明</h4>
        <p class="muted small">每次对话都会带上，适合写全团队都要遵守、又不在 CLAUDE.md 里的约定。</p>
        <textarea class="input" rows={10} disabled={!leader} defaultValue={d.ai.instructions} onBlur={(e) => e.target.value !== d.ai.instructions && post("/api/settings/ai", { instructions: e.target.value }).then(() => { toast("存好了"); reload(); }).catch(fail)} />
      </div>}
    </div>
  );
}
