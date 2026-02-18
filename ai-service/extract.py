"""Main extraction module combining OCR, LLM, and rules-based extraction."""

import os
import logging
import datetime
from typing import Dict, Any, Optional

from ocr import extract_text
from llm import extract_with_llm, check_ollama_available
from rules import extract_with_rules
from schemas import InvoiceExtract, ExtractResponse
from prompt_memory import get_prompt_memory

logger = logging.getLogger(__name__)

CONFIDENCE_THRESHOLD = float(os.getenv('CONFIDENCE_THRESHOLD', '0.7'))


def _maybe_dump_ocr_text(text: str, *, ocr_method: str, ocr_confidence: float) -> None:
    """Optionally write raw OCR text to disk for debugging.

    Controlled by env vars:
    - OCR_DEBUG_TO_FILE (default: false)
    - OCR_DEBUG_PATH (default: ./ocr_debug)
    - OCR_DEBUG_MAX_CHARS (default: 20000)
    """
    enabled = os.getenv("OCR_DEBUG_TO_FILE")
    if enabled is None:
        enabled = os.getenv("DEBUG_OCR_TO_FILE", "false")
    if str(enabled).lower() not in ("1", "true", "yes"):
        return
    if not text or not text.strip():
        return

    out_dir = os.getenv("OCR_DEBUG_PATH") or os.getenv("DEBUG_OCR_PATH")
    if not out_dir:
        out_dir = os.path.join(os.path.dirname(__file__), "ocr_debug")
    else:
        # If a relative path is provided (e.g. ./ocr_debug), resolve it relative
        # to the ai-service folder so behavior is stable regardless of cwd.
        if not os.path.isabs(out_dir):
            out_dir = os.path.join(os.path.dirname(__file__), out_dir)
    try:
        os.makedirs(out_dir, exist_ok=True)
    except Exception:
        logger.exception("Failed to create OCR debug directory")
        return

    try:
        max_chars_raw = os.getenv("OCR_DEBUG_MAX_CHARS")
        if max_chars_raw is None:
            max_chars_raw = os.getenv("DEBUG_OCR_MAX_CHARS", "20000")
        max_chars = int(max_chars_raw)
    except Exception:
        max_chars = 20000

    payload = text if len(text) <= max_chars else text[:max_chars] + "\n\n...[truncated]"
    header = (
        f"# ocr_method: {ocr_method}\n"
        f"# ocr_confidence: {round(float(ocr_confidence or 0.0), 3)}\n"
        f"# ts_utc: {datetime.datetime.utcnow().isoformat()}Z\n\n"
    )

    fname = datetime.datetime.utcnow().strftime(f"ocr_%Y%m%dT%H%M%S_%f_{ocr_method}.txt")
    fpath = os.path.join(out_dir, fname)
    try:
        with open(fpath, "w", encoding="utf-8") as f:
            f.write(header)
            f.write(payload)
        logger.info("Wrote OCR debug file: %s", fpath)
    except Exception:
        logger.exception("Failed to write OCR debug file")


def merge_extractions(
    llm_data: Optional[Dict[str, Any]], 
    llm_confidence: float,
    rules_data: Optional[Dict[str, Any]], 
    rules_confidence: float
) -> tuple[Dict[str, Any], float, str]:
    """
    Merge results from LLM and rules-based extraction.
    Prefers LLM results when confidence is higher, fills gaps with rules.
    
    Returns:
        Tuple of (merged_data, confidence, method)
    """
    result = {}
    method = "manual"
    
    # Start with rules data as base
    if rules_data:
        result = dict(rules_data)
        method = "rules"
    
    # Overlay LLM data if available and confident
    if llm_data and llm_confidence > 0:
        method = "ocr+llm" if llm_confidence >= rules_confidence else "rules"
        
        # Log what LLM returned for debugging
        logger.debug(f"LLM data: {llm_data}")
        
        # All fields to merge (including new ones like customerName, subtotal, taxAmount)
        merge_fields = ['supplierName', 'customerName', 'invoiceNumber', 'dateIssued', 'dueDate', 
                        'currency', 'amountTotal', 'subtotal', 'taxAmount', 'contactInfo']
        
        for field in merge_fields:
            llm_value = llm_data.get(field)
            rules_value = result.get(field)
            
            # Prefer LLM if it has a value and is confident
            if llm_value is not None and llm_confidence >= CONFIDENCE_THRESHOLD:
                result[field] = llm_value
            # Fall back to rules if LLM is missing or low confidence
            elif rules_value is not None and llm_value is None:
                result[field] = rules_value
            # Use LLM even with low confidence if rules didn't find anything
            elif llm_value is not None:
                result[field] = llm_value
    
    # Log final merged result
    logger.info(f"Merged result: {result}")
    
    # Calculate final confidence
    final_confidence = max(llm_confidence, rules_confidence)
    
    return result, final_confidence, method


