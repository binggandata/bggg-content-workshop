#!/usr/bin/env python3
"""Find and extract Claude Code sessions for a folder. Stdlib only, read-only.

Run with `python3 -I` so nothing from the current directory is imported.

  python3 -I session_extract.py find <dir> [<dir> ...]
      List sessions whose cwd is <dir> or a subfolder of it. Candidate folders
      under ~/.claude/projects/ come from the name mapping (every character that
      is not an ASCII letter or digit becomes "-"); each hit is then verified by
      the "cwd" recorded inside the jsonl, because different paths can map to the
      same folder name. Use --scan-all to also check every project folder.

  python3 -I session_extract.py extract <session.jsonl> [--max-chars 1500]
          [--include-sidechain] [--out FILE]
      Print user and assistant text in order (no tool calls, tool results,
      thinking, or system reminders). Obvious secrets are redacted.
"""
import argparse
import json
import os
import re
import sys
from datetime import datetime

PROJECTS = os.path.expanduser("~/.claude/projects")

SECRET_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_\-]{16,}"),
    re.compile(r"(?i)bearer\s+[A-Za-z0-9._\-]{16,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"ghp_[A-Za-z0-9]{20,}"),
    re.compile(r"xox[abpr]-[A-Za-z0-9\-]{10,}"),
    re.compile(r"(?i)(api[_-]?key|secret|token|password|passwd)(\s*[=:]\s*)[\"']?[^\s\"']{8,}"),
]
NOISE_TAGS = re.compile(
    r"<(system-reminder|command-name|command-message|command-args|local-command-stdout|"
    r"local-command-stderr|user-prompt-submit-hook|ide_opened_file|ide_selection)>.*?</\1>",
    re.S,
)


def mangle(path):
    return re.sub(r"[^A-Za-z0-9]", "-", path)


def redact(text):
    for p in SECRET_PATTERNS:
        if p.groups >= 2:
            text = p.sub(lambda m: m.group(1) + m.group(2) + "[REDACTED]", text)
        else:
            text = p.sub("[REDACTED]", text)
    return text


def norm(path):
    # Windows 上路径用反斜杠、盘符大小写不定，统一成正斜杠再比较
    p = os.path.realpath(os.path.expanduser(path)).replace("\\", "/").rstrip("/")
    return os.path.normcase(p) if os.name == "nt" else p


def iter_lines(fp, limit=None):
    with open(fp, encoding="utf-8", errors="replace") as f:
        for i, line in enumerate(f):
            if limit is not None and i >= limit:
                break
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except ValueError:
                continue


def session_meta(fp):
    """Read the whole file once for cwd, title, first prompt and counts."""
    meta = {"file": fp, "cwd": None, "title": None, "first_prompt": None,
            "user": 0, "assistant": 0, "start": None, "end": None}
    for d in iter_lines(fp):
        t = d.get("type")
        if meta["cwd"] is None and d.get("cwd"):
            meta["cwd"] = d["cwd"]
        if t == "custom-title" and d.get("customTitle"):
            meta["title"] = d["customTitle"]
        elif t == "ai-title" and d.get("aiTitle") and not meta["title"]:
            meta["title"] = d["aiTitle"]
        ts = d.get("timestamp")
        if ts:
            meta["start"] = meta["start"] or ts
            meta["end"] = ts
        if t in ("user", "assistant") and not d.get("isSidechain"):
            text = message_text(d)
            if text:
                meta[t] += 1
                if t == "user" and meta["first_prompt"] is None:
                    meta["first_prompt"] = text[:120].replace("\n", " ")
    return meta


def message_text(d):
    msg = d.get("message") or {}
    content = msg.get("content")
    role = msg.get("role") or d.get("type")
    parts = []
    if isinstance(content, str):
        parts.append(content)
    elif isinstance(content, list):
        for block in content:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "text":
                parts.append(block.get("text", ""))
            # skip tool_use, tool_result, thinking, image
    text = "\n".join(parts)
    if role == "user" and d.get("isMeta"):
        return ""
    text = NOISE_TAGS.sub("", text).strip()
    if text.startswith("[Request interrupted"):
        return ""
    return text


def candidate_dirs(target, scan_all):
    if not os.path.isdir(PROJECTS):
        return []
    names = sorted(os.listdir(PROJECTS))
    if scan_all:
        return [os.path.join(PROJECTS, n) for n in names]
    m = mangle(target)
    return [os.path.join(PROJECTS, n) for n in names if n == m or n.startswith(m + "-")]


def cmd_find(args):
    any_hit = False
    for raw in args.dirs:
        target = norm(raw)
        print(f"# {raw}\n# resolved: {target}\n# expected project folder: {mangle(target)}")
        hits = []
        for d in candidate_dirs(target, args.scan_all):
            if not os.path.isdir(d):
                continue
            for name in os.listdir(d):
                if not name.endswith(".jsonl"):
                    continue
                fp = os.path.join(d, name)
                cwd = None
                for rec in iter_lines(fp, limit=200):
                    if rec.get("cwd"):
                        cwd = rec["cwd"]
                        break
                if not cwd:
                    continue
                c = norm(cwd)
                if c == target or c.startswith(target.rstrip("/") + "/"):
                    hits.append(fp)
        if not hits:
            print("(no verified sessions; try --scan-all)\n")
            continue
        any_hit = True
        rows = [session_meta(fp) for fp in hits]
        rows.sort(key=lambda r: r["end"] or "", reverse=True)
        for r in rows:
            mtime = datetime.fromtimestamp(os.path.getmtime(r["file"])).strftime("%Y-%m-%d %H:%M")
            print(f"- {os.path.basename(r['file'])[:-6]} | {mtime} | cwd={r['cwd']} | "
                  f"user={r['user']} assistant={r['assistant']} | title={r['title'] or '-'}")
            print(f"  file: {r['file']}")
            print(f"  first: {r['first_prompt'] or '-'}")
        print()
    return 0 if any_hit else 1


def cmd_extract(args):
    out = open(args.out, "w", encoding="utf-8") if args.out else sys.stdout
    meta = session_meta(args.file)
    out.write(f"# session {os.path.basename(args.file)}\n")
    out.write(f"cwd: {meta['cwd']}\ntitle: {meta['title'] or '-'}\n"
              f"span: {meta['start']} -> {meta['end']}\n"
              f"messages: user={meta['user']} assistant={meta['assistant']}\n\n")
    n = 0
    for d in iter_lines(args.file):
        t = d.get("type")
        if t not in ("user", "assistant"):
            continue
        if d.get("isSidechain") and not args.include_sidechain:
            continue
        text = message_text(d)
        if not text:
            continue
        text = redact(text)
        if args.max_chars and len(text) > args.max_chars:
            half = args.max_chars // 2
            text = text[:half] + f"\n...[cut {len(text) - args.max_chars} chars]...\n" + text[-half:]
        n += 1
        ts = (d.get("timestamp") or "")[:16].replace("T", " ")
        label = "USER" if t == "user" else "ASSISTANT"
        out.write(f"## {n:04d} {label} {ts}\n{text}\n\n")
    if args.out:
        out.close()
        print(f"wrote {n} messages to {args.out}")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("find")
    f.add_argument("dirs", nargs="+")
    f.add_argument("--scan-all", action="store_true")
    e = sub.add_parser("extract")
    e.add_argument("file")
    e.add_argument("--max-chars", type=int, default=1500)
    e.add_argument("--include-sidechain", action="store_true")
    e.add_argument("--out")
    args = ap.parse_args()
    return cmd_find(args) if args.cmd == "find" else cmd_extract(args)


if __name__ == "__main__":
    sys.exit(main())
