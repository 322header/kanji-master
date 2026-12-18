#!/usr/bin/env python3
"""Extract «Новые слова» from scanned Minna Russian PDF into local JSON.

Personal-use extract from the owner's PDF scan. Column layout:
  left = reading (kana), middle = kanji form, right = Russian gloss.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

PDF = Path(r"C:\Users\322he\Downloads\Минна (РУССКИЙ).pdf")
TESS = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")
TD = Path(r"C:\Users\322he\AppData\Local\Temp\tessdata_full")
ROOT = Path(__file__).resolve().parents[1]
OUT_JSON = ROOT / "public" / "data" / "minna-words.json"
TMP = ROOT / "scripts" / "minna_crops"

OFFSET = 22  # book page N → PDF index N+22 (verified: L9 p.58 → pdf 80)
LESSONS = {
    1: 10,
    2: 16,
    3: 22,
    4: 28,
    5: 34,
    6: 40,
    7: 46,
    8: 52,
    9: 58,
    10: 64,
    11: 70,
    12: 76,
    13: 82,
    14: 88,
    15: 94,
    16: 100,
    17: 106,
    18: 112,
    19: 118,
    20: 124,
    21: 130,
    22: 136,
    23: 142,
    24: 148,
    25: 154,
}
NEXT = {**{k: LESSONS[k + 1] for k in range(1, 25)}, 25: 160}

KANJI_RE = re.compile(r"[\u4e00-\u9fff]")
KANA_RE = re.compile(r"[\u3040-\u30ff]")
HEADER_RE = re.compile(
    r"(Нов|слова|Урок|Hop|HoB|I\.|II\.|III\.|Перевод|Граммат|Справоч)",
    re.I,
)


def ensure_tessdata() -> None:
    TD.mkdir(parents=True, exist_ok=True)
    cfg_src = Path(r"C:\Program Files\Tesseract-OCR\tessdata\configs")
    cfg_dst = TD / "configs"
    if not cfg_dst.exists():
        import shutil

        shutil.copytree(cfg_src, cfg_dst)
    for name in ("jpn.traineddata", "rus.traineddata", "eng.traineddata"):
        dst = TD / name
        if not dst.exists() or dst.stat().st_size < 1000:
            src = Path(r"C:\Users\322he\kanji-master\scripts\tessdata") / name
            if src.exists():
                import shutil

                shutil.copy2(src, dst)


def tess_line_texts(img_path: Path, lang: str) -> list[dict]:
    env = os.environ.copy()
    env["TESSDATA_PREFIX"] = str(TD)
    cmd = [str(TESS), str(img_path), "stdout", "-l", lang, "--psm", "6", "tsv"]
    r = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        check=False,
    )
    by_line: dict[tuple[int, int, int], list[tuple[int, str, float, int]]] = {}
    for row in r.stdout.splitlines()[1:]:
        parts = row.split("\t")
        if len(parts) < 12:
            continue
        try:
            level = int(parts[0])
            conf = float(parts[10])
        except ValueError:
            continue
        text = parts[11]
        if level != 5 or not text.strip() or conf < 0:
            continue
        block, par, line = int(parts[2]), int(parts[3]), int(parts[4])
        left, top = int(parts[6]), int(parts[7])
        key = (block, par, line)
        by_line.setdefault(key, []).append((left, text, conf, top))

    out: list[dict] = []
    for key in sorted(by_line, key=lambda k: min(x[3] for x in by_line[k])):
        words = sorted(by_line[key], key=lambda x: x[0])
        text = "".join(w[1] for w in words)
        # Japanese OCR often inserts spaces between kana — strip them for reading/kanji
        text = re.sub(r"(?<=[\u3040-\u30ff\u4e00-\u9fff])\s+(?=[\u3040-\u30ff\u4e00-\u9fff])", "", text)
        text = re.sub(r"\s+", " ", text).strip()
        top = min(w[3] for w in words)
        conf = sum(w[2] for w in words) / len(words)
        out.append({"top": top, "text": text, "conf": conf})
    return out


def prep(img: Image.Image) -> Image.Image:
    img = ImageOps.autocontrast(img.convert("L"))
    img = ImageEnhance.Contrast(img).enhance(1.7)
    img = img.filter(ImageFilter.SHARPEN)
    return img.point(lambda x: 0 if x < 165 else 255)


def nearest(lines: list[dict], top: int, used: set[int], max_dist: int = 48):
    best_i = None
    best_d = 10**9
    for i, row in enumerate(lines):
        if i in used:
            continue
        d = abs(row["top"] - top)
        if d < best_d and d <= max_dist:
            best_d = d
            best_i = i
    if best_i is None:
        return None, None
    return lines[best_i], best_i


def clean_reading(text: str) -> str:
    text = text.strip(" *·・.")
    text = re.sub(r"\s+", " ", text)
    return text


def clean_kanji(text: str) -> str:
    text = text.strip(" *·・.")
    text = re.sub(r"\s+", " ", text)
    # drop pure OCR junk without CJK
    if text and not KANJI_RE.search(text) and not KANA_RE.search(text):
        return ""
    return text


def clean_ru(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip(" .")
    return text


def extract_page(doc: pymupdf.Document, pdf_i: int, tag: str) -> list[dict]:
    TMP.mkdir(parents=True, exist_ok=True)
    pix = doc[pdf_i].get_pixmap(matrix=pymupdf.Matrix(3.0, 3.0))
    full = TMP / f"{tag}_full.png"
    pix.save(str(full))
    im = Image.open(full)
    w, h = im.size
    top = int(h * 0.08)
    bot = int(h * 0.975)
    crops = {
        "reading": (int(w * 0.045), top, int(w * 0.36), bot),
        "kanji": (int(w * 0.325), top, int(w * 0.545), bot),
        "ru": (int(w * 0.475), top, int(w * 0.965), bot),
    }
    langs = {"reading": "jpn", "kanji": "jpn", "ru": "rus"}
    cols: dict[str, list[dict]] = {}
    for name, box in crops.items():
        path = TMP / f"{tag}_{name}.png"
        prep(im.crop(box)).save(path)
        cols[name] = tess_line_texts(path, langs[name])

    rows: list[dict] = []
    used_k: set[int] = set()
    used_r: set[int] = set()
    for r in cols["reading"]:
        t = r["text"]
        if HEADER_RE.search(t):
            continue
        if not KANA_RE.search(t) and not re.search(r"[ァ-ンーA-Za-z]", t):
            continue
        # stop when translation section begins in reading column
        if re.search(r"^II\.|^II |Перевод", t, re.I):
            break

        k, ki = nearest(cols["kanji"], r["top"], used_k)
        ru, ri = nearest(cols["ru"], r["top"], used_r)
        if ki is not None:
            used_k.add(ki)
        if ri is not None:
            used_r.add(ri)

        reading = clean_reading(t)
        kanji = clean_kanji(k["text"] if k else "")
        meaning = clean_ru(ru["text"] if ru else "")
        # skip page-number-only rows
        if re.fullmatch(r"\d+", reading):
            continue
        rows.append(
            {
                "reading": reading,
                "kanjiForm": kanji,
                "meaningRu": meaning,
                "hasKanji": bool(KANJI_RE.search(kanji)),
            }
        )
    return rows


def page_has_vocab_header(doc: pymupdf.Document, pdf_i: int) -> bool:
    """Cheap check via rus OCR of top strip — unused; keep for future."""
    return True


def extract_lesson(doc: pymupdf.Document, lesson: int) -> list[dict]:
    start = LESSONS[lesson]
    end = NEXT[lesson]
    # Vocab is first pages until II. Перевод; take up to 3 pages
    collected: list[dict] = []
    for book_p in range(start, min(start + 3, end)):
        pdf_i = book_p + OFFSET
        tag = f"L{lesson:02d}_b{book_p}"
        page_rows = extract_page(doc, pdf_i, tag)
        # stop if we clearly hit translation section (few kana readings)
        if book_p > start and len(page_rows) < 3:
            break
        collected.extend(page_rows)
        # Heuristic: if last rows look like end of vocab and next would be translation
        if any(HEADER_RE.search(r["reading"]) for r in page_rows[-3:]):
            break
    # de-dupe consecutive identical readings
    out: list[dict] = []
    for row in collected:
        if out and out[-1]["reading"] == row["reading"] and out[-1]["kanjiForm"] == row["kanjiForm"]:
            continue
        out.append(row)
    return out


def kanji_chars(kanji_form: str) -> list[str]:
    return KANJI_RE.findall(kanji_form)


def main() -> int:
    ensure_tessdata()
    if not PDF.exists():
        print("PDF missing:", PDF, file=sys.stderr)
        return 1
    doc = pymupdf.open(PDF)
    lessons_out = []
    only = [int(x) for x in sys.argv[1:]] if len(sys.argv) > 1 else list(LESSONS)

    for lesson in only:
        print(f"Lesson {lesson}…", flush=True)
        rows = extract_lesson(doc, lesson)
        words = []
        for i, row in enumerate(rows, 1):
            form = row["kanjiForm"] if row["hasKanji"] else ""
            words.append(
                {
                    "id": f"L{lesson:02d}-{i:03d}",
                    "lesson": lesson,
                    "reading": row["reading"],
                    "kanjiForm": form,
                    "meaningRu": row["meaningRu"],
                    "kanjiChars": kanji_chars(form) if form else [],
                    "writable": bool(form),
                }
            )
        lessons_out.append(
            {
                "lesson": lesson,
                "titleRu": f"Урок {lesson}",
                "wordCount": len(words),
                "writableCount": sum(1 for w in words if w["writable"]),
                "words": words,
            }
        )
        print(
            f"  → {len(words)} words, {sum(1 for w in words if w['writable'])} with kanji",
            flush=True,
        )

    payload = {
        "source": {
            "title": "みんなの日本語 初級I 第2版 翻訳・文法解説 ロシア語版",
            "file": str(PDF),
            "note": "Personal-use extract of «Новые слова» from the owner's scanned PDF. Not for redistribution.",
            "section": "I. Новые слова",
            "columns": ["reading (kana)", "kanjiForm", "meaningRu"],
        },
        "lessons": lessons_out,
    }

    if only != list(LESSONS) and OUT_JSON.exists():
        # merge into existing
        existing = json.loads(OUT_JSON.read_text(encoding="utf-8"))
        by_lesson = {L["lesson"]: L for L in existing.get("lessons", [])}
        for L in lessons_out:
            by_lesson[L["lesson"]] = L
        payload["lessons"] = [by_lesson[k] for k in sorted(by_lesson)]
        payload["source"] = existing.get("source", payload["source"])

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Wrote", OUT_JSON)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
