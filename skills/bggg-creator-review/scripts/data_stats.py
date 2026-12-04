#!/usr/bin/env python3
"""Baselines and comparisons from WeChat 后台导出 CSVs. Stdlib only, read-only.

Run with `python3 -I`:

  python3 -I data_stats.py <account_dir> [--title 关键词] [--date YYYY-MM-DD]
                           [--recent N] [--since YYYY-MM-DD] [--json]

<account_dir> is 01_Accounts/{Account}. Every _data/数据分析表_*.csv is merged
(rows keyed by 标题 + 发布时间, because each file numbers its own ID column).
Prints: data coverage, account medians (all / last 90 days / by 内容类型),
the matched article with multiples vs. median and percentile rank, and the
recent N articles ranked by multiple.
"""
import argparse
import csv
import glob
import json
import os
import statistics
import sys
from datetime import datetime, timedelta

UV = "阅读量（UV）"
METRICS = [UV, "点赞数", "评论数", "转发数", "在看数", "CIS",
           "互动率", "转发率（转发数/UV）", "在看率（在看数/UV）"]


def num(v):
    if v is None:
        return None
    v = str(v).strip().replace(",", "")
    if v in ("", "-", "--"):
        return None
    try:
        if v.endswith("%"):
            return float(v[:-1]) / 100
        return float(v)
    except ValueError:
        return None


def parse_time(v):
    for fmt in ("%Y/%m/%d %H:%M", "%Y-%m-%d %H:%M", "%Y/%m/%d", "%Y-%m-%d", "%Y/%m/%d %H:%M:%S"):
        try:
            return datetime.strptime(v.strip(), fmt)
        except (ValueError, AttributeError):
            continue
    return None


