"""Rewrite the broken _top_k_corr function with a clean canonical body."""
from pathlib import Path

p = Path("backend/app/main.py")
s = p.read_text(encoding="utf8")

start = s.find("def _top_k_corr(df: pd.DataFrame")
if start == -1:
    raise SystemExit("could not find _top_k_corr def")
end = s.find("return pairs[:k]", start)
if end == -1:
    raise SystemExit("could not find return pairs[:k]")
end += len("return pairs[:k]")

before = s[:start]
after = s[end:]

canonical = (
    "def _top_k_corr(df: pd.DataFrame, k: int) -> list[dict]:\r\n"
    "    numeric = df[FEATURE_COLUMNS + [\"Outcome\"]]\r\n"
    "    corr = numeric.corr(method=\"pearson\")\r\n"
    "    pairs: list[dict] = []\r\n"
    "    seen: set[frozenset[str]] = set()\r\n"
    "    for a in FEATURE_COLUMNS:\r\n"
    "        for b in FEATURE_COLUMNS:\r\n"
    "            if a == b:\r\n"
    "                continue\r\n"
    "            key = frozenset({a, b})\r\n"
    "            if key in seen:\r\n"
    "                continue\r\n"
    "            seen.add(key)\r\n"
    "            val = float(corr.loc[a, b])\r\n"
    "            if not np.isfinite(val):\r\n"
    "                continue\r\n"
    "            pairs.append({\r\n"
    "                \"a\": a,\r\n"
    "                \"b\": b,\r\n"
    "                \"r\": val,\r\n"
    "                \"pair\": [a, b],\r\n"
    "            })\r\n"
    "    pairs.sort(key=lambda item: -abs(item[\"r\"]))\r\n"
    "    return pairs[:k]"
)

new = before + canonical + after
p.write_text(new, encoding="utf8")
print("rewrote _top_k_corr; new file length:", len(new))
