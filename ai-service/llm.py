"""LLM module for extracting structured invoice data using GitHub Models.

This module is designed to handle diverse invoice formats by:
- Using a strict schema (keys + types + normalization rules)
- Optionally injecting a few *retrieved* examples (dynamic few-shot), rather than
    hardcoding a growing list of examples in the prompt
- Running a small validation + repair loop when the first pass fails
"""
import os
import json
import logging
import time
import asyncio
import re
import httpx
from typing import Optional, Dict, Any, List, Tuple

from prompt_memory import get_prompt_memory, PromptExample

logger = logging.getLogger(__name__)

# GitHub Models (GitHub AI) configuration
# Uses the GitHub model inference endpoint: https://models.github.ai/inference
DEFAULT_GITHUB_MODELS_ENDPOINT = "https://models.github.ai/inference"
DEFAULT_GITHUB_MODEL = "openai/gpt-4.1"

# LLM provider selection
# This app is configured to use GitHub Models only.
# `LLM_PROVIDER` is kept for compatibility/config visibility, but anything
# other than "github" is ignored.
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "github").strip().lower()

ALLOWED_KEYS: Tuple[str, ...] = (
    "supplierName",
    "invoiceNumber",
    "dateIssued",
    "dueDate",
    "currency",
    "amountTotal",
    "contactInfo",
)

# NOTE: This string is formatted with `str.format(...)`, so any literal braces
# must be escaped as double braces.
BASE_EXTRACTION_PROMPT = """You are an expert invoice data extraction assistant. Extract structured invoice header data from OCR text.

Return ONLY valid JSON (no markdown, no explanations).

Output JSON schema (keys MUST match exactly; use null when unknown):
{{
  "supplierName": string | null,
  "invoiceNumber": string | null,
  "dateIssued": "YYYY-MM-DD" | null,
  "dueDate": "YYYY-MM-DD" | null,
  "currency": "MAD"|"USD"|"EUR"|"GBP"|other ISO code | null,
  "amountTotal": number | null,
  "contactInfo": string | null
}}

Normalization rules:
- Convert ALL dates to YYYY-MM-DD (day-first for formats like 11/02/2030).
- Amounts must be numeric (no currency symbols). Use dot for decimals.
- "amountTotal" is the final amount payable (e.g. Total, Total TTC, Balance Due, Amount Due).
- "supplierName" is the legal entity issuing the invoice and requesting payment.
- "invoiceNumber" is the identifier explicitly labeled as an invoice number (e.g. "Invoice #", "Invoice No", "INVOICE #:" or "#: 12345").

Important supplier rules (do not break these):
- The supplier is the legal entity issuing the invoice.
- The supplier usually appears near VAT number, registration number, legal address, or bank/payment instructions.
- Do NOT confuse customer, hotel, accommodation/property name, or service location with the supplier.
- If multiple company names appear, choose the one associated with payment instructions (e.g., ACCOUNT HOLDER / IBAN / SWIFT) or legal identifiers (VAT/registration).

Disambiguation checklist for "supplierName":
- Prefer the company next to: "VAT", "Registered", "Registration No", "IBAN", "SWIFT", "Account holder", bank name/address.
- Ignore names next to: "Hotel", "Accommodation number", property address/city, reservation statements, guest/service location.
- Platform/marketplace invoices: the platform can be the supplier even if the hotel/property is mentioned elsewhere.

Important invoiceNumber rules (do not break these):
- Prefer values next to labels like: "Invoice", "Invoice #", "Invoice No", "INVOICE #:" or "#:" directly under an INVOICE title.
- Do NOT use "Order ID", "Reservation", "Booking", "Confirmation", "PO" / "Purchase Order" as the invoice number.
- If both an invoice number and an order/reservation id are present, choose the invoice number.
- If multiple invoice-like identifiers appear, prefer the one closest to the INVOICE header and typically shorter/simpler (often numeric).

{examples_block}

{hints_block}

OCR Text:
---
{text}
---

JSON:"""


REPAIR_PROMPT = """You previously extracted JSON from an invoice OCR text, but it failed validation.

Fix the JSON so it matches the required schema and normalization rules.
Return ONLY corrected JSON.

Important supplier rules (do not break these):
- "supplierName" is the legal entity issuing the invoice and requesting payment.
- Prefer the company associated with VAT/registration/bank/payment instructions.
- Do NOT use the hotel/property/accommodation/service location name as "supplierName".

Important invoiceNumber rules (do not break these):
- "invoiceNumber" must come from an explicit invoice label ("Invoice #", "Invoice No", "INVOICE #:" or "#:").
- Do NOT use Order ID / Reservation / Booking / Confirmation / PO as the invoice number.

Validation errors:
{errors}

OCR Text:
---
{text}
---

Previous JSON:
{previous_json}

Corrected JSON:"""


