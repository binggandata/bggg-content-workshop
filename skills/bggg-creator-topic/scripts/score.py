"""按选题评分卡（references/scorecard.md）算总分和级别。

用法:
  python3 score.py 'T02 技术 2 2 2 2 2 2 2' 'T02 业务 2 2 2 2 2 2 2' ...
  python3 score.py 'T02 MyTech@技术 2 2 2 2 2 2 2' 'T02 MyShop@业务 2 1 2 2 2 2 2'
  python3 score.py -f scores.txt     # 每行一条，格式同上，# 开头为注释

每条: 编号 号 需求 热度 钩子 落地 场景 系列 微创新，每项 0/1/2。
「号」写权重档 `技术` 或 `业务`，或写 `账号目录名@档`（同一批打多个号时用，输出按号分组）。
  技术档：工具、教程、个人 IP 向的号，热度和落地权重高，硬条件是落地 ≥ 1
  业务档：垂直业务方法论号，场景（业务身份）权重高，硬条件是场景 ≥ 1
各号用哪一档，写在账号 CLAUDE.md 的选题边界里；没写就按账号定位判断。
"""
import sys

DIMS = ["需求", "热度", "钩子", "落地", "场景", "系列", "微创新"]
WEIGHTS = {
    "技术": [20, 15, 15, 20, 10, 10, 10],
    "业务": [20, 10, 15, 15, 20, 10, 10],
}


def parse_account(field):
    """'技术' -> ('技术', '技术')；'MyTech@技术' -> ('MyTech', '技术')"""
    if "@" in field:
        name, tier = field.rsplit("@", 1)
    else:
        name, tier = field, field
    if tier not in WEIGHTS:
        raise ValueError(f"权重档只能是 {' / '.join(WEIGHTS)}：{field}")
    return name, tier


def grade(tier, s, pts):
    if tier == "技术" and pts[3] < 1:
        return "不推荐（落地 0）"
    if tier == "业务" and pts[4] < 1:
        return "否决（场景 0，V7）"
    if s >= 90:
        return "S"
    if s >= 75:
        return "A"
    if s >= 60:
        return "观察"
    return "淘汰"


def score(line):
    parts = line.split()
    if len(parts) != 9:
        raise ValueError(f"格式不对（要 9 段）: {line}")
    code, acct_field, pts = parts[0], parts[1], [int(x) for x in parts[2:9]]
    name, tier = parse_account(acct_field)
    if any(p not in (0, 1, 2) for p in pts):
        raise ValueError(f"每项只能是 0/1/2: {line}")
    total = sum(p / 2 * w for p, w in zip(pts, WEIGHTS[tier]))
    return code, name, tier, pts, total, grade(tier, total, pts)


def main(argv):
    if argv[:1] == ["-f"]:
        with open(argv[1], encoding="utf-8") as fh:
            lines = [l.strip() for l in fh if l.strip() and not l.startswith("#")]
    else:
        lines = argv
    if not lines:
        print(__doc__)
        return
    rows = [score(l) for l in lines]
    order = {}
    for r in rows:
        order.setdefault(r[1], len(order))
    # 按号分组（按出现顺序），同号里分高的在前，同分时热度高的在前
    rows.sort(key=lambda r: (order[r[1]], -r[4], -r[3][1]))
    for code, name, tier, pts, total, g in rows:
        label = name if name == tier else f"{name}（{tier}）"
        detail = " ".join(f"{d}{p}" for d, p in zip(DIMS, pts))
        print(f"{label}\t{code}\t{detail}\t{total:g}\t{g}")


if __name__ == "__main__":
    main(sys.argv[1:])
