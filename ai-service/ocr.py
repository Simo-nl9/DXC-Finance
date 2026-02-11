"""
Tesseract-based OCR module using `pytesseract`, `pdfplumber` and `pdf2image`.

This file replaces a previous PaddleOCR-based implementation. It prefers
native PDF text extraction with `pdfplumber` and falls back to image OCR
via `pytesseract` when pages appear to be scanned.

Enhanced with:
- Image preprocessing (grayscale, contrast, deskew, denoise)
- Optimized Tesseract config for invoices
- Post-processing to clean and structure OCR text
"""

import logging
import os
import re
from pathlib import Path
from typing import Tuple

import pdfplumber
from PIL import Image, ImageEnhance, ImageOps

logger = logging.getLogger(__name__)

# Check for pytesseract availability
try:
    import pytesseract
    from pytesseract import Output as _TESS_OUTPUT
    _tesseract_available = True
except Exception:
    _tesseract_available = False


def _configure_tesseract_cmd() -> None:
    """Configure pytesseract to use a known Tesseract binary when PATH isn't updated."""
    if not _tesseract_available:
        return

    explicit = os.getenv("TESSERACT_CMD")
    if explicit:
        pytesseract.pytesseract.tesseract_cmd = explicit
        return

    # Common Windows install locations (winget/choco/manual)
    candidates = [
        r"C:\\Program Files\\Tesseract-OCR\\tesseract.exe",
        r"C:\\Program Files (x86)\\Tesseract-OCR\\tesseract.exe",
    ]
    for c in candidates:
        if Path(c).exists():
            pytesseract.pytesseract.tesseract_cmd = c
            return


_configure_tesseract_cmd()


# =============================================================================
# IMAGE PREPROCESSING FOR BETTER OCR
# =============================================================================

def _preprocess_image(pil_img: Image.Image) -> Image.Image:
    """
    Apply LIGHT preprocessing to improve OCR quality without destroying layout.
    Heavy preprocessing can merge columns and ruin text detection.
    """
    # Convert to RGB first (some images might be RGBA or P mode)
    if pil_img.mode not in ('RGB', 'L'):
        pil_img = pil_img.convert('RGB')
    
    # Convert to grayscale
    if pil_img.mode != 'L':
        img = pil_img.convert('L')
    else:
        img = pil_img.copy()
    
    # Light contrast enhancement (don't overdo it)
    enhancer = ImageEnhance.Contrast(img)
    img = enhancer.enhance(1.2)
    
    # Resize if image is too small (helps Tesseract accuracy)
    width, height = img.size
    if width < 1500:
        scale_factor = 2000 / width
        new_size = (int(width * scale_factor), int(height * scale_factor))
        img = img.resize(new_size, Image.Resampling.LANCZOS)
    
    # Apply auto-contrast to normalize brightness
    img = ImageOps.autocontrast(img, cutoff=1)
    
    return img


# =============================================================================
# TESSERACT CONFIGURATION
# =============================================================================

# Tesseract page segmentation modes:
# PSM 3 = Fully automatic page segmentation (BEST for invoices with mixed layouts)
# PSM 4 = Assume a single column of text of variable sizes
# PSM 6 = Assume a single uniform block of text (BAD for multi-column)
# PSM 11 = Sparse text - find as much text as possible in no particular order

# Use PSM 3 for automatic layout detection - critical for invoices!
TESSERACT_CONFIG = '--psm 3 --oem 3'


# =============================================================================
# OCR POST-PROCESSING
# =============================================================================

def _clean_ocr_text(raw_text: str) -> str:
    """
    Clean and structure OCR output for better LLM processing.
    """
    if not raw_text:
        return ""
    
    lines = raw_text.split('\n')
    cleaned_lines = []
    
    for line in lines:
        # Remove excessive whitespace
        line = ' '.join(line.split())
        
        # Skip very short garbage lines (single chars, random symbols)
        if len(line) <= 1:
            continue
        
        # Skip lines that are just symbols/noise
        if re.match(r'^[\-=_\.\*\#\~\|\+]+$', line):
            continue
            
        cleaned_lines.append(line)
    
    # Join lines, preserving paragraph breaks (empty lines become single newlines)
    text = '\n'.join(cleaned_lines)
    
    # Remove multiple consecutive newlines
    text = re.sub(r'\n{3,}', '\n\n', text)
    
    return text.strip()


def _structure_invoice_text(text: str) -> str:
    """
    Light structuring of invoice text - just clean it up, don't add metadata
    that might confuse the LLM.
    """
    if not text:
        return ""
    
    # Just return the cleaned text - let the LLM do the interpretation
    return text.strip()


