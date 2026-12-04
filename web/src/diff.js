// 两版文字按行对比（最长公共子序列）。返回 [{ t: "same" | "add" | "del", s: 行 }]，太长的只比较前后变化的那一段。
export function lineDiff(a, b) {
  const A = String(a ?? "").split("\n"), B = String(b ?? "").split("\n");
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length;
  while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const mid = (() => {
    const X = A.slice(s, ea), Y = B.slice(s, eb);
    if (X.length * Y.length > 4e6) return [...X.map((x) => ({ t: "del", s: x })), ...Y.map((y) => ({ t: "add", s: y }))];
    const n = X.length, m = Y.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = X[i] === Y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (X[i] === Y[j]) { out.push({ t: "same", s: X[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", s: X[i++] });
      else out.push({ t: "add", s: Y[j++] });
    }
    while (i < n) out.push({ t: "del", s: X[i++] });
    while (j < m) out.push({ t: "add", s: Y[j++] });
    return out;
  })();
  return [...A.slice(0, s).map((x) => ({ t: "same", s: x })), ...mid, ...A.slice(ea).map((x) => ({ t: "same", s: x }))];
}

// 只留改动附近几行，其余折叠
export function foldDiff(d, ctx = 2) {
  const keep = d.map((x, i) => x.t !== "same" || d.slice(Math.max(0, i - ctx), i + ctx + 1).some((y) => y.t !== "same"));
  const out = [];
  let skipped = 0;
  d.forEach((x, i) => { if (keep[i]) { if (skipped) { out.push({ t: "fold", n: skipped }); skipped = 0; } out.push(x); } else skipped++; });
  if (skipped) out.push({ t: "fold", n: skipped });
  return out;
}
