// 新建 / 修改公众号账号的表单，首次启动向导和「设置 → 账号」共用
import { useState, useEffect } from "preact/hooks";
import { post, get, fail, toast } from "../api";
import { Btn, Field, Tag } from "../ui";

const join = (v) => (Array.isArray(v) ? v.join("、") : v || "");
const checkWords = (checks, k) => join((checks || []).flatMap((c) => c[k] || []));

export function AccountForm({ acc, onDone, onCancel, submitLabel }) {
  const editing = !!acc;
  const [f, setF] = useState(() => ({
    id: acc?.id || "", name: acc?.name || "", audience: acc?.audience || "", positioning: acc?.positioning || "",
    aliases: join(acc?.aliases), forbid: checkWords(acc?.checks, "forbid"), require: checkWords(acc?.checks, "require"),
    wechat_author: acc?.wechatAuthor || "", app_id: acc?.wechatAppId || "", app_secret: "",
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const idOk = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/.test(f.id);
  const submit = () => {
    setBusy(true);
    const body = { ...f };
    if (!body.app_secret) delete body.app_secret;
    if (editing && body.app_id === (acc.wechatAppId || "")) delete body.app_id;
    post(editing ? "/api/account/update" : "/api/account/create", body)
      .then((r) => { toast(editing ? "改好了" : `建好了：01_Accounts/${f.id}/`); onDone?.(r); })
      .catch(fail).finally(() => setBusy(false));
  };
  return (
    <div class="stack gap8">
      <div class="row gap12 wrap">
        <Field label="账号名称" hint="公众号的名字，比如「XX 实验室」"><input class="input" value={f.name} onInput={set("name")} autoFocus /></Field>
        <Field label="文件夹名" hint={editing ? "建好后不能改" : "英文字母开头，比如 TechLab"}>
          <input class="input" value={f.id} disabled={editing} onInput={set("id")} style={!editing && f.id && !idOk ? { borderColor: "var(--rose, #c55)" } : null} />
        </Field>
      </div>
      <Field label="定位" hint="这个号写什么、和别的号有什么不同"><input class="input" value={f.positioning} onInput={set("positioning")} /></Field>
      <Field label="写给谁"><input class="input" value={f.audience} onInput={set("audience")} /></Field>
      <Field label="平时怎么叫它" hint="用顿号隔开，首页说「发 XX」时能认出这个号"><input class="input" value={f.aliases} onInput={set("aliases")} /></Field>
      <div class="row gap12 wrap">
        <Field label="不提的词" hint="提交前检查：正文提到就提醒"><input class="input" value={f.forbid} onInput={set("forbid")} /></Field>
        <Field label="必须提的词" hint="提交前检查：一个都没提到就提醒"><input class="input" value={f.require} onInput={set("require")} /></Field>
      </div>
      <details>
        <summary class="small">公众号后台（同步草稿箱用，可以以后再填）</summary>
        <div class="stack gap8" style={{ marginTop: 8 }}>
          <Field label="作者名" hint="发布时显示的作者"><input class="input" value={f.wechat_author} onInput={set("wechat_author")} /></Field>
          <div class="row gap12 wrap">
            <Field label="AppID"><input class="input" value={f.app_id} onInput={set("app_id")} /></Field>
            <Field label="AppSecret" hint={acc?.wechatReady ? "已填过，留空就不改" : "公众号后台 → 设置与开发 → 基本配置"}><input class="input" type="password" autoComplete="off" value={f.app_secret} onInput={set("app_secret")} /></Field>
          </div>
          <p class="muted small">凭证只存在这台电脑的工作台数据目录（secrets/wechat.env），不进写作库，也不会提交到 git。</p>
        </div>
      </details>
      <div class="row gap8">
        <Btn kind="pri" disabled={busy || !f.name.trim() || (!editing && !idOk)} onClick={submit}>{busy ? "保存中…" : submitLabel || (editing ? "保存" : "建账号")}</Btn>
        {onCancel && <Btn onClick={onCancel}>取消</Btn>}
      </div>
    </div>
  );
}

// 历史文章 + 生成风格指南
export function StyleBox({ acc, onChange }) {
  const [busy, setBusy] = useState(false);
  const upload = (files) => {
    const list = [...(files || [])].filter((x) => /\.(md|txt|html?)$/i.test(x.name));
    if (!list.length) return toast("只收 .md、.txt、.html 文件", "err");
    setBusy(true);
    Promise.all(list.map((x) => x.text().then((content) => ({ name: x.name, content }))))
      .then((files) => post("/api/account/reference", { account: acc.id, files }))
      .then((r) => { toast(`放好了 ${r.saved.length} 篇，现在一共 ${r.refs} 篇`); onChange?.(); })
      .catch(fail).finally(() => setBusy(false));
  };
  const gen = () => post("/api/account/style", { account: acc.id }).then(() => toast("在后台生成了，几分钟后回来看 _style-guide.md")).catch(fail);
  return (
    <div class="stack gap8">
      <div class="row gap8 wrap">
        <span class="small">风格指南：{acc.styleReady ? <Tag tone="sage">已生成</Tag> : <Tag>还没生成</Tag>}</span>
        <span class="small muted">历史文章 {acc.refs} 篇</span>
      </div>
      <label class="small"><input type="file" multiple accept=".md,.txt,.html,.htm" disabled={busy} onChange={(e) => upload(e.target.files)} /> 放几篇这个号的历史文章（越多越准，至少 3 篇）</label>
      <div class="row gap8">
        <Btn small disabled={!acc.refs} onClick={gen}>{acc.styleReady ? "重新生成风格指南" : "生成风格指南"}</Btn>
        {!acc.refs && <span class="muted small">新号没有历史文章：先在 01_Accounts/{acc.id}/CLAUDE.md 里把人格和语气写清楚，写过几篇再生成。</span>}
      </div>
    </div>
  );
}

// 本机装了哪些命令行
export function CliCheck() {
  const [d, setD] = useState(null);
  useEffect(() => { get("/api/setup/clis").then(setD).catch(fail); }, []);
  if (!d) return <p class="muted small">正在看这台电脑上装了哪些 AI 命令行…</p>;
  const any = d.items.some((x) => x.found);
  return (
    <div class="stack gap4">
      {d.items.map((x) => <div key={x.key} class="row gap8 small">
        {x.found ? <Tag tone="sage">已装</Tag> : <Tag>没找到</Tag>}<b>{x.label}</b><span class="muted">{x.version || (x.found ? x.bin : "")}</span>
      </div>)}
      {!any && <p class="small" style={{ color: "var(--rose, #c55)" }}>一个都没找到。写作 Agent 要靠至少一个：装好 Claude Code、Codex 或 Antigravity 并登录，再刷新这一页。装在特别的位置的话，在「设置 → 我 → 本机命令行」里填路径。</p>}
      {any && <p class="muted small">用哪个模型可以之后在「设置 → 技能与模型」里改。没装的那几家，用到它们的模块会自动换成装了的。</p>}
    </div>
  );
}
