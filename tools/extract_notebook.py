#!/usr/bin/env python3
"""從來源 Notebook 抽取 WORDS / COUNTER_DATA。

只使用 ast.literal_eval 解析資料字面值，不執行任何 Notebook 程式碼。
輸出 data/raw/words.raw.json 與 data/raw/counters.raw.json（機器產生，永不手改）。
"""
from __future__ import annotations

import ast
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
NOTEBOOK = ROOT / "source" / "日文單字複習_Colab專案.ipynb"
OUT_DIR = ROOT / "data" / "raw"

WORD_KEYS = ["lesson", "jp", "reading", "zh", "pos", "example", "exampleZh"]
COUNTER_KEYS = ["cat", "counter", "meaning", "num", "reading"]


def cell_source(notebook: dict, index: int) -> str:
    cell = notebook["cells"][index]
    if cell["cell_type"] != "code":
        raise ValueError(f"cell {index} is not a code cell")
    return "".join(cell["source"])


def literal_after(source: str, name: str):
    marker = f"{name} = "
    pos = source.find(marker)
    if pos < 0:
        raise ValueError(f"{name} assignment not found")
    literal = source[pos + len(marker):]
    return ast.literal_eval(literal.strip())


def main() -> None:
    with NOTEBOOK.open(encoding="utf-8") as fh:
        notebook = json.load(fh)

    words = literal_after(cell_source(notebook, 4), "WORDS")
    counters = literal_after(cell_source(notebook, 5), "COUNTER_DATA")

    if not isinstance(words, list) or not isinstance(counters, list):
        raise SystemExit("unexpected data shape")

    seen: dict[int, int] = {}
    raw_words = []
    for index, row in enumerate(words):
        missing = [k for k in WORD_KEYS if k not in row]
        if missing:
            raise SystemExit(f"word {index} missing keys: {missing}")
        lesson = int(row["lesson"])
        seen[lesson] = seen.get(lesson, 0) + 1
        raw_words.append(
            {
                "sourceIndex": index,
                "sourceOrderInLesson": seen[lesson],
                **{k: row[k] for k in WORD_KEYS},
            }
        )

    raw_counters = []
    for index, row in enumerate(counters):
        missing = [k for k in COUNTER_KEYS if k not in row]
        if missing:
            raise SystemExit(f"counter {index} missing keys: {missing}")
        raw_counters.append(
            {"sourceIndex": index, **{k: row[k] for k in COUNTER_KEYS}}
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "words.raw.json").write_text(
        json.dumps(raw_words, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (OUT_DIR / "counters.raw.json").write_text(
        json.dumps(raw_counters, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"extracted {len(raw_words)} words / {len(raw_counters)} counters")
    print(f"lessons: {len(seen)} -> {sorted(seen)}")
    if sys.argv[1:] and sys.argv[1] == "--strict-counts":
        assert len(raw_words) == 1119, len(raw_words)
        assert len(raw_counters) == 224, len(raw_counters)


if __name__ == "__main__":
    main()
