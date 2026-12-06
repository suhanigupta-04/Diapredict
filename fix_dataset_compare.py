"""Fix the DatasetCompare class body: collapse the junk newline spam and add by_outcome."""
from pathlib import Path
import re

p = Path("backend/app/main.py")
s = p.read_text(encoding="utf8")

needle = "class DatasetCompare(BaseModel):"
i = s.find(needle)
if i == -1:
    raise SystemExit("DatasetCompare class not found")

# find the next real class definition after DatasetCompare to bound the region
candidates = [
    "class DashboardStats(BaseModel):",
    "class ModelBundle:",
    "def dataset_compare(payload",
]
cut = len(s)
for cand in candidates:
    j = s.find(cand, i + 1)
    if j != -1 and j < cut:
        cut = j
region = s[i:cut]
if not region:
    raise SystemExit("empty DatasetCompare region")

# Replace the entire class body with a clean canonical version.
canonical_body = (
    "class DatasetCompare(BaseModel):\r\n"
    "    status: str = \"ok\"\r\n"
    "    compare: dict | None = None\r\n"
    "    by_outcome: dict | None = None\r\n"
    "    correlation_pairs: list[dict] | None = None\r\n"
)

out = s[:i] + canonical_body + s[cut:]
p.write_text(out, encoding="utf8")
print("rewrote DatasetCompare class region; new length:", len(out))
