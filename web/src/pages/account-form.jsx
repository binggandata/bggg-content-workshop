// 新建 / 修改公众号账号的表单，首次启动向导和「设置 → 账号」共用
import { useState, useEffect } from "preact/hooks";
import { post, get, fail, toast } from "../api";
import { Btn, Field, Tag, Seg } from "../ui";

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
          <p class="muted small">凭证只存在这台电脑的工作台数据目录（secrets/wechat.env），不进写作库，也不会提交到 git。在「设置 → 我」里启用了发布中转的话，AppID 和 AppSecret 不用填。</p>
        </div>
      </details>
      <div class="row gap8">
        <Btn kind="pri" disabled={busy || !f.name.trim() || (!editing && !idOk)} onClick={submit}>{busy ? "保存中…" : submitLabel || (editing ? "保存" : "建账号")}</Btn>
        {onCancel && <Btn onClick={onCancel}>取消</Btn>}
      </div>
    </div>
  );
}

// 蒸馏人设：放自己写过的文章、喜欢的作者的文章（上传或粘贴），一键生成风格指南
export function StyleBox({ acc, onChange, intro }) {
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState("own");
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [distill, setDistill] = useState(true);
  const links = [...new Set(text.match(/https?:\/\/[^\s<>"'）)」』，。；]+/g) || [])];
  const [m, setM] = useState(acc.materials || { own: acc.refs || 0, inspiration: 0, authors: [] });
  const save = (files) => {
    if (kind === "inspiration" && !author.trim()) return toast("先写上作者名，同一个作者的文章放在一起", "err");
    setBusy(true);
    return Promise.all((files || []).map((x) => x.text().then((content) => ({ name: x.name, content }))))
      .then((list) => post("/api/account/reference", { account: acc.id, kind, author, files: list, text: files ? "" : text }))
      .then((r) => { toast(`放好了 ${r.saved.length} 篇`); setM({ own: r.own, inspiration: r.inspiration, authors: r.authors }); if (!files) setText(""); onChange?.(); })
      .catch(fail).finally(() => setBusy(false));
  };
  const upload = (fl) => { const list = [...(fl || [])].filter((x) => /\.(md|txt|html?)$/i.test(x.name)); if (!list.length) return toast("只收 .md、.txt、.html 文件", "err"); save(list); };
  const fetchLinks = () => {
    if (kind === "inspiration" && !author.trim()) return toast("先写上作者名，同一个作者的文章放在一起", "err");
    setBusy(true);
    post("/api/account/links", { account: acc.id, kind, author, text, distill })
      .then((r) => { toast(`${r.links} 个链接交给 Agent 在后台抓了${distill ? "，抓完接着蒸馏" : ""}。进度看 ${r.queue}`); setText(""); onChange?.(); })
      .catch(fail).finally(() => setBusy(false));
  };
  const gen = () => post("/api/account/style", { account: acc.id }).then(() => toast("在后台蒸馏了，几分钟后回来看 _style-guide.md 和 CLAUDE.md")).catch(fail);
  const total = m.own + m.inspiration;
  return (
    <div class="stack gap8">
      {intro && <p class="small">{intro}</p>}
      <div class="row gap8 wrap small">
        <span>风格指南：{acc.styleReady ? <Tag tone="sage">已生成</Tag> : <Tag>还没生成</Tag>}</span>
        <span class="muted">我写过的 {m.own} 篇 · 喜欢的作者 {m.inspiration} 篇{m.authors?.length ? `（${m.authors.map((a) => a.name).join("、")}）` : ""}</span>
      </div>
      <Seg value={kind} onChange={setKind} options={[["own", "我写过的文章"], ["inspiration", "喜欢的作者的文章"]]} />
      <p class="muted small">{kind === "own" ? "定这个号的口吻：人设、语气、用词都以它为准。越多越准，最好 10 篇以上。" : "只学写法：结构、开头、节奏、标题。不会照搬原文，也不会让这个号冒充他说话。文章只存在你自己的写作库里。"}</p>
      {kind === "inspiration" && <input class="input input-sm" placeholder="作者名（同一个作者的放一起）" value={author} onInput={(e) => setAuthor(e.target.value)} />}
      <label class="small"><input type="file" multiple accept=".md,.txt,.html,.htm" disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} /> 选文件（可以一次选很多篇）</label>
      <textarea class="input" rows={4} placeholder="粘贴一篇文章，或者一批链接（公众号、小红书、知乎、网页都行，一行一个）" value={text} onInput={(e) => setText(e.target.value)} />
      <div class="row gap8 wrap">
        {links.length ? <>
          <Btn small kind="pri" disabled={busy} onClick={fetchLinks}>抓取这 {links.length} 个链接</Btn>
          <label class="small"><input type="checkbox" checked={distill} onChange={(e) => setDistill(e.target.checked)} /> 抓完直接蒸馏</label>
        </> : <Btn small disabled={busy || !text.trim()} onClick={() => save(null)}>存这篇</Btn>}
        <Btn small kind="pri" disabled={!total} onClick={gen}>{acc.styleReady ? "重新蒸馏风格指南" : "蒸馏成人设和风格指南"}</Btn>
        {!total && <span class="muted small">两样都没有的话，先在 01_Accounts/{acc.id}/CLAUDE.md 里写清人格和语气。</span>}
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