def _format_examples_block(examples: List[PromptExample]) -> str:
    if not examples:
        return "(No prior examples available.)"

    blocks = [
        "Similar past invoices (learn the pattern, do NOT copy values unless they appear in OCR):"
    ]
    for idx, ex in enumerate(examples, start=1):
        # Keep it compact; OCR is already truncated in store.
        try:
            ex_json = json.dumps(ex.json_data, ensure_ascii=False)
        except Exception:
            ex_json = "{}"
        blocks.append(
            f"EXAMPLE {idx}:\nOCR:\n{ex.ocr}\nJSON:\n{ex_json}"  # no braces formatting
        )
    return "\n\n".join(blocks)


def _format_hints_block(hints: Optional[Dict[str, Any]]) -> str:
    if not hints:
        return "(No heuristic hints.)"

    # Only include allowed fields, to avoid confusing the model.
    filtered = {k: hints.get(k) for k in ALLOWED_KEYS if k in hints}
    # Remove None values to keep it short.
    filtered = {k: v for k, v in filtered.items() if v is not None}
    if not filtered:
        return "(No heuristic hints.)"

    return "Heuristic hints from regex/rules (may be wrong; verify against OCR):\n" + json.dumps(
        filtered, ensure_ascii=False
    )


def build_extraction_prompt(
    text: str,
    *,
    examples: Optional[List[PromptExample]] = None,
    hints: Optional[Dict[str, Any]] = None,
) -> str:
    examples_block = _format_examples_block(examples or [])
    hints_block = _format_hints_block(hints)
    return BASE_EXTRACTION_PROMPT.format(
        text=text,
        examples_block=examples_block,
        hints_block=hints_block,
    )


