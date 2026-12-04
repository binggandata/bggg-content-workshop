// 执行层：拼提示词；对话型交给 Claudian（新开标签页、填好不发送）；后台型直接跑本机 CLI。
import { fs, path, os, exists, listDir, readText, writeText, splitFrontmatter, updateFm, nowStamp, expandHome, findCli, spawnCli, cliPath } from "./util";

const asListR = (v) => (Array.isArray(v) ? v.filter((x) => x && x !== "无") : v && v !== "无" ? [v] : []);
import { PROVIDERS, WB_DIR } from "./config";

// 本机命令行：启动时自动找，找不到就用命令名（交给系统 PATH）；在「设置 → 本机命令行」里可以改成别的路径
export const DEFAULT_CLI = {
  claude: findCli("claude") || "claude",
  antigravity: findCli("agy") || "agy",
  codex: findCli("codex") || "codex",
};

export function resolveSkill(store, project, module) {
  if (module.skill === "@account-layout") {
    const acc = store.account(project?.account);
    return acc?.layout?.skill || "bggg-creator-md2html";
  }
  return module.skill;
}

export function runStamp() {
  const d = new Date(), pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function runsDir(project) { return project ? `${project.dir}/_runs` : `${WB_DIR}/runs`; }
export function receiptPath(project, module, stamp) { return `${runsDir(project)}/${stamp}-${module.id}.receipt.md`; }

// 模块产出路径写成人能看懂的样子
function expectedOutputs(project, module) {
  const base = project ? project.dir : "";
  return (module.writes || []).map((w) => {
    if (w === "@research") return "02_Research/{调研名}/（research.md、raw/、kb/、00-索引.md）";
    if (w === "@topic") return "00_Topics/ 下的选题卡";
    return base ? `${base}/${w}` : w;
  });
}

export function buildPrompt(store, project, module, extra = "", stamp = runStamp()) {
  const skill = resolveSkill(store, project, module);
  const lines = [];
  lines.push(skill ? `使用 skill ${skill}（工作台模式）。` : "这个模块没有指定 skill，按下面的任务说明直接做。");
  if (project) {
    const acc = store.account(project.account);
    lines.push(`项目：${project.dir}`);
    lines.push(`账号：${acc?.name || project.account}（${project.account}），风格指南：01_Accounts/${project.account}/_style-guide.md`);
    if (project.title && project.title !== project.slug) lines.push(`标题 / 选题：${project.title}`);
  }
  lines.push("");
  lines.push(`任务：${module.task || module.name}`);
  if (module.id === "layout" && project) {
    const acc = store.account(project.account);
    if (acc?.layout?.theme) lines.push(`排版主题：${acc.layout.theme}`);
  }
  if (module.loop?.length) lines.push(`写完一版后，可以接着按 ${module.loop.join(" → ")} 跑一轮审稿、修改、打分。`);
  if (project) {
    const inputs = [];
    inputs.push(`${project.dir}/project.md`);
    if (project.topic) inputs.push(`选题卡：${project.topic}`);
    for (const r of project.research) inputs.push(`调研：${r}（先看 00-索引.md 和 kb/）`);
    if (exists(path.join(project.abs, "_brief/要求清单.md"))) inputs.push(`客户要求（硬约束）：${project.dir}/_brief/要求清单.md`);
    else if (project.briefFiles.length) inputs.push(`客户文件：${project.dir}/_brief/（${project.briefFiles.join("、")}）`);
    if (exists(path.join(project.abs, "_context/digest.md"))) inputs.push(`上下文摘要：${project.dir}/_context/digest.md`);
    const up = listDir(path.join(project.abs, "_context/files")).filter((d) => d.isFile()).map((d) => d.name);
    if (up.length) inputs.push(`作者上传的上下文文件：${project.dir}/_context/files/（${up.slice(0, 12).join("、")}${up.length > 12 ? " 等" : ""}）`);
    for (const c of project.contextDirs) inputs.push(`上下文文件夹（只读）：${c.path}${c.include_claude_sessions ? "，包括对应的 Claude Code 会话记录" : ""}`);
    if (exists(path.join(project.abs, "Pipeline/00-plan.md"))) inputs.push(`SOP / 大纲：${project.dir}/Pipeline/00-plan.md`);
    const drafts = [...(project.moduleStates.draft?.outputs || []), ...(project.moduleStates.write?.outputs || [])];
    if (drafts.length) inputs.push(`现有稿件：${drafts.map((o) => path.basename(o)).join("、")}`);
    if (project.draftLocked) inputs.push(`初稿已在 ${project.draftLocked} 和作者讨论定稿`);
    lines.push("", "可用输入：", ...inputs.map((x) => `- ${x}`));
    const st = project.moduleStates[module.id];
    if (st?.state === "stale" && st.staleBy) {
      const src = st.staleBy.startsWith("@") ? { "@brief-files": "客户文件", "@context-dirs": "上下文文件夹", "@notes": "作者的想法" }[st.staleBy] : store.config.modules.find((m) => m.id === st.staleBy)?.name;
      lines.push("", `注意：「${src || st.staleBy}」在这个模块的产出之后有更新，请基于新内容修订，并说明改了哪里。`);
    }
  }
  if (project) {
    const rules = store.rulesText(project.account);
    if (rules) lines.push("", `这个号的写作规则（作者确认过的，必须遵守）：`, rules);
    const notes = store.notesText(project, module.id);
    if (notes) lines.push("", `作者对这个模块的想法（${store.notesPath(project, module.id)}，按时间排，越后越优先，必须照做）：`, notes);
  }
  if (extra) lines.push("", extra);
  lines.push("");
  const mem = skill ? store.skillMemoryRel(skill) : "";
  if (skill) lines.push(`开始前先读 ${skill} 自带的 memory/LESSONS.md，再读这个库里的 ${mem}/LESSONS.md${project ? `、${mem}/accounts/${project.account}.md` : ""}（有就读）。`);
  // ---- 交回工作台：路径、回执、日志、经验，格式固定，工作台按这个读 ----
  // 候选经验写进库里的 skill-memory（skill 目录是内置的，升级会整个替换）
  const inbox = store.skillInboxRel(skill || "_");
  const rp = receiptPath(project, module, stamp);
  const now = "YYYY-MM-DD HH:MM";
  lines.push("", "## 做完后交回工作台（必须照做，工作台靠这些判断任务有没有完成）", "");
  lines.push(`1. 产出放在这些位置（路径相对库根目录）：`);
  for (const o of expectedOutputs(project, module)) lines.push(`   - ${o}`);
  lines.push("   文件名可以按 skill 的习惯起，但目录不要换。确实需要放到别处的，在回执的 outputs 里写清楚完整路径。");
  lines.push(`2. 最后写一份回执到 ${rp}，格式如下（frontmatter 字段名不要改）：`);
  lines.push("```", "---", `module: ${module.id}`, `skill: ${skill || "无"}`, "status: done            # done 做完 / partial 做了一部分 / failed 没做成",
    "outputs:                 # 这次新建或改过的文件，路径相对库根目录，一行一个", "  - 路径1",
    "needs_user:              # 需要我手动处理的事，一行一条；没有就写 []", "  - 例如：后台上传 5 段视频", "---", "一两句话说做了什么、为什么这样做。", "```");
  if (project) lines.push(`3. 在 ${project.dir}/_runs/log.md 追加一行：- ${now} | ${module.id} | ${skill} | 一句话结果`);
  if (!skill) return lines.join("\n");
  lines.push(`${project ? 4 : 3}. 如果这次出现了可以复用的规律（尤其是我改过的地方），写进 ${inbox}，每条经验单独一个标题，格式：`);
  lines.push("```", `## ${now} | scope: general${project ? `（只适用于这个号就写 account:${project.account}）` : ""}`, "- 经验：一句话", "- 依据：从哪看出来的", `- 项目：${project ? project.dir : "无"}`, "```");
  lines.push("   不要改 skill 目录里的任何文件，也不要直接改 LESSONS.md 和 accounts/*.md，要等我在工作台确认。");
  return lines.join("\n");
}

// ---------- 后台 CLI ----------
export class Runner {
  constructor(plugin) {
    this.plugin = plugin;
    this.running = [];
  }
  get base() { return this.plugin.store.base; }

  runningFor(dir) { return this.running.filter((r) => r.projectDir === dir && r.status === "running"); }

  buildArgs(provider, model, prompt) {
    const s = this.plugin.settings;
    const bin = expandHome(s.cli?.[provider] || DEFAULT_CLI[provider]);
    if (provider === "claude") return [bin, ["-p", prompt, ...(model ? ["--model", model] : []), "--dangerously-skip-permissions"]];
    if (provider === "antigravity") return [bin, ["-p", prompt, ...(model ? ["--model", this.plugin.models ? this.plugin.models.agyId(model, "high") : model] : []), "--dangerously-skip-permissions"]];
    if (provider === "codex") return [bin, ["exec", ...(model ? ["-m", model] : []), "-s", "workspace-write", "--skip-git-repo-check", prompt]];
    throw new Error(`不支持后台运行的 provider：${provider}`);
  }

  commandPreview(provider, model) {
    const [bin, args] = this.buildArgs(provider, model, "<提示词>");
    return [bin, ...args].map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" ");
  }

  start({ project, module, provider, model, prompt, skill, stamp }) {
    const { spawn } = require("child_process");
    stamp = stamp || runStamp();
    const fileStamp = stamp;
    const relDir = runsDir(project);
    const logRel = `${relDir}/${fileStamp}-${module.id}.md`;
    const logAbs = path.join(this.base, logRel);
    const fm = { module: module.id, skill, provider, model, status: "running", started: stamp };
    const started = nowStamp();
    fm.started = started;
    writeText(logAbs, `---\nmodule: ${module.id}\nskill: ${skill}\nprovider: ${provider}\nmodel: ${model || ""}\nstatus: running\nstarted: ${started}\nreceipt: ${receiptPath(project, module, stamp)}\n---\n\n## 提示词\n\n${prompt}\n\n## 输出\n\n`);
    const [bin, args] = this.buildArgs(provider, model, prompt);
    const env = { ...process.env, PATH: cliPath() };
    const run = { id: logRel, projectDir: project?.dir || null, title: project?.title || module.name, module: module.id, moduleName: module.name, provider, model, skill, started: Date.now(), status: "running", logRel };
    let proc;
    try {
      proc = spawnCli(bin, args, { cwd: this.base, env, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      this.plugin.notify(`启动失败：${e.message}`);
      return null;
    }
    run.proc = proc;
    this.running.unshift(run);
    const out = fs.createWriteStream(logAbs, { flags: "a" });
    proc.stdout.on("data", (d) => out.write(d));
    proc.stderr.on("data", (d) => out.write(d));
    const finish = (code, err) => {
      if (run.status !== "running") return;
      run.status = code === 0 ? "done" : "failed";
      run.ended = Date.now();
      out.end(() => {
        // 读回执：没有回执就算没交回来，提醒去看日志
        const rRel = receiptPath(project, module, stamp);
        const rec = splitFrontmatter(readText(path.join(this.base, rRel)) || "").fm;
        const hasReceipt = !!rec.status;
        if (run.status === "done" && !hasReceipt) run.status = "no-receipt";
        if (hasReceipt && rec.status === "failed") run.status = "failed";
        run.receipt = hasReceipt ? rec : null;
        try { updateFm(logAbs, { ...fm, status: run.status, ended: nowStamp(), exit: code ?? -1, receipt: rRel, result: hasReceipt ? rec.status : "没有回执" }); } catch {}
        if (project) {
          const logMd = path.join(project.abs, "_runs/log.md");
          const line = `- ${nowStamp()} | ${module.id} | ${skill} | 后台${{ done: "完成", failed: "失败", "no-receipt": "跑完但没交回执" }[run.status] || run.status}（${PROVIDERS[provider]?.label || provider} ${model || ""}），日志 ${path.basename(logRel)}\n`;
          try { fs.appendFileSync(logMd, line); } catch {}
        }
        const needs = asListR(run.receipt?.needs_user);
        const label = { done: "完成", failed: "失败", "no-receipt": "跑完了但没交回执，去日志看看" }[run.status] || run.status;
        this.plugin.notify(`${run.title} · ${module.name}：${label}${err ? `（${err}）` : ""}${needs.length ? `\n待你处理：${needs.join("；")}` : ""}`, needs.length ? 12000 : 6000);
        this.plugin.refreshViews();
      });
    };
    proc.on("error", (e) => finish(-1, e.message));
    proc.on("close", (code) => finish(code));
    this.plugin.notify(`已在后台开始：${run.title} · ${module.name}`);
    this.plugin.refreshViews();
    return run;
  }

  stop(run) {
    if (run?.proc && run.status === "running") {
      run.proc.kill("SIGTERM");
      run.status = "failed";
      this.plugin.notify("已停止");
      this.plugin.refreshViews();
    }
  }

  // 最近的运行记录（内存里的 + 各项目 _runs/ 里的文件）
  recent(store, limit = 30) {
    const seen = new Set(this.running.map((r) => r.id));
    const list = [...this.running];
    const dirs = [...store.projects.map((p) => ({ rel: `${p.dir}/_runs`, title: p.title, projectDir: p.dir })), { rel: `${WB_DIR}/runs`, title: "工作台", projectDir: null }];
    for (const d of dirs) {
      for (const f of listDir(path.join(this.base, d.rel))) {
        if (!f.isFile() || !f.name.endsWith(".md") || f.name === "log.md" || f.name.endsWith(".receipt.md")) continue;
        const rel = `${d.rel}/${f.name}`;
        if (seen.has(rel)) continue;
        const { fm } = splitFrontmatter(readText(path.join(this.base, rel)));
        if (!fm.module) continue;
        list.push({ id: rel, logRel: rel, projectDir: d.projectDir, title: d.title, module: fm.module, provider: fm.provider, model: fm.model, skill: fm.skill,
          status: fm.status === "running" ? "unknown" : fm.status, started: new Date(String(fm.started).replace(" ", "T")).getTime() || 0 });
      }
    }
    return list.sort((a, b) => b.started - a.started).slice(0, limit);
  }
}
