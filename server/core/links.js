// 从随手粘贴的一段文字里认出链接：不带 https:// 的（mp.weixin.qq.com/s?…）也算，
// 链接前面那行（或同一行链接前的文字）当标题。纯函数，不依赖 Obsidian。

const URL_RE = /(?:https?:\/\/[^\s<>"'「」（）()，。；！？]+|(?<![\w@/.-])(?:[a-z0-9-]+\.)+[a-z]{2,12}\/[^\s<>"'「」（）()，。；！？]*)/gi;
const TRAIL = /[.,;:!?。，；：！？)）」』\]]+$/;

const clean = (s) => String(s || "").replace(/^[\s>*#\-–—•·\d.、]*(?:\[[ x]\]\s*)?/i, "").replace(/[\s:：|｜\-–—]+$/, "").trim();
const isHeading = (s) => /^[一二三四五六七八九十]+、/.test(s) || /^#+\s/.test(s);

export function parseLinks(text) {
  const out = [], seen = new Set();
  let prev = "";
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    if (!line || /^```/.test(line)) continue;
    const hits = [...line.matchAll(URL_RE)];
    if (!hits.length) { prev = isHeading(line) ? "" : line; continue; }
    for (const h of hits) {
      let url = h[0].replace(TRAIL, "");
      if (!/^https?:\/\//i.test(url)) url = "https://" + url;
      if (seen.has(url)) continue;
      seen.add(url);
      // 同一行链接前有文字就用它，否则用上一行
      const before = clean(line.slice(0, h.index).replace(/\[([^\]]*)\]\($/, "$1"));
      const title = before && before.length >= 2 ? before : clean(prev);
      out.push({ url, title: title.slice(0, 120) });
    }
    prev = "";
  }
  return out;
}

// research.md 的来源行
export function linkLine({ url, title }, done = false) {
  return `- [${done ? "x" : " "}] ${title ? `[${title.replace(/[\[\]]/g, "")}](${url})` : url}`;
}

// research.md 里已经有的链接（去重用）
export function existingUrls(text) {
  return new Set((String(text || "").match(/https?:\/\/[^\s)\]>]+/g) || []).map((u) => u.replace(TRAIL, "")));
}

// 把来源行插进 research.md：优先「## 待入库」，其次「## 来源」，都没有就在末尾新开「## 待入库」
export function insertLinks(text, lines) {
  if (!lines.length) return text;
  const src = String(text || "").replace(/\s*$/, "\n");
  for (const h of ["待入库", "来源"]) {
    const m = src.match(new RegExp(`^##[ \\t]*${h}[ \\t]*$`, "m"));
    if (!m) continue;
    const start = m.index + m[0].length;
    const next = src.slice(start).search(/^##\s/m);
    const end = next < 0 ? src.length : start + next;
    const sec = src.slice(start, end).replace(/\s*$/, "");
    return `${src.slice(0, start)}${sec}\n${sec.trim() ? "" : "\n"}${lines.join("\n")}\n${next < 0 ? "" : "\n"}${src.slice(end)}`;
  }
  return `${src}\n## 待入库\n\n${lines.join("\n")}\n`;
}

// 还没入库的链接条数
export function pendingCount(text) {
  return (String(text || "").match(/^\s*-\s*\[ \].*https?:\/\//gm) || []).length;
}
