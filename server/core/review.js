// 审稿意见：{稿件}/_review/r{轮次}.md。意见存在 frontmatter 的 comments 里（程序读），正文按人能读的样子重新生成。
import { path, exists, readText, writeText, splitFrontmatter, joinFrontmatter, listDir, nowStamp } from "./util";

export function reviewPath(dir, round) { return `${dir}/_review/r${round}.md`; }

export function renderReview(fm) {
  const lines = [`# 第 ${fm.round} 轮审稿`, ""];
  lines.push(`- 审稿人：${fm.reviewer_name || fm.reviewer || "未指定"}`);
  lines.push(`- 结论：${fm.decision || "还在审"}${fm.decided_at ? `（${fm.decided_at}）` : ""}`);
  if (fm.summary) lines.push(`- 总评：${fm.summary}`);
  lines.push("");
  (fm.comments || []).forEach((c, i) => {
    lines.push(`## ${i + 1}${c.done ? "（已处理）" : ""}`, "");
    if (c.quote) lines.push(...String(c.quote).split("\n").map((l) => `> ${l}`), "");
    lines.push(c.text, "");
  });
  return lines.join("\n");
}

export function readReview(base, dir, round) {
  const t = readText(path.join(base, reviewPath(dir, round)));
  if (!t) return null;
  const { fm } = splitFrontmatter(t);
  return { round, reviewer: fm.reviewer || "", decision: fm.decision || "", decided_at: fm.decided_at || "", summary: fm.summary || "", comments: Array.isArray(fm.comments) ? fm.comments : [] };
}

export function writeReview(base, dir, r) {
  const fm = { round: r.round, reviewer: r.reviewer || undefined, reviewer_name: r.reviewer_name || undefined, decision: r.decision || undefined, decided_at: r.decided_at || undefined, summary: r.summary || undefined,
    comments: (r.comments || []).map((c) => ({ id: c.id, quote: c.quote || "", text: c.text, done: !!c.done, at: c.at || nowStamp() })) };
  writeText(path.join(base, reviewPath(dir, r.round)), joinFrontmatter(fm, "\n" + renderReview({ ...fm, reviewer_name: r.reviewer_name })));
}

export function listRounds(base, dir) {
  return listDir(path.join(base, dir, "_review")).map((d) => (d.name.match(/^r(\d+)\.md$/) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
}

export function allReviews(base, dir) { return listRounds(base, dir).map((n) => readReview(base, dir, n)).filter(Boolean); }

export function hasReviewFile(base, dir, round) { return exists(path.join(base, reviewPath(dir, round))); }
