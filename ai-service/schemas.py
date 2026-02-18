"""Pydantic schemas for AI service request/response models."""

import json
from datetime import date
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator


class InvoiceExtract(BaseModel):
    """Extracted invoice data"""
    supplierName: Optional[str] = Field(None, description="Name of the supplier/vendor")
    invoiceNumber: Optional[str] = Field(None, description="Invoice number/reference")
    dateIssued: Optional[str] = Field(None, description="Invoice issue date (YYYY-MM-DD)")
    dueDate: Optional[str] = Field(None, description="Payment due date (YYYY-MM-DD)")
    currency: Optional[str] = Field(None, description="Currency code (e.g., MAD, EUR, USD)")
    amountTotal: Optional[float] = Field(None, description="Total amount")
    contactInfo: Optional[str] = Field(None, description="Supplier contact information")

    @field_validator("contactInfo", mode="before")
    @classmethod
    def _coerce_contact_info_to_string(cls, value: Any) -> Any:
        # LLM extraction sometimes returns structured bank/contact details as an object.
        # The rest of the app (and Mongo schema) expects a string, so normalize here.
        if value is None or isinstance(value, str):
            return value
        try:
            return json.dumps(value, ensure_ascii=False)
        except TypeError:
            return str(value)


class ExtractRequest(BaseModel):
    """Request for OCR extraction"""
    file_path: str = Field(..., description="Path to the invoice file")


class ExtractResponse(BaseModel):
    """Response from OCR extraction"""
    data: InvoiceExtract
    confidence: float = Field(ge=0, le=1, description="Confidence score 0-1")
    method: str = Field(description="Extraction method used: ocr+llm, ocr, rules, manual")
    raw: Optional[Any] = Field(None, description="Raw extraction data for debugging")
    error: Optional[str] = Field(None, description="Error message if extraction failed")


class AnomalyItem(BaseModel):
    """Single anomaly detection result"""
    type: str = Field(description="Type: duplicate, period, amount")
    severity: str = Field(description="Severity: info, warn, block")
    message: str = Field(description="Human-readable message")
    details: Optional[Any] = Field(None, description="Additional details")


class AnomalySummary(BaseModel):
    """Summary of anomaly checks"""
    duplicate: Optional[bool] = None
    period: Optional[bool] = None
    amount: Optional[bool] = None


class AnomalyCheckRequest(BaseModel):
    """Request for anomaly checking"""
    supplierName: str
    amountTotal: float
    dateIssued: str
    invoiceNumber: Optional[str] = None
    dueDate: Optional[str] = None
    currency: Optional[str] = None


class AnomalyCheckResponse(BaseModel):
    """Response from anomaly checking"""
    anomalies: list[AnomalyItem]
    summary: AnomalySummary


class HealthResponse(BaseModel):
    """Health check response"""
    ok: bool
    timestamp: str
    ollama_available: bool = False
    doctr_available: bool = False
    # Backwards-compatible legacy field name
    tesseract_available: bool = False


class LearnExampleRequest(BaseModel):
    """Request to store a corrected extraction as a prompt example."""
    file_path: str = Field(..., description="Path to the invoice file (PDF/image)")
    data: InvoiceExtract = Field(..., description="Correct invoice header data")
    meta: Optional[Any] = Field(None, description="Optional metadata about who/why this example was added")


class LearnExampleResponse(BaseModel):
    ok: bool
    stored: bool
    reason: Optional[str] = None