async def call_github_models(prompt: str, timeout: float | None = None) -> Optional[str]:
    """Call GitHub Models chat completions endpoint.

    Auth uses the GitHub token in the `api-key` header (same as AzureKeyCredential).
    Returns the assistant message content string, or None on failure.
    """
    token = os.getenv("GITHUB_TOKEN")
    if not token:
        logger.error("GITHUB_TOKEN is not set; cannot call GitHub Models")
        return None

    if timeout is None:
        try:
            timeout = float(os.getenv("GITHUB_TIMEOUT", "90.0"))
        except Exception:
            timeout = 90.0

    httpx_timeout = httpx.Timeout(
        connect=10.0,
        read=timeout,
        write=30.0,
        pool=60.0,
    )

    endpoint = os.getenv("GITHUB_MODELS_ENDPOINT", DEFAULT_GITHUB_MODELS_ENDPOINT)
    model = os.getenv("GITHUB_MODEL", DEFAULT_GITHUB_MODEL)

    url = f"{endpoint.rstrip('/')}/chat/completions"

    payload = {
        "messages": [
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.0,
        "top_p": 1.0,
        "model": model,
    }

    headers = {
        "api-key": token,
        "authorization": f"Bearer {token}",
        "accept": "application/json",
        "content-type": "application/json",
    }

    try:
        retries = int(os.getenv("GITHUB_RETRIES", "2"))
    except Exception:
        retries = 2
    try:
        backoff = float(os.getenv("GITHUB_BACKOFF", "1.0"))
    except Exception:
        backoff = 1.0

    for attempt in range(retries + 1):
        try:
            start = time.monotonic()
            async with httpx.AsyncClient(timeout=httpx_timeout) as client:
                response = await client.post(url, headers=headers, json=payload)

            duration = time.monotonic() - start

            if response.status_code == 200:
                data = response.json()
                content = (
                    (data.get("choices") or [{}])[0]
                    .get("message", {})
                    .get("content")
                )
                logger.info(f"GitHub Models request success ({duration:.1f}s)")
                return content if isinstance(content, str) else None

            if response.status_code in (429, 500, 502, 503, 504):
                logger.warning(
                    f"GitHub Models transient error {response.status_code}, attempt {attempt + 1}"
                )
                if attempt < retries:
                    await asyncio.sleep(backoff * (2 ** attempt))
                    continue
                logger.error(
                    f"GitHub Models API error after retries: {response.status_code} - {response.text}"
                )
                return None

            logger.error(
                f"GitHub Models API error: {response.status_code} - {response.text}"
            )
            return None

        except httpx.TimeoutException:
            logger.warning(f"GitHub Models request timed out (attempt {attempt + 1})")
            if attempt < retries:
                await asyncio.sleep(backoff * (2 ** attempt))
                continue
            return None
        except Exception as e:
            logger.error(f"GitHub Models request failed: {e}")
            return None


def _effective_provider() -> str:
    # Force GitHub Models.
    return "github"


async def call_llm(prompt: str, timeout: float | None = None) -> Optional[str]:
    return await call_github_models(prompt, timeout=timeout)


def parse_llm_response(response: str) -> Optional[Dict[str, Any]]:
    """
    Parse LLM response and extract JSON.
    Handles cases where LLM adds extra text around JSON.
    """
    if not response:
        return None
    
    # Try to find JSON in the response
    response = response.strip()
    
    # Strip common markdown fences
    if response.startswith("```"):
        # Remove leading fence and optional language
        response = response.split("\n", 1)[1] if "\n" in response else ""
        # Remove trailing fence
        if "```" in response:
            response = response.rsplit("```", 1)[0]
        response = response.strip()

    # Try direct parse first
    try:
        return json.loads(response)
    except json.JSONDecodeError:
        pass
    
    # Try to find JSON object in the response
    start_idx = response.find('{')
    end_idx = response.rfind('}')
    
    if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
        try:
            json_str = response[start_idx:end_idx + 1]
            return json.loads(json_str)
        except json.JSONDecodeError:
            pass
    
    logger.warning(f"Failed to parse LLM response as JSON: {response[:200]}...")
    return None


def _normalize_and_validate(data: Dict[str, Any]) -> tuple[Dict[str, Any], List[str]]:
    """Coerce types + normalize dates/amounts. Returns (normalized, errors)."""
    errors: List[str] = []

    if not isinstance(data, dict):
        return {k: None for k in ALLOWED_KEYS}, ["Response is not a JSON object"]

    # Keep only allowed keys and ensure all keys exist.
    normalized: Dict[str, Any] = {k: data.get(k, None) for k in ALLOWED_KEYS}

    # Coerce empty strings to None
    for k, v in list(normalized.items()):
        if isinstance(v, str) and not v.strip():
            normalized[k] = None

    # supplierName/invoiceNumber/contactInfo -> string-ish
    for k in ("supplierName", "invoiceNumber", "currency", "contactInfo"):
        v = normalized.get(k)
        if v is None:
            continue
        if isinstance(v, (dict, list)):
            # Avoid structured output leaking in
            try:
                normalized[k] = json.dumps(v, ensure_ascii=False)
            except Exception:
                normalized[k] = str(v)
        elif not isinstance(v, str):
            normalized[k] = str(v)

    # Normalize currency
    cur = normalized.get("currency")
    if isinstance(cur, str):
        cur2 = cur.strip().upper()
        # Common OCR variants
        if cur2 in ("DH", "DHS", "DIRHAM", "DIRHAMS"):
            cur2 = "MAD"
        normalized["currency"] = cur2 if cur2 else None

    # Normalize amountTotal
    amt = normalized.get("amountTotal")
    if amt is not None:
        if isinstance(amt, (int, float)):
            normalized["amountTotal"] = float(amt)
        elif isinstance(amt, str):
            try:
                # Reuse robust amount parser from rules without importing at module import time.
                from rules import normalize_amount  # type: ignore

                parsed = normalize_amount(amt)
                normalized["amountTotal"] = parsed
            except Exception:
                normalized["amountTotal"] = None
        else:
            normalized["amountTotal"] = None

    if normalized.get("amountTotal") is not None:
        try:
            if float(normalized["amountTotal"]) < 0:
                errors.append("amountTotal is negative")
        except Exception:
            errors.append("amountTotal is not a valid number")

    # Normalize dates to YYYY-MM-DD
    def _norm_date(value: Any, field: str) -> Optional[str]:
        if value is None:
            return None
        if isinstance(value, str):
            s = value.strip()
            if not s:
                return None
            # Already ISO?
            if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
                return s
            try:
                from dateutil import parser as date_parser

                dt = date_parser.parse(s, dayfirst=True, fuzzy=True)
                if dt.year < 1990 or dt.year > 2100:
                    errors.append(f"{field} year out of range")
                    return None
                return dt.strftime("%Y-%m-%d")
            except Exception:
                errors.append(f"{field} could not be parsed")
                return None
        # Other types
        errors.append(f"{field} must be a string in YYYY-MM-DD")
        return None

    normalized["dateIssued"] = _norm_date(normalized.get("dateIssued"), "dateIssued")
    normalized["dueDate"] = _norm_date(normalized.get("dueDate"), "dueDate")

    # Basic required-ness: backend requires supplierName, amountTotal, dateIssued
    if not normalized.get("supplierName"):
        errors.append("supplierName missing")
    if normalized.get("amountTotal") is None:
        errors.append("amountTotal missing")
    if not normalized.get("dateIssued"):
        errors.append("dateIssued missing")

    # Due date sanity check
    if normalized.get("dateIssued") and normalized.get("dueDate"):
        try:
            from datetime import datetime

            issued = datetime.strptime(normalized["dateIssued"], "%Y-%m-%d")
            due = datetime.strptime(normalized["dueDate"], "%Y-%m-%d")
            if due < issued:
                errors.append("dueDate is before dateIssued")
        except Exception:
            pass

    return normalized, errors


async def _repair_once(text: str, previous: Dict[str, Any], errors: List[str]) -> Optional[Dict[str, Any]]:
    prompt = REPAIR_PROMPT.format(
        errors="\n".join(f"- {e}" for e in errors),
        text=text,
        previous_json=json.dumps(previous, ensure_ascii=False),
    )
    response = await call_llm(prompt)
    if not response:
        return None
    return parse_llm_response(response)


async def extract_with_llm(
    text: str,
    *,
    hints: Optional[Dict[str, Any]] = None,
) -> tuple[Optional[Dict[str, Any]], float]:
    """
    Extract invoice data from text using LLM.
    
    Returns:
        Tuple of (extracted_data, confidence)
    """
    if not text or len(text.strip()) < 20:
        logger.warning("Text too short for LLM extraction")
        return None, 0.0
    
    # Truncate very long text
    max_chars = 4000
    if len(text) > max_chars:
        text = text[:max_chars] + "\n[... truncated ...]"
    
    # Retrieve similar examples (dynamic few-shot)
    examples: List[PromptExample] = []
    if os.getenv("PROMPT_EXAMPLES_ENABLED", "true").lower() in ("1", "true", "yes"):
        try:
            k = int(os.getenv("PROMPT_EXAMPLES_MAX", "3"))
            min_sim = float(os.getenv("PROMPT_EXAMPLES_MIN_SIM", "0.18"))
            # Only use examples that were stored via explicit human feedback (invoice updates).
            examples = get_prompt_memory().retrieve(text, k=k, min_similarity=min_sim, meta_source="learn-example")
        except Exception:
            examples = []

    prompt = build_extraction_prompt(text, examples=examples, hints=hints)

    response = await call_llm(prompt)
    
    if not response:
        return None, 0.0
    
    data0 = parse_llm_response(response)
    if data0 is None:
        return None, 0.0

    data, errors = _normalize_and_validate(data0)

    # Optional repair loop
    repair_attempts = int(os.getenv("LLM_REPAIR_ATTEMPTS", "1"))
    for _ in range(max(repair_attempts, 0)):
        if not errors:
            break
        repaired = await _repair_once(text=text, previous=data, errors=errors)
        if repaired is None:
            break
        data, errors = _normalize_and_validate(repaired)

    if errors:
        # Still return what we have, but drop confidence.
        logger.warning(f"LLM extraction validation errors: {errors}")
    
    # Confidence based on extracted completeness + validation
    core_fields = ["supplierName", "dateIssued", "amountTotal"]
    nice_fields = ["invoiceNumber", "dueDate", "currency", "contactInfo"]

    core_found = sum(1 for f in core_fields if data.get(f) is not None)
    nice_found = sum(1 for f in nice_fields if data.get(f) is not None)

    confidence = (core_found / len(core_fields)) * 0.8 + (nice_found / len(nice_fields)) * 0.2

    # Penalty for validation errors (missing required fields, bad dates, etc.)
    if errors:
        confidence *= max(0.15, 1.0 - 0.15 * min(len(errors), 5))
    
    logger.info(f"LLM extraction completed with confidence: {confidence:.2f}")
    return data, float(confidence)


async def check_llm_available() -> bool:
    """Check whether the configured LLM provider is available."""
    # Avoid a network call on startup; just require a token.
    return bool(os.getenv("GITHUB_TOKEN"))
