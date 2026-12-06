import re


def repair_backend_app_main(path: str) -> None:
    with open(path, "r", encoding="utf8") as f:
        src = f.read()

    lines = src.split("\n")

    # 1) Keep only the good _dataset_stats and _top_k_corr definitions.
    #    Current file has broken copies later with bad indentation/spacing.
    #    Find first `_dataset_stats` def and first `_top_k_corr` def that is fully
    #    well-formed, then delete later broken _dataset_stats/_top_k_corr defs.

    def is_blank(line: str) -> bool:
        return line.strip() == ""

    def starts_func(line: str) -> bool:
        return re.match(r"^\s*def \w+\(", line) is not None

    # Locate range of the healthy _dataset_stats at line ~3783
    healthy_ds_start = None
    healthy_ds_end = None
    healthy_corr_start = None
    healthy_corr_end = None

    for i, line in enumerate(lines):
        if line.rstrip().startswith("def _dataset_stats()") and healthy_ds_start is None:
            healthy_ds_start = i
        if healthy_ds_start is not None and healthy_ds_end is None and i > healthy_ds_start and starts_func(line):
            healthy_ds_end = i
            break
    # Fallback: end of _dataset_stats is where _top_k_corr starts
    if healthy_ds_end is None:
        for i, line in enumerate(lines):
            if i > (healthy_ds_start or 0) and line.rstrip().startswith("def _top_k_corr("):
                healthy_ds_end = i
                break
        if healthy_ds_end is None:
            healthy_ds_end = len(lines)

    for i, line in enumerate(lines):
        if line.rstrip().startswith("def _top_k_corr(df:") and healthy_corr_start is None:
            healthy_corr_start = i
        if healthy_corr_start is not None and healthy_corr_end is None and i > healthy_corr_start and starts_func(line):
            healthy_corr_end = i
            break
    if healthy_corr_end is None:
        healthy_corr_end = len(lines)

    # Build new list, dropping broken defs after healthy ranges.
    out = []
    i = 0
    while i < len(lines):
        line = lines[i]
        if starts_func(line):
            m = re.match(r"^\s*def (\w+)\(", line)
            name = m.group(1) if m else ""
            if name == "_dataset_stats" and i >= healthy_ds_end and i != healthy_ds_start:
                # skip broken _dataset_stats: consume until next fully blank block / next def
                j = i
                while j < len(lines):
                    if starts_func(lines[j]) and not lines[j].rstrip().startswith("def _top_k_corr("):
                        # next real function; stop before it
                        break
                    j += 1
                i = j
                continue
            if name == "_top_k_corr" and i >= healthy_corr_end and i != healthy_corr_start:
                j = i
                while j < len(lines):
                    if starts_func(lines[j]) or (lines[j].strip() == "" and j + 1 < len(lines) and starts_func(lines[j + 1])):
                        break
                    j += 1
                i = j
                continue
        out.append(line)
        i += 1

    repaired = "\n".join(out)

    # 2) Normalize the healthy _dataset_stats/_top_k_corr regions by fixing stray
    #    literal "\r\r\r" sequences and weird indentation within those ranges only.
    #    Those sequences are literal backslash-r inside the file from prior edits.

    # Replace any run of literal '\r' characters inside string content with ''.
    # But careful: only inside the file body, not needed. Simpler: globally remove
    # literal "\r" sequences that appear as text.
    repaired = repaired.replace("\\r\\r\\r", "")
    repaired = repaired.replace("\\r\\r", "")
    repaired = repaired.replace("\\r", "")

    with open(path, "w", encoding="utf8") as f:
        f.write(repaired)


if __name__ == "__main__":
    import sys
    target = sys.argv[1] if len(sys.argv) > 1 else "backend/app/main.py"
    repair_backend_app_main(target)
    print("repaired:", target)
