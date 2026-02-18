"""DocTR-based OCR module.

This replaces the previous Tesseract/pdfplumber/pdf2image OCR pipeline.

It uses docTR end-to-end OCR (`doctr.models.ocr_predictor`) and supports:
- PDF invoices
- Image invoices (jpg/png/tiff/bmp)

Public API kept compatible with the old module:
- extract_text(file_path, max_pages) -> (text, confidence, method)
"""

import logging
import os
import re
import threading
from pathlib import Path
from typing import Optional, Tuple

logger = logging.getLogger(__name__)


# Lazy-loaded predictor, to avoid re-downloading / re-loading weights per request.
_predictor = None
_predictor_lock = threading.Lock()


def check_doctr_available() -> bool:
    """Return True if docTR (and its runtime deps) are importable."""
    try:
        from doctr.io import DocumentFile  # noqa: F401
        from doctr.models import ocr_predictor  # noqa: F401
        return True
    except Exception:
        return False


def check_tesseract_available() -> bool:
    """Backwards-compatible alias for older code paths.

    Historically this service exposed a `tesseract_available` boolean in health.
    We now run DocTR instead; callers that still check this flag will receive the
    DocTR availability status.
    """
    return check_doctr_available()


def _get_predictor():
    global _predictor
    if _predictor is not None:
        return _predictor
    with _predictor_lock:
        if _predictor is not None:
            return _predictor

        if not check_doctr_available():
            raise RuntimeError("DocTR is not available. Install `python-doctr` and its backend dependencies.")

        from doctr.models import ocr_predictor

        det_arch = os.getenv("DOCTR_DET_ARCH", "db_resnet50")
        reco_arch = os.getenv("DOCTR_RECO_ARCH", "crnn_vgg16_bn")

        predictor = ocr_predictor(det_arch, reco_arch, pretrained=True)

        # Optional device selection (PyTorch)
        # Values: "cpu", "cuda" (or any torch device string)
        device = os.getenv("DOCTR_DEVICE")
        if device:
            try:
                import torch

                predictor = predictor.to(torch.device(device))
            except Exception as e:
                logger.warning("Failed to move DocTR predictor to device '%s': %s", device, e)

        _predictor = predictor
        return _predictor


def _clean_ocr_text(raw_text: str) -> str:
    if not raw_text:
        return ""

    lines = raw_text.split("\n")
    cleaned_lines = []
    for line in lines:
        line = " ".join(line.split())
        if len(line) <= 1:
            continue
        if re.match(r"^[\-=_\.\*\#\~\|\+]+$", line):
            continue
        cleaned_lines.append(line)
    text = "\n".join(cleaned_lines)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _compute_document_confidence(doc) -> float:
    """Compute average word confidence in [0, 1]."""
    confidences = []
    try:
        for page in getattr(doc, "pages", []) or []:
            for block in getattr(page, "blocks", []) or []:
                for line in getattr(block, "lines", []) or []:
                    for word in getattr(line, "words", []) or []:
                        c = getattr(word, "confidence", None)
                        if isinstance(c, (int, float)):
                            confidences.append(float(c))
    except Exception:
        return 0.0

    if not confidences:
        return 0.0
    avg = sum(confidences) / len(confidences)
    return max(0.0, min(1.0, avg))


def extract_text(file_path: str, max_pages: int = 5) -> Tuple[str, float, str]:
    """Main entry point for text extraction: returns (text, confidence, method)."""
    path = Path(file_path)
    if not path.exists():
        logger.error("File not found: %s", file_path)
        return "", 0.0, "error"

    if not check_doctr_available():
        logger.error("DocTR is not available in environment")
        return "", 0.0, "ocr_unavailable"

    ext = path.suffix.lower()
    if ext not in {".pdf", ".png", ".jpg", ".jpeg", ".tiff", ".bmp"}:
        logger.error("Unsupported file type: %s", ext)
        return "", 0.0, "error"

    try:
        from doctr.io import DocumentFile

        if ext == ".pdf":
            pages = DocumentFile.from_pdf(str(path))
            pages = pages[:max_pages] if max_pages and max_pages > 0 else pages
            method = "doctr_pdf"
        else:
            pages = DocumentFile.from_images(str(path))
            method = "doctr_image"

        predictor = _get_predictor()
        result = predictor(pages)

        # docTR provides a built-in render() that returns plain text in reading order
        try:
            text = result.render() or ""
        except Exception:
            # Fallback: export and join values (should rarely be needed)
            exported = result.export()
            text_parts = []
            for page in exported.get("pages", []) if isinstance(exported, dict) else []:
                for block in page.get("blocks", []) or []:
                    for line in block.get("lines", []) or []:
                        words = [w.get("value", "") for w in (line.get("words", []) or [])]
                        words = [w for w in words if w]
                        if words:
                            text_parts.append(" ".join(words))
                    text_parts.append("")
            text = "\n".join(text_parts)

        text = _clean_ocr_text(text)
        conf = _compute_document_confidence(result)
        return text, conf, method
    except Exception as e:
        logger.error("DocTR extraction error: %s", e, exc_info=True)
        return "", 0.0, "error"