def load(account_dir):
    rows = {}
    files = sorted(glob.glob(os.path.join(account_dir, "_data", "数据分析表_*.csv")))
    for fp in files:
        with open(fp, encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                title = (r.get("标题") or "").strip()
                t = parse_time(r.get("发布时间") or "")
                if not title or not t:
                    continue
                key = (title, t.strftime("%Y-%m-%d %H:%M"))
                rec = {"标题": title, "发布时间": t, "文件": os.path.basename(fp),
                       "ID": r.get("ID"), "链接": r.get("文章链接", ""),
                       "类型": r.get("类型", ""), "内容类型": (r.get("内容类型") or "").strip() or "未标注",
                       "字数": num(r.get("字数")), "正文图片数": num(r.get("正文图片数"))}
                for m in METRICS:
                    rec[m] = num(r.get(m))
                rows[key] = rec  # later files win on overlap
    return files, sorted(rows.values(), key=lambda x: x["发布时间"])


def median(vals):
    vals = [v for v in vals if v is not None]
    return statistics.median(vals) if vals else None


def baseline(rows):
    return {m: median([r[m] for r in rows]) for m in METRICS} | {"篇数": len(rows)}


def percentile(rows, value, metric=UV):
    vals = [r[metric] for r in rows if r[metric] is not None]
    if not vals or value is None:
        return None
    return round(100 * sum(1 for v in vals if v <= value) / len(vals))


def fmt(v, metric=""):
    if v is None:
        return "-"
    if "率" in metric:
        return f"{v * 100:.2f}%"
    return f"{v:.0f}" if abs(v) >= 10 or float(v).is_integer() else f"{v:.2f}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("account_dir")
    ap.add_argument("--title", help="标题关键词，可多次匹配")
    ap.add_argument("--date", help="发布日期 YYYY-MM-DD，配合 --title 消歧")
    ap.add_argument("--recent", type=int, default=10)
    ap.add_argument("--since", help="只看这天之后的文章，YYYY-MM-DD")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    files, rows = load(a.account_dir)
    if not rows:
        print(f"没有可用数据：{a.account_dir}/_data/数据分析表_*.csv 不存在或为空", file=sys.stderr)
        return 1
    if a.since:
        since = datetime.strptime(a.since, "%Y-%m-%d")
        rows = [r for r in rows if r["发布时间"] >= since]
    published = [r for r in rows if (r["类型"] or "文章") == "文章"] or rows
    last = published[-1]["发布时间"]
    recent90 = [r for r in published if r["发布时间"] >= last - timedelta(days=90)]
    by_type = {}
    for r in published:
        by_type.setdefault(r["内容类型"], []).append(r)

    base_all = baseline(published)
    out = {
        "files": [os.path.basename(f) for f in files],
        "coverage": [published[0]["发布时间"].strftime("%Y-%m-%d"), last.strftime("%Y-%m-%d")],
        "rows_total": len(rows), "rows_群发": len(published),
        "baseline_all": base_all, "baseline_90d": baseline(recent90),
        "baseline_by_type": {k: baseline(v) for k, v in by_type.items()},
    }

    def describe(r):
        b = base_all
        bt = out["baseline_by_type"].get(r["内容类型"], {})
        d = {k: (v.strftime("%Y-%m-%d %H:%M") if isinstance(v, datetime) else v) for k, v in r.items()}
        d["UV倍数_全部中位数"] = round(r[UV] / b[UV], 2) if r[UV] and b[UV] else None
        d["UV倍数_同内容类型"] = round(r[UV] / bt[UV], 2) if r[UV] and bt.get(UV) else None
        d["转发倍数"] = round(r["转发数"] / b["转发数"], 2) if r["转发数"] and b["转发数"] else None
        d["UV百分位"] = percentile(published, r[UV])
        return d

    if a.title:
        hits = [r for r in rows if a.title in r["标题"]]
        if a.date:
            hits = [r for r in hits if r["发布时间"].strftime("%Y-%m-%d") == a.date]
        out["matched"] = [describe(r) for r in hits]
    out["recent"] = sorted((describe(r) for r in published[-a.recent:]),
                           key=lambda d: d["UV倍数_全部中位数"] or 0, reverse=True)

    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2, default=str))
        return 0

    print(f"数据文件：{', '.join(out['files'])}")
    print(f"覆盖：{out['coverage'][0]} 至 {out['coverage'][1]}，群发 {len(published)} 篇（共 {len(rows)} 行）\n")
    print("| 基线 | 篇数 | UV 中位数 | 转发中位数 | 在看中位数 | 互动率中位数 | CIS 中位数 |")
    print("|---|---|---|---|---|---|---|")
    for name, b in [("全部", base_all), ("最近 90 天", out["baseline_90d"])] + \
            [(f"内容类型：{k}", v) for k, v in sorted(out["baseline_by_type"].items())]:
        print(f"| {name} | {b['篇数']} | {fmt(b[UV])} | {fmt(b['转发数'])} | {fmt(b['在看数'])} | "
              f"{fmt(b['互动率'], '率')} | {fmt(b['CIS'])} |")
    if a.title:
        print(f"\n匹配「{a.title}」：{len(out['matched'])} 篇")
        for d in out["matched"]:
            print(f"- {d['发布时间']} {d['标题']} | {d['内容类型']} | UV {fmt(d[UV])} | "
                  f"倍数 {d['UV倍数_全部中位数']}（同类型 {d['UV倍数_同内容类型']}）| "
                  f"百分位 {d['UV百分位']} | 转发 {fmt(d['转发数'])}（{d['转发倍数']} 倍）| "
                  f"在看 {fmt(d['在看数'])} | 互动率 {fmt(d['互动率'], '率')} | {d['链接']}")
    print(f"\n最近 {a.recent} 篇，按 UV 倍数排：")
    for d in out["recent"]:
        print(f"- {d['UV倍数_全部中位数']} 倍 | {d['发布时间'][:10]} | {d['标题']} | {d['内容类型']} | "
              f"UV {fmt(d[UV])} | 转发 {fmt(d['转发数'])} | 百分位 {d['UV百分位']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
