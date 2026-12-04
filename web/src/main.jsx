import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import "./styles.css";
import { connectEvents, useStore, route, go, post, get, fail, toast, onMeChange, version, viewer, openFile, onArticleOpened, openArticle } from "./api";
import { FileEditor } from "./editor";
import { Modal } from "./ui";
import { boot, loadBoot } from "./state";
import { Toasts, Avatar, Menu, Btn, cx } from "./ui";
import { AgentDock } from "./chat";
import { Home } from "./pages/home";
import { Topics } from "./pages/topics";
import { Articles } from "./pages/articles";
import { Library } from "./pages/library";
import { TeamPage } from "./pages/team";
import { Settings } from "./pages/settings";
import { Workspace } from "./pages/workspace";
import { QUICK } from "./quick";
import { AccountForm, CliCheck, StyleBox } from "./pages/account-form";

const TABS = [["home", "工作台"], ["topics", "选题"], ["articles", "稿件"], ["library", "资料"]];

function Setup({ b }) {
  const [name, setName] = useState("");
  if (b.needsSetup) return (
    <div class="setup">
      <h1>内容工作台</h1>
      <p class="muted">第一次打开，三步：留名字 → 看本机的 AI 命令行 → 建第一个公众号账号。你是负责人，之后可以在「团队」页加同事。</p>
      <input class="input" placeholder="你的名字" value={name} onInput={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && post("/api/setup", { name }).then(loadBoot).catch(fail)} autoFocus />
      <Btn kind="pri" disabled={!name.trim()} onClick={() => post("/api/setup", { name }).then(loadBoot).catch(fail)}>开始</Btn>
      <p class="muted small">写作库：{b.vault}</p>
    </div>
  );
  return (
    <div class="setup">
      <h1>你是谁？</h1>
      <p class="muted">这台电脑上的工作台用谁的身份。</p>
      <div class="col gap8">{b.team.map((m) => <Btn key={m.id} onClick={() => post("/api/me", { id: m.id }).then(loadBoot).catch(fail)}><Avatar m={m} /> {m.name}（{m.role === "leader" ? "负责人" : "作者"}）</Btn>)}</div>
    </div>
  );
}

// 首次启动第 2、3、4 步：看本机命令行、建第一个账号、喂文章蒸馏人设（负责人才看到，可以跳过）
function FirstAccount({ onSkip }) {
  const [acc, setAcc] = useState(null);
  const created = (r) => get("/api/settings").then((d) => setAcc(d.accounts.find((a) => a.id === r.id) || { id: r.id, name: r.id, refs: 0 })).catch(fail);
  if (acc) return (
    <div class="setup" style={{ maxWidth: 620 }}>
      <h1>先让它学会你的风格</h1>
      <div class="card">
        <StyleBox acc={acc} intro="建议先把你之前写过的一批文章扔进来，或者放几篇你喜欢的作者的文章，蒸馏成这个号的人设和风格指南。之后写作 Agent 写出来的东西会更像你。" />
      </div>
      <div class="row gap8"><Btn kind="pri" onClick={() => loadBoot()}>好了，开始用</Btn><a class="small muted" onClick={() => loadBoot()}>以后再说（在「设置 → 账号」里随时可以放）</a></div>
    </div>
  );
  return (
    <div class="setup" style={{ maxWidth: 620 }}>
      <h1>建第一个公众号账号</h1>
      <div class="card"><h4>本机的 AI 命令行</h4><CliCheck /></div>
      <div class="card">
        <h4>账号</h4>
        <p class="muted small">一个公众号一个账号。建好后会生成这个号的文件夹（人格、风格指南、稿件都在里面），之后可以在「设置 → 账号」里改、再加。</p>
        <AccountForm submitLabel="建好，下一步" onDone={created} />
      </div>
      <a class="small muted" onClick={onSkip}>先跳过，进去看看</a>
    </div>
  );
}

// 任何地方点开的文件：Markdown 照 Obsidian 渲染，HTML 渲染预览，图片直接看
function FileViewerHost() {
  const v = useStore(viewer);
  if (!v) return null;
  return (
    <Modal title={v.path.split("/").pop()} wide onClose={() => openFile(null)}>
      <div class="viewer-body"><FileEditor path={v.path} actions={<a class="small" onClick={() => post("/api/reveal", { path: v.path }).catch(fail)}>在访达中显示</a>} /></div>
    </Modal>
  );
}

function App() {
  const b = useStore(boot);
  const r = useStore(route);
  const [err, setErr] = useState(null);
  const [skipAccount, setSkipAccount] = useState(() => sessionStorage.getItem("cw-skip-account") === "1");
  useEffect(() => { connectEvents(); loadBoot().catch(setErr); return onMeChange(() => loadBoot().then(() => version.set((n) => n + 1)).catch(() => {})); }, []);
  // 首页对话里立了项：左边直接打开这篇，接着在稿件里聊
  useEffect(() => onArticleOpened((d) => { if (route.get().page !== "a") { toast("立好了，打开这篇稿件，接着在这里聊"); openArticle(d.dir); } }), []);
  if (err) return <div class="setup"><h1>连不上本机服务</h1><p class="muted">{err.message}</p><p class="muted small">确认工作台服务在运行，然后刷新。</p></div>;
  if (!b) return <div class="setup muted">加载中…</div>;
  if (b.needsSetup || b.needsMe) return <Setup b={b} />;
  if (b.needsAccount && b.me?.role === "leader" && !skipAccount) return <FirstAccount onSkip={() => { sessionStorage.setItem("cw-skip-account", "1"); setSkipAccount(true); }} />;
  const me = b.me;
  const isWs = r.page === "a";
  const tabs = me.role === "leader" ? [...TABS, ["team", "团队"]] : TABS;
  const page = { home: <Home />, topics: <Topics />, articles: <Articles />, library: <Library />, team: <TeamPage />, settings: <Settings />, a: <Workspace dir={r.parts[0]} stage={r.parts[1]} /> }[r.page] || <Home />;
  return (
    <div class={cx("app", isWs && "is-ws")}>
      <header class="top">
        <a class="logo" href="#/home"><i />内容工作台</a>
        <nav class="tabs">{tabs.map(([id, label]) => <a key={id} href={`#/${id}`} class={cx("tab", (r.page === id || (isWs && id === "articles")) && "on")}>{label}</a>)}</nav>
        <span class="grow" />
        <span class="tag tag-sage" title="模型在这台电脑上跑">本机 Agent 在线</span>
        <Menu align="right" button={<button class="who"><Avatar m={me} />{me.name}</button>} items={[
          { head: `${me.name} · ${me.role === "leader" ? "负责人" : "作者"}` },
          { label: "设置", onClick: () => go("settings") },
          "-", { head: "切换身份（本机测试协作用）" },
          ...b.team.filter((m) => m.id !== me.id).map((m) => ({ label: `${m.name}（${m.role === "leader" ? "负责人" : "作者"}）`, onClick: () => post("/api/me", { id: m.id }).then(loadBoot).then(() => toast(`现在是 ${m.name}`)).catch(fail) })),
        ]} />
        <a class="iconbtn" href="#/settings" title="设置">⚙</a>
      </header>
      <div class="body">
        <main class="main">{page}</main>
        {!isWs && r.page !== "settings" && <AgentDock quick={QUICK[r.page] || QUICK.home} />}
      </div>
      <FileViewerHost />
      <Toasts />
    </div>
  );
}

render(<App />, document.getElementById("app"));
