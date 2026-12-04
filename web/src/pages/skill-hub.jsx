// 设置 → 技能库：本机装了哪些 skill（扫描），「awesome 内容创作」精选目录按需安装，检查更新
import { useState, useMemo, useEffect } from "preact/hooks";
import { useData, post, fail, toast } from "../api";
import { Btn, Tag, Modal, Seg, Empty, Field } from "../ui";

const ORIGIN = { bundled: ["内置", "sage"], catalog: ["技能库装的", "sky"], git: ["自己 clone 的", "gold"], local: ["自己放的", ""] };
const CLI = { claude: "Claude", codex: "Codex", antigravity: "Antigravity" };
const LIC_TONE = { permissive: "sage", copyleft: "gold", noncommercial: "rose", custom: "rose", none: "rose" };
const RISK = {
  "persona-real-person": "蒸馏真人风格（注意肖像和版权）",
  "auto-publish": "自动发布（有封号风险）",
  "detector-score": "以检测器分数为目标",
  "unverified-stars": "星数存疑",
  promo: "README 带推广",
  "copyright-source": "基于版权作品",
};
const ghUrl = (repo) => `https://github.com/${repo}`;

export function SkillHub({ leader }) {
  const [d, reload] = useData("/api/skills/hub");
  const [tab, setTab] = useState("local");
  const [installing, setInstalling] = useState(null); // { repo, item }
  if (!d) return <p class="muted">正在扫描本机的 skill…</p>;
  return (
    <div class="stack gap12">
      <div class="row gap8 wrap">
        <Seg value={tab} onChange={setTab} options={[["local", `本机已装 ${d.local.length}`], ["catalog", `精选库 ${d.catalog.items.length}`]]} />
        <span class="muted small">精选库只放链接，要用哪个点安装，才会从 GitHub 下载到这台电脑。</span>
      </div>
      {tab === "local" ? <LocalSkills d={d} leader={leader} reload={reload} /> : <Catalog d={d} leader={leader} reload={reload} onInstall={(repo, item) => setInstalling({ repo, item })} />}
      {installing && <InstallDialog repo={installing.repo} item={installing.item} kinds={d.catalog.licenseKinds} onClose={() => setInstalling(null)} onDone={() => { setInstalling(null); reload(); setTab("local"); }} />}
    </div>
  );
}

function LocalSkills({ d, leader, reload }) {
  const [upd, setUpd] = useState(null); // name → 检查结果
  const [busy, setBusy] = useState("");
  const [cmp, setCmp] = useState({});
  const [filter, setFilter] = useState("all");
  const check = () => { setBusy("check"); post("/api/skills/check", {}).then((r) => { const m = {}; for (const x of r.items) m[x.name] = x; setUpd(m); const n = r.items.filter((x) => x.updatable).length; toast(n ? `${n} 个有新版本` : "都是最新的"); }).catch(fail).finally(() => setBusy("")); };
  const update = (name) => { setBusy(name); post("/api/skills/update", { name }).then(() => { toast(`${name} 更新好了`); setUpd((u) => ({ ...u, [name]: { ...u?.[name], updatable: false } })); reload(); }).catch(fail).finally(() => setBusy("")); };
  const remove = (name) => { if (!confirm(`卸载 ${name}？文件会挪进工作台数据目录的 trash/，不会真删。`)) return; post("/api/skills/remove", { name }).then(() => { toast("卸载了"); reload(); }).catch(fail); };
  const compare = (name) => { setBusy(name); post("/api/skills/compare", { name }).then((r) => setCmp((c) => ({ ...c, [name]: r }))).catch(fail).finally(() => setBusy("")); };
  const list = d.local.filter((s) => filter === "all" || s.origin === filter);
  const counts = d.local.reduce((m, s) => ({ ...m, [s.origin]: (m[s.origin] || 0) + 1 }), {});
  return (
    <div class="stack gap8">
      <div class="row gap8 wrap">
        <Seg value={filter} onChange={setFilter} options={[["all", "全部"], ...Object.entries(ORIGIN).filter(([k]) => counts[k]).map(([k, [l]]) => [k, `${l} ${counts[k]}`])]} />
        {d.managed.length > 0 && <Btn small disabled={busy === "check"} onClick={check}>{busy === "check" ? "检查中…" : "检查技能库装的有没有更新"}</Btn>}
      </div>
      {!list.length && <Empty>这一类没有。</Empty>}
      <div class="tablewrap"><table>
        <thead><tr><th>skill</th><th>来源</th><th>谁能用</th><th></th></tr></thead>
        <tbody>{list.map((s) => {
          const u = upd?.[s.name], c = cmp[s.name];
          return <tr key={s.name}>
            <td><b>{s.name}</b><div class="muted small clamp2" title={s.description}>{s.description}</div>
              {c && <div class="small">{!c.found ? "上游仓库里没找到同名的" : c.same ? `和上游一样，是最新的${c.extra.length ? `（本机多了 ${c.extra.length} 个上游没有的文件）` : ""}` : `和上游不一样：改了 ${c.changed.length} 个、少了 ${c.missing.length} 个、多了 ${c.extra.length} 个文件`}</div>}
            </td>
            <td><Tag tone={ORIGIN[s.origin][1]}>{ORIGIN[s.origin][0]}</Tag>
              {s.catalogRepo && <div class="small"><a href={ghUrl(s.catalogRepo)} target="_blank" rel="noreferrer">{s.catalogRepo}</a></div>}
              <div class="muted small" title={s.places.join("\n")}>{s.scopes.includes("vault") ? "这个写作库" : "全局"}</div>
            </td>
            <td class="small">{s.visibleTo.map((v) => CLI[v] || v).join("、")}</td>
            <td class="small" style={{ whiteSpace: "nowrap" }}>
              {s.origin === "catalog" && leader && u?.updatable && <Btn small kind="pri" disabled={busy === s.name} onClick={() => update(s.name)}>更新</Btn>}
              {s.origin === "catalog" && u && !u.updatable && !u.error && <span class="muted">最新</span>}
              {u?.error && <span class="muted" title={u.error}>检查失败</span>}
              {s.origin === "catalog" && leader && <a class="small" onClick={() => remove(s.name)}> 卸载</a>}
              {(s.origin === "local" || s.origin === "git") && s.catalogRepo && <a onClick={() => busy !== s.name && compare(s.name)}>{busy === s.name ? "对比中…" : "和上游对比"}</a>}
            </td>
          </tr>;
        })}</tbody>
      </table></div>
      <p class="muted small">扫描的位置：写作库的 .claude/skills、.agents/skills，以及用户目录的 ~/.claude/skills、~/.agents/skills、~/.codex/skills、~/.gemini/config/skills。内置的随工作台升级；你自己放的不会被改动。</p>
    </div>
  );
}

