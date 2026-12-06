"""Restore the health route (and a minimal root if wanted)."""
from pathlib import Path

p = Path("backend/app/main.py")
s = p.read_text(encoding="utf8")

# We'll rewrite the section between the last ModelBundle-related code and the root route.
# Find 'def root():' start.
iroot = s.find("def root():")
if iroot == -1:
    raise SystemExit("root def not found")

# Determine the end of the file (there is nothing after root route).
# Insert a health route just before root.
health_route = (
    "@app.get(\"/api/health\")\r\n"
    "def health(model: Annotated[ModelBundle, Depends(get_model)]):\r\n"
    "    return {\r\n"
    "        \"status\": \"ok\" if model.ready else \"degraded\",\r\n"
    "        \"model_loaded\": model.ready,\r\n"
    "        \"model_version\": model.metadata.get(\"model_version\") or \"unknown\",\r\n"
    "        \"source_file\": DATASET_PATH.name if DATASET_PATH.exists() else None,\r\n"
    "    }\r\n"
)

out = s[:iroot] + health_route + "\r\n\r\n" + s[iroot:]
p.write_text(out, encoding="utf8")
print("inserted health route before root; new length:", len(out))