async def extract_invoice_data(file_path: str) -> ExtractResponse:
    """
    Main extraction pipeline:
    1. OCR/text extraction
    2. LLM extraction
    3. Rules-based fallback
    4. Merge and return
    """
    logger.info(f"Starting extraction for: {file_path}")
    
    # Step 1: Extract text from file
    max_pages = int(os.getenv('MAX_PAGES', '5'))
    text, ocr_confidence, ocr_method = extract_text(file_path, max_pages)
    
    if not text or len(text.strip()) < 10:
        logger.warning("No text extracted from file")
        return ExtractResponse(
            data=InvoiceExtract(),
            confidence=0.0,
            method="manual",
            raw={"ocr_method": ocr_method, "text_length": 0},
            error="No text could be extracted from the file"
        )
    
    logger.info(f"Extracted {len(text)} chars using {ocr_method} method")

    # Optional: dump the raw OCR text to disk for inspection
    _maybe_dump_ocr_text(text, ocr_method=ocr_method, ocr_confidence=ocr_confidence)
    
    # Step 2: Rules-based extraction (used as hints + to fill gaps)
    rules_data, rules_confidence = extract_with_rules(text)
    logger.info(f"Rules extraction confidence: {rules_confidence:.2f}")
    logger.info(f"Rules extracted data: {rules_data}")

    # Step 3: Try LLM extraction (with rules hints)
    llm_data = None
    llm_confidence = 0.0
    llm_failed = False
    
    ollama_available = await check_ollama_available()
    if ollama_available:
        try:
            llm_data, llm_confidence = await extract_with_llm(text, hints=rules_data)
            logger.info(f"LLM extraction confidence: {llm_confidence:.2f}")
            logger.info(f"LLM extracted data: {llm_data}")
            if llm_data is None or llm_confidence == 0.0:
                llm_failed = True
                logger.warning("LLM returned no usable data")
        except Exception as e:
            llm_failed = True
            logger.error(f"LLM extraction failed: {e}")
    else:
        llm_failed = True
        logger.warning("Ollama not available, extraction cannot proceed")
    
    # If LLM failed, return an error — do not fall back to rules-only
    if llm_failed:
        # Include partial rules data in the response for debugging,
        # but mark it as an error so the backend sets extraction_failed status
        return ExtractResponse(
            data=InvoiceExtract(
                supplierName=rules_data.get('supplierName') if rules_data else None,
                invoiceNumber=rules_data.get('invoiceNumber') if rules_data else None,
                dateIssued=rules_data.get('dateIssued') if rules_data else None,
                dueDate=rules_data.get('dueDate') if rules_data else None,
                currency=rules_data.get('currency') if rules_data else None,
                amountTotal=rules_data.get('amountTotal') if rules_data else None,
                contactInfo=rules_data.get('contactInfo') if rules_data else None,
            ),
            confidence=0.0,
            method="error",
            raw={
                "ocr_method": ocr_method,
                "ocr_confidence": round(ocr_confidence, 3),
                "llm_confidence": None,
                "rules_confidence": round(rules_confidence, 3) if rules_data else 0.0,
                "text_length": len(text),
                "ollama_available": ollama_available
            },
            error="LLM extraction failed or unavailable. Invoice requires LLM for reliable extraction."
        )

    # Step 4: Merge results
    merged_data, final_confidence, method = merge_extractions(
        llm_data, llm_confidence * ocr_confidence,  # Adjust LLM confidence by OCR quality
        rules_data, rules_confidence * ocr_confidence
    )

    # Optional: auto-learn prompt examples from high-confidence extractions
    if os.getenv("PROMPT_EXAMPLES_AUTO_LEARN", "false").lower() in ("1", "true", "yes"):
        try:
            learn_min = float(os.getenv("PROMPT_EXAMPLES_LEARN_MIN_CONF", "0.85"))
            if final_confidence >= learn_min and merged_data.get("supplierName") and merged_data.get("amountTotal") and merged_data.get("dateIssued"):
                ex_data = {k: merged_data.get(k) for k in ("supplierName", "invoiceNumber", "dateIssued", "dueDate", "currency", "amountTotal", "contactInfo")}
                get_prompt_memory().add_example(
                    ocr_text=text,
                    extracted=ex_data,
                    meta={
                        "method": method,
                        "confidence": round(final_confidence, 3),
                        "ocr_method": ocr_method,
                    },
                )
        except Exception:
            logger.exception("Prompt example auto-learn failed")
    
    # Build response
    invoice_extract = InvoiceExtract(
        supplierName=merged_data.get('supplierName'),
        invoiceNumber=merged_data.get('invoiceNumber'),
        dateIssued=merged_data.get('dateIssued'),
        dueDate=merged_data.get('dueDate'),
        currency=merged_data.get('currency'),
        amountTotal=merged_data.get('amountTotal'),
        contactInfo=merged_data.get('contactInfo')
    )
    
    return ExtractResponse(
        data=invoice_extract,
        confidence=round(final_confidence, 3),
        method=method,
        raw={
            "ocr_method": ocr_method,
            "ocr_confidence": round(ocr_confidence, 3),
            "llm_confidence": round(llm_confidence, 3) if llm_data else None,
            "rules_confidence": round(rules_confidence, 3),
            "text_length": len(text),
            "ollama_available": ollama_available
        }
    )
