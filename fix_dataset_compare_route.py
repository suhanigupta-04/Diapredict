"""Rewrite the dataset_compare route handler to also pass by_outcome to the response."""
from pathlib import Path

p = Path("backend/app/main.py")
s = p.read_text(encoding="utf8")

start = s.find("def dataset_compare(payload: AssessmentInput):")
if start == -1:
    raise SystemExit("dataset_compare handler not found")

end = s.find("\ndef ", start + 1)
if end == -1:
    end = len(s)

canonical = (
    "def dataset_compare(payload: AssessmentInput):\r\n"
    "    values = {\r\n"
    "        \"pregnancies\": payload.pregnancies,\r\n"
    "        \"glucose\": payload.glucose,\r\n"
    "        \"blood_pressure\": payload.blood_pressure,\r\n"
    "        \"skin_thickness\": payload.skin_thickness,\r\n"
    "        \"insulin\": payload.insulin,\r\n"
    "        \"bmi\": payload.bmi,\r\n"
    "        \"diabetes_pedigree_function\": payload.diabetes_pedigree_function,\r\n"
    "        \"age\": payload.age,\r\n"
    "    }\r\n"
    "    compare = _dataset_compare(values)\r\n"
    "    by_outcome = compare.get(\"by_outcome\") if compare else None\r\n"
    "    correlation_pairs = (\r\n"
    "        compare.get(\"correlation_pairs\") if compare else None\r\n"
    "    )\r\n"
    "    return DatasetCompare(\r\n"
    "        status=\"ok\",\r\n"
    "        compare=compare,\r\n"
    "        by_outcome=by_outcome,\r\n"
    "        correlation_pairs=correlation_pairs,\r\n"
    "    )\r\n"
)

out = s[:start] + canonical + s[end:]
p.write_text(out, encoding="utf8")
print("rewrote dataset_compare route; new length:", len(out))