def _tesseract_extract_from_pil(pil_img: Image.Image, preprocess: bool = True) -> Tuple[str, float]:
    """Extract text and approximate confidence from a PIL image using pytesseract.

    Args:
        pil_img: PIL Image to process
        preprocess: Whether to apply image preprocessing (default: True)

    Returns (text, avg_confidence) where confidence is 0.0-1.0.
    """
    if not _tesseract_available:
        return "", 0.0

    # Apply light preprocessing
    if preprocess:
        try:
            pil_img = _preprocess_image(pil_img)
        except Exception as e:
            logger.warning("Image preprocessing failed (%s); using original", e)

    # First, try image_to_string which preserves layout better than image_to_data
    try:
        text = pytesseract.image_to_string(pil_img, config=TESSERACT_CONFIG)
        text = text.strip() if text else ""
    except Exception as e:
        logger.error("pytesseract.image_to_string failed: %s", e)
        return "", 0.0
    
    if not text:
        return "", 0.0
    
    # Get confidence from image_to_data
    avg_conf = 0.5  # Default confidence
    try:
        data = pytesseract.image_to_data(pil_img, output_type=_TESS_OUTPUT.DICT, config=TESSERACT_CONFIG)
        confs = [float(c) / 100.0 for c in data.get('conf', []) if c and float(c) >= 0]
        if confs:
            avg_conf = sum(confs) / len(confs)
    except Exception:
        pass  # Keep default confidence
    
    # Clean the text
    text = _clean_ocr_text(text)
    
    return text, avg_conf


def extract_text_from_pdf(file_path: str, max_pages: int = 5) -> Tuple[str, float, bool]:
    """Extract text from PDF using pdfplumber (native text) or OCR when scanned.

    Returns: (text, confidence, is_scanned)
    """
    try:
        with pdfplumber.open(file_path) as pdf:
            pages = pdf.pages[:max_pages]

            all_text = []
            total_chars = 0

            for page in pages:
                text = page.extract_text() or ""
                all_text.append(text)
                total_chars += len(text.strip())

            combined_text = "\n\n".join(all_text)

            # If there's appreciable native text, return it
            if total_chars > 100:
                logger.info(f"Native PDF text extraction: {total_chars} chars from {len(pages)} pages")
                return combined_text, 0.9, False

            # Otherwise, render pages to images and run Tesseract
            logger.info("PDF appears scanned; using Tesseract OCR for pages")
            try:
                from pdf2image import convert_from_path
            except Exception as e:
                logger.error("pdf2image is required for scanned PDF OCR: %s", e)
                return "", 0.0, True

            # Use higher DPI for better OCR accuracy
            images = convert_from_path(file_path, first_page=1, last_page=max_pages, dpi=300)

            texts = []
            confs = []
            for img in images:
                try:
                    pil_img = img.convert('RGB')
                    # Apply preprocessing and OCR
                    txt, conf = _tesseract_extract_from_pil(pil_img, preprocess=True)
                    if txt:
                        texts.append(txt)
                        confs.append(conf)
                except Exception as e:
                    logger.debug("Tesseract page failure: %s", e)
                    continue

            combined = "\n\n".join(texts)
            
            # Structure the combined text for better LLM processing
            combined = _structure_invoice_text(combined)
            
            avg_conf = sum(confs) / len(confs) if confs else 0.0
            logger.info("Tesseract PDF OCR produced %d chars (conf %.2f)", len(combined), avg_conf)
            return combined, avg_conf, True

    except Exception as e:
        logger.error("PDF extraction error: %s", e)
        return "", 0.0, True


def extract_text_from_image(file_path: str) -> Tuple[str, float]:
    """Extract text from an image file using Tesseract with preprocessing."""
    if not _tesseract_available:
        logger.error("pytesseract not available in environment")
        return "", 0.0

    try:
        img = Image.open(file_path).convert('RGB')
        text, conf = _tesseract_extract_from_pil(img, preprocess=True)
        
        # Structure the text for better LLM processing
        if text:
            text = _structure_invoice_text(text)
        
        return text, conf
    except Exception as e:
        logger.error("Image OCR error: %s", e)
        return "", 0.0


def extract_text(file_path: str, max_pages: int = 5) -> Tuple[str, float, str]:
    """Main entry point for text extraction: returns (text, confidence, method)."""
    path = Path(file_path)
    if not path.exists():
        logger.error("File not found: %s", file_path)
        return "", 0.0, "error"

    ext = path.suffix.lower()
    if ext == ".pdf":
        text, conf, is_scanned = extract_text_from_pdf(file_path, max_pages)
        return text, conf, "ocr" if is_scanned else "native"

    if ext in {".png", ".jpg", ".jpeg", ".tiff", ".bmp"}:
        text, conf = extract_text_from_image(file_path)
        return text, conf, "ocr"

    logger.error("Unsupported file type: %s", ext)
    return "", 0.0, "error"


def check_tesseract_available() -> bool:
    """Return True if pytesseract is importable and tesseract binary is callable."""
    if not _tesseract_available:
        return False
    # Check tesseract command availability
    try:
        res = pytesseract.get_tesseract_version()
        return res is not None
    except Exception:
        return False