function Catalog({ d, leader, onInstall }) {
  const c = d.catalog;
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [lic, setLic] = useState("");
  const [picks, setPicks] = useState(false);
  const [repo, setRepo] = useState("");
  const installed = useMemo(() => new Set(d.local.map((s) => s.catalogRepo).filter(Boolean)), [d]);
  const counts = useMemo(() => { const m = {}; for (const it of c.items) for (const k of it.categories || []) m[k] = (m[k] || 0) + 1; return m; }, [c]);
  const items = c.items.filter((it) => (!cat || (it.categories || []).includes(cat)) && (!lic || it.licenseKind === lic) && (!picks || it.picks?.length)
    && (!q || `${it.repo} ${it.summary} ${(it.highlights || []).join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  const refresh = () => post("/api/skills/catalog/refresh", {}).then((r) => { toast(`目录更新到 ${r.updated}，共 ${r.count} 个`); location.reload(); }).catch(fail);
  return (
    <div class="stack gap8">
      <div class="row gap8 wrap">
        <input class="input input-sm" style={{ maxWidth: 220 }} placeholder="搜名字、做什么" value={q} onInput={(e) => setQ(e.target.value)} />
        <select class="input input-sm" style={{ maxWidth: 200 }} value={lic} onChange={(e) => setLic(e.target.value)}>
          <option value="">所有许可证</option>
          {Object.entries(c.licenseKinds || {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label class="small"><input type="checkbox" checked={picks} onChange={(e) => setPicks(e.target.checked)} /> 只看推荐</label>
        <span class="muted small">目录更新于 {c.updated || "未知"}</span>
        {leader && <a class="small" onClick={refresh}>从 GitHub 刷新目录</a>}
      </div>
      <div class="row gap4 wrap">
        <a class={`chip ${!cat ? "on" : ""}`} onClick={() => setCat("")}>全部 {c.items.length}</a>
        {Object.entries(c.categories || {}).filter(([k]) => counts[k]).map(([k, v]) => <a key={k} class={`chip ${cat === k ? "on" : ""}`} onClick={() => setCat(cat === k ? "" : k)}>{v} {counts[k]}</a>)}
      </div>
      {!items.length && <Empty>没有符合条件的。</Empty>}
      <div class="stack gap8">{items.slice(0, 200).map((it) => <div key={it.repo} class="card">
        <div class="row gap8 wrap">
          <a href={ghUrl(it.repo)} target="_blank" rel="noreferrer"><b>{it.repo}</b></a>
          <span class="muted small">★ {it.stars ?? "?"}{it.updated ? ` · ${it.updated}` : ""}</span>
          <Tag tone={LIC_TONE[it.licenseKind]}>{it.license || "无"}</Tag>
          {(it.picks || []).map((p) => <Tag key={p} tone="clay">{p}</Tag>)}
          {installed.has(it.repo) && <Tag tone="sky">已装</Tag>}
          <span style={{ flex: 1 }} />
          {leader && <Btn small onClick={() => onInstall(it.repo, it)}>{installed.has(it.repo) ? "再装别的…" : "安装…"}</Btn>}
        </div>
        <div class="small">{it.summary}</div>
        {(it.highlights || []).length > 0 && <div class="muted small">{it.highlights.join("；")}</div>}
        <div class="row gap4 wrap small">
          {(it.categories || []).map((k) => <span key={k} class="muted">#{c.categories?.[k] || k}</span>)}
          {(it.deps || []).length > 0 && <span class="muted">· 依赖：{it.deps.join("、")}</span>}
          {(it.risks || []).map((r) => <Tag key={r} tone="rose">{RISK[r] || r}</Tag>)}
        </div>
      </div>)}</div>
      {items.length > 200 && <p class="muted small">只显示前 200 个，搜一下缩小范围。</p>}
      {leader && <div class="card">
        <h4>从 GitHub 仓库安装</h4>
        <p class="muted small">精选库里没有的，填仓库名（owner/name）也能装。</p>
        <div class="row gap8"><input class="input input-sm" placeholder="owner/name" value={repo} onInput={(e) => setRepo(e.target.value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$|\/$/g, ""))} /><Btn small disabled={!/^[\w.-]+\/[\w.-]+$/.test(repo)} onClick={() => onInstall(repo, c.items.find((x) => x.repo === repo))}>看看里面有什么</Btn></div>
      </div>}
    </div>
  );
}

function InstallDialog({ repo, item, kinds, onClose, onDone }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState([]);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { post("/api/skills/inspect", { repo }).then((r) => { setInfo(r); if (r.skills.length === 1) setSel([r.skills[0].path]); }).catch((e) => setErr(e.message)); }, [repo]);
  const free = item?.licenseKind === "permissive";
  const toggle = (p) => setSel((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));
  const install = () => { setBusy(true); post("/api/skills/install", { repo, paths: sel }).then((r) => { toast(`装好了：${r.installed.map((x) => x.name).join("、")}`); onDone(); }).catch(fail).finally(() => setBusy(false)); };
  return (
    <Modal title={`安装：${repo}`} wide onClose={onClose}>
      <div class="stack gap8">
        <p class="small">第三方 skill 会被你的 AI 命令行读取和执行，装之前到 <a href={ghUrl(repo)} target="_blank" rel="noreferrer">GitHub</a> 上看一眼它做什么。装到这台电脑的工作台数据目录，链进当前写作库，Claude Code、Codex、Antigravity 都能用。</p>
        {item && <p class="small">许可证：<Tag tone={LIC_TONE[item.licenseKind]}>{item.license || "无"}</Tag> {kinds?.[item.licenseKind]}</p>}
        {(item?.risks || []).length > 0 && <p class="small">注意：{item.risks.map((r) => RISK[r] || r).join("；")}</p>}
        {err && <p class="small" style={{ color: "var(--rose, #c55)" }}>{err}</p>}
        {!info && !err && <p class="muted small">正在从 GitHub 下载，看看里面有哪些 skill…</p>}
        {info && !info.skills.length && <Empty>这个仓库里没找到 SKILL.md，不是 skill 仓库，或者用的是别的格式。</Empty>}
        {info && info.skills.length > 0 && <>
          <div class="row gap8"><span class="small">里面有 {info.skills.length} 个 skill，勾要装的：</span>
            {info.skills.length > 1 && <a class="small" onClick={() => setSel(sel.length === info.skills.length ? [] : info.skills.map((s) => s.path))}>{sel.length === info.skills.length ? "全不选" : "全选"}</a>}</div>
          <div class="stack gap4" style={{ maxHeight: 320, overflow: "auto" }}>{info.skills.map((s) => <label key={s.path} class="small row gap8" style={{ alignItems: "flex-start" }}>
            <input type="checkbox" checked={sel.includes(s.path)} onChange={() => toggle(s.path)} />
            <span><b>{s.name}</b> <span class="muted">{s.path || "（仓库根目录）"}</span><div class="muted clamp2">{s.description}</div></span>
          </label>)}</div>
          {!free && <label class="small"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /> 我看过它的许可证，只在它允许的范围里用</label>}
          <div class="row gap8"><Btn kind="pri" disabled={busy || !sel.length || (!free && !ok)} onClick={install}>{busy ? "安装中…" : `安装 ${sel.length} 个`}</Btn><Btn onClick={onClose}>取消</Btn></div>
        </>}
      </div>
    </Modal>
  );
}
