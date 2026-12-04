// AI 配置：全局 → 项目 → 本次对话，三层，越往后越优先。
// 全局存在 00_Dashboard/_workbench/ai.md（frontmatter 是设置，正文是「全局说明」，每次新对话都带上）；
// 项目存在 project.md 的 ai 字段 + {项目}/_chat/_instructions.md（项目说明）+ _chat/_memory.md（项目记忆）；
// 本次对话的选择存在对话存档的 frontmatter。CLI 路径是本机的事，仍放插件设置。
import { path, exists, readText, writeText, splitFrontmatter, joinFrontmatter, updateFm, asList } from "./util";
import { WB_DIR } from "./config";

export const AI_PATH = `${WB_DIR}/ai.md`;

export const PERMISSIONS = {
  yolo: { label: "完全访问", desc: "读写文件、跑命令都不问" },
  ask: { label: "逐步确认", desc: "改文件、跑命令前在对话里问你（Claude 支持；Gemini、Codex 按「自动改文件、不跑危险命令」处理）" },
  plan: { label: "只读规划", desc: "只读不改，先给方案" },
};

export const EFFORT_LABEL = { low: "Low", medium: "Medium", high: "High", xhigh: "XHigh", max: "Max" };

export const DEFAULT_AI = {
  user_name: "",
  default: { model: "claude/opus", effort: "high", permission: "yolo" },
  send_key: "enter",
  providers: {
    claude: {
      label: "Claude", enabled: true, efforts: ["low", "medium", "high", "xhigh", "max"],
      models: [
        { id: "opus", name: "Opus 5.5", context: 200000 },
        { id: "sonnet", name: "Sonnet 5.5", context: 200000 },
        { id: "haiku", name: "Haiku 5.5", context: 200000 },
      ],
    },
    antigravity: {
      label: "Gemini", enabled: true, efforts: ["low", "medium", "high", "xhigh", "max"],
      models: [
        { id: "gemini-4-argon", name: "Gemini 4 Argon" },
        { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash" },
      ],
    },
    codex: {
      label: "Codex", enabled: true, efforts: ["low", "medium", "high", "xhigh"],
      models: [
        { id: "gpt-6.1-sol", name: "GPT-6.1 Sol" },
        { id: "gpt-6.1-terra", name: "GPT-6.1 Terra" },
      ],
    },
  },
};

const GLOBAL_BODY = "\n# AI 配置\n\n下面这段是「全局说明」，工作台里每次开新对话都会带上。项目自己的说明在项目的 `_chat/_instructions.md`。\n\n";

// ---------- 全局 ----------
export function loadAi(base) {
  const { fm, body } = splitFrontmatter(readText(path.join(base, AI_PATH)) || "");
  const providers = {};
  for (const [k, def] of Object.entries(DEFAULT_AI.providers)) {
    const o = fm.providers?.[k] || {};
    providers[k] = { ...def, ...o, models: asList(o.models).length ? asList(o.models).map(normModel) : def.models };
  }
  return {
    ...DEFAULT_AI, ...fm,
    default: { ...DEFAULT_AI.default, ...(fm.default || {}) },
    providers,
    instructions: stripIntro(body),
    exists: exists(path.join(base, AI_PATH)),
  };
}

function normModel(m) {
  if (typeof m === "string") { const [id, name, ctx] = m.split("|").map((x) => x.trim()); return { id, name: name || id, context: Number(ctx) || undefined }; }
  return { ...m, name: m.name || m.id };
}

function stripIntro(body) {
  const b = body || "";
  const i = b.indexOf("每次开新对话都会带上");
  if (i < 0) return b.trim();
  const nl = b.indexOf("\n", i);
  return nl < 0 ? "" : b.slice(nl).trim();
}

export function saveAi(base, ai) {
  const { instructions, exists: _e, ...rest } = ai;
  const fm = { user_name: rest.user_name || "", default: rest.default, send_key: rest.send_key || "enter", providers: {} };
  for (const [k, pv] of Object.entries(rest.providers || {})) {
    fm.providers[k] = { label: pv.label, enabled: pv.enabled !== false, efforts: pv.efforts, models: pv.models.map((m) => ({ id: m.id, name: m.name, ...(m.context ? { context: m.context } : {}) })) };
  }
  writeText(path.join(base, AI_PATH), joinFrontmatter(fm, GLOBAL_BODY + (instructions || "").trim() + "\n"));
}

// ---------- 项目 ----------
export function projectInstructionsPath(p) { return `${p.dir}/_chat/_instructions.md`; }
export function projectMemoryPath(p) { return `${p.dir}/_chat/_memory.md`; }

export function loadProjectAi(store, p) {
  const fm = readFmSafe(path.join(p.abs, "project.md"));
  const ai = fm.ai || {};
  const ins = splitFrontmatter(readText(store.abs(projectInstructionsPath(p))) || "").body.replace(/^#.*\n/, "").trim();
  const mem = readText(store.abs(projectMemoryPath(p))) || "";
  return { model: ai.model || null, effort: ai.effort || null, permission: ai.permission || null, context: asList(ai.context), instructions: ins, memory: mem.replace(/^#.*\n/, "").trim() };
}

function readFmSafe(f) { return splitFrontmatter(readText(f) || "").fm; }

export function saveProjectAi(store, p, patch) {
  const file = path.join(p.abs, "project.md");
  const fm = readFmSafe(file);
  const cur = { ...(fm.ai || {}) };
  for (const k of ["model", "effort", "permission", "context"]) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) delete cur[k]; else cur[k] = v;
  }
  if (exists(file)) updateFm(file, { ai: Object.keys(cur).length ? cur : undefined });
  else writeText(file, joinFrontmatter({ account: p.account, status: p.status, modules: p.modules, ...(Object.keys(cur).length ? { ai: cur } : {}) }, `\n# ${p.title}\n\n`));
  if ("instructions" in patch) {
    const t = (patch.instructions || "").trim();
    const f = store.abs(projectInstructionsPath(p));
    if (t || exists(f)) writeText(f, `# 项目说明\n\n${t}\n`);
  }
}

// ---------- 合并 ----------
export function splitModel(key) { const i = (key || "").indexOf("/"); return i < 0 ? ["claude", key || ""] : [key.slice(0, i), key.slice(i + 1)]; }

export function modelInfo(ai, key) {
  const [prov, id] = splitModel(key);
  const pv = ai.providers[prov];
  const m = pv?.models.find((x) => x.id === id);
  return { provider: prov, id, providerLabel: pv?.label || prov, name: m?.name || id, context: m?.context, efforts: m?.efforts?.length ? m.efforts : pv?.efforts || [], variants: m?.variants, known: !!m };
}

// conv：本次对话自己选的；返回每项的值和来源
export function resolveAi(ai, proj, conv = {}) {
  const pick = (k) => {
    if (conv[k]) return { value: conv[k], from: "本次" };
    if (proj?.[k]) return { value: proj[k], from: "项目" };
    return { value: ai.default[k], from: "全局" };
  };
  const model = pick("model");
  const info = modelInfo(ai, model.value);
  const effort = pick("effort");
  if (info.efforts.length && !info.efforts.includes(effort.value)) effort.value = info.efforts.includes("high") ? "high" : info.efforts[info.efforts.length - 1];
  const permission = pick("permission");
  return { model, effort, permission, info };
}

export function allModels(ai) {
  const out = [];
  for (const [k, pv] of Object.entries(ai.providers)) if (pv.enabled !== false) for (const m of pv.models) out.push({ key: `${k}/${m.id}`, provider: k, providerLabel: pv.label, live: !!pv.live, ...m, efforts: m.efforts?.length ? m.efforts : pv.efforts || [] });
  return out;
}
