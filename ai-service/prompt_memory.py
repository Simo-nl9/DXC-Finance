"""Prompt memory: store past successful extractions and retrieve similar ones.

Goal: avoid an ever-growing static few-shot prompt by dynamically selecting
only the most similar prior invoice formats.

Storage format: JSONL (one JSON object per line).
- Designed to be append-only and human-editable.
- Retrieval uses a lightweight bag-of-words cosine similarity (stdlib only).

This module intentionally stores only a truncated OCR snippet (head) plus the
final extracted fields used by the app.
"""

from __future__ import annotations

import json
import os
import re
import time
import hashlib
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional, Tuple


_WORD_RE = re.compile(r"[a-zA-Z0-9]{2,}")


def _tokenize(text: str) -> List[str]:
    if not text:
        return []
    text = text.lower()
    return _WORD_RE.findall(text)


def _bow(tokens: Iterable[str]) -> Dict[str, int]:
    counts: Dict[str, int] = {}
    for t in tokens:
        counts[t] = counts.get(t, 0) + 1
    return counts


def _cosine_sim(a: Dict[str, int], b: Dict[str, int]) -> float:
    if not a or not b:
        return 0.0
    # dot product on intersection
    dot = 0.0
    for k, av in a.items():
        bv = b.get(k)
        if bv:
            dot += float(av * bv)
    if dot <= 0:
        return 0.0
    na = sum(v * v for v in a.values()) ** 0.5
    nb = sum(v * v for v in b.values()) ** 0.5
    if na == 0 or nb == 0:
        return 0.0
    return float(dot / (na * nb))


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()


@dataclass(frozen=True)
class PromptExample:
    ocr: str
    json_data: Dict[str, Any]
    similarity: float


class PromptMemory:
    def __init__(
        self,
        store_path: str,
        max_ocr_chars: int = 1200,
        max_examples_scan: int = 500,
    ) -> None:
        self.store_path = store_path
        self.max_ocr_chars = max_ocr_chars
        self.max_examples_scan = max_examples_scan

    @staticmethod
    def default_path() -> str:
        return os.getenv(
            "PROMPT_EXAMPLES_STORE_PATH",
            os.path.join(os.path.dirname(__file__), "prompt_examples.jsonl"),
        )

    def _ensure_parent_dir(self) -> None:
        parent = os.path.dirname(self.store_path)
        if parent:
            os.makedirs(parent, exist_ok=True)

    def _read_lines(self) -> Iterable[Dict[str, Any]]:
        if not os.path.exists(self.store_path):
            return []

        # Read from the end-ish by scanning all but limiting decoded items.
        # For simplicity, read all lines but cap parsed entries.
        try:
            with open(self.store_path, "r", encoding="utf-8") as f:
                lines = f.readlines()
        except Exception:
            return []

        parsed: List[Dict[str, Any]] = []
        # Scan newest first to keep retrieval relevant
        for line in reversed(lines):
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
                parsed.append(obj)
                if len(parsed) >= self.max_examples_scan:
                    break
            except Exception:
                continue
        return parsed

    def add_example(
        self,
        ocr_text: str,
        extracted: Dict[str, Any],
        meta: Optional[Dict[str, Any]] = None,
    ) -> bool:
        """Append an example. Returns True if written, False if skipped."""
        if not ocr_text or len(ocr_text.strip()) < 50:
            return False

        ocr_head = ocr_text.strip()
        if len(ocr_head) > self.max_ocr_chars:
            ocr_head = ocr_head[: self.max_ocr_chars] + "\n[...truncated...]"

        record: Dict[str, Any] = {
            "ts": time.time(),
            "id": _sha256(ocr_head),
            "ocr": ocr_head,
            "data": extracted,
            "meta": meta or {},
        }

        # Best-effort duplicate avoidance
        existing_ids = set()
        for obj in self._read_lines():
            ex_id = obj.get("id")
            if ex_id:
                existing_ids.add(ex_id)
        if record["id"] in existing_ids:
            return False

        try:
            self._ensure_parent_dir()
            with open(self.store_path, "a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
            return True
        except Exception:
            return False

    def retrieve(
        self,
        ocr_text: str,
        k: int = 3,
        min_similarity: float = 0.18,
        meta_source: Optional[str] = None,
    ) -> List[PromptExample]:
        if not ocr_text:
            return []

        q_tokens = _tokenize(ocr_text[:4000])
        q_bow = _bow(q_tokens)

        scored: List[PromptExample] = []
        for obj in self._read_lines():
            if meta_source:
                meta = obj.get("meta") or {}
                if not isinstance(meta, dict):
                    continue
                if meta.get("source") != meta_source:
                    continue
            ocr = obj.get("ocr") or ""
            data = obj.get("data") or {}
            if not isinstance(data, dict):
                continue
            sim = _cosine_sim(q_bow, _bow(_tokenize(ocr)))
            if sim >= min_similarity:
                scored.append(PromptExample(ocr=ocr, json_data=data, similarity=sim))

        scored.sort(key=lambda e: e.similarity, reverse=True)
        return scored[: max(k, 0)]


def get_prompt_memory() -> PromptMemory:
    path = PromptMemory.default_path()
    max_ocr_chars = int(os.getenv("PROMPT_EXAMPLES_OCR_CHARS", "1200"))
    max_scan = int(os.getenv("PROMPT_EXAMPLES_MAX_SCAN", "500"))
    return PromptMemory(path, max_ocr_chars=max_ocr_chars, max_examples_scan=max_scan)
