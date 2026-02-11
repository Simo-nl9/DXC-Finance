"""
FastAPI main application for AI service
"""

import os
import logging
from datetime import datetime
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError
import tempfile
import shutil

from schemas import (
    ExtractRequest, ExtractResponse, 
    AnomalyCheckRequest, AnomalyCheckResponse,
    HealthResponse, InvoiceExtract,
    LearnExampleRequest, LearnExampleResponse
)
from extract import extract_invoice_data
from anomalies import check_anomalies
from ocr import check_tesseract_available, extract_text
from llm import check_ollama_available
from prompt_memory import get_prompt_memory

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Load environment variables
from dotenv import load_dotenv
load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    logger.info("AI Service starting up...")
    
    # Check dependencies
    tesseract_ok = check_tesseract_available()
    ollama_ok = await check_ollama_available()

    logger.info(f"Tesseract available: {tesseract_ok}")
    logger.info(f"Ollama available: {ollama_ok}")

    if not tesseract_ok:
        logger.warning("Tesseract/pytesseract not available - OCR features will be limited")
    if not ollama_ok:
        logger.warning("Ollama not available - LLM features will be disabled, using rules fallback")
    
    yield
    
    logger.info("AI Service shutting down...")


app = FastAPI(
    title="Finance Mini-ERP AI Service",
    description="OCR and LLM-based invoice data extraction service",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    tesseract_ok = check_tesseract_available()
    return HealthResponse(
        ok=True,
        timestamp=datetime.now().isoformat(),
        ollama_available=await check_ollama_available(),
        tesseract_available=tesseract_ok
    )


@app.post("/ocr-extract", response_model=ExtractResponse)
async def ocr_extract(
    file: UploadFile = File(None),
    file_path: str = Form(None)
):
    """
    Extract invoice data from uploaded file or file path.
    
    Accepts either:
    - Multipart file upload
    - JSON body with file_path
    """
    temp_file_path = None
    
    try:
        if file:
            # Handle file upload - save to temp location
            suffix = os.path.splitext(file.filename)[1] if file.filename else '.pdf'
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp_file:
                shutil.copyfileobj(file.file, temp_file)
                temp_file_path = temp_file.name
            
            logger.info(f"Processing uploaded file: {file.filename}")
            result = await extract_invoice_data(temp_file_path)
            
        elif file_path:
            # Handle file path
            if not os.path.exists(file_path):
                raise HTTPException(status_code=404, detail=f"File not found: {file_path}")
            
            logger.info(f"Processing file from path: {file_path}")
            result = await extract_invoice_data(file_path)
            
        else:
            raise HTTPException(status_code=400, detail="Either file upload or file_path is required")
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Extraction error: {e}", exc_info=True)
        return ExtractResponse(
            data=InvoiceExtract(),
            confidence=0.0,
            method="error",
            raw=None,
            error=str(e)
        )
    finally:
        # Clean up temp file
        if temp_file_path and os.path.exists(temp_file_path):
            try:
                os.unlink(temp_file_path)
            except Exception:
                pass


@app.post("/ocr-extract-json", response_model=ExtractResponse)
async def ocr_extract_json(request: ExtractRequest):
    """
    Extract invoice data from file path (JSON body).
    """
    if not os.path.exists(request.file_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.file_path}")
    
    try:
        logger.info(f"Processing file from path: {request.file_path}")
        result = await extract_invoice_data(request.file_path)
        return result
    except Exception as e:
        logger.error(f"Extraction error: {e}", exc_info=True)
        return ExtractResponse(
            data=InvoiceExtract(),
            confidence=0.0,
            method="error",
            raw=None,
            error=str(e)
        )


@app.post("/anomaly-check", response_model=AnomalyCheckResponse)
async def anomaly_check(request: AnomalyCheckRequest):
    """
    Check for anomalies in invoice data.
    
    Note: Duplicate and historical amount checks require database access
    and are performed by the Node.js backend. This endpoint handles
    validation rules that don't need database access.
    """
    try:
        result = check_anomalies(
            supplier_name=request.supplierName,
            amount_total=request.amountTotal,
            date_issued=request.dateIssued,
            invoice_number=request.invoiceNumber,
            due_date=request.dueDate,
            currency=request.currency
        )
        return result
    except Exception as e:
        logger.error(f"Anomaly check error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/learn-example", response_model=LearnExampleResponse)
async def learn_example(request: LearnExampleRequest):
    """Feedback endpoint: store a corrected extraction as a prompt example.

    Intended use:
    - After a human corrects an invoice, call this endpoint with the same file path
      and the corrected header fields.
    - The service re-OCRs the file and stores (OCR snippet -> JSON) in JSONL memory.
    """
    if not os.path.exists(request.file_path):
        raise HTTPException(status_code=404, detail=f"File not found: {request.file_path}")

    try:
        max_pages = int(os.getenv('MAX_PAGES', '5'))
        text, ocr_confidence, ocr_method = extract_text(request.file_path, max_pages)

        if not text or len(text.strip()) < 50:
            return LearnExampleResponse(ok=True, stored=False, reason="OCR text too short")

        stored = get_prompt_memory().add_example(
            ocr_text=text,
            extracted=request.data.model_dump(),
            meta={
                "source": "learn-example",
                "ocr_method": ocr_method,
                "ocr_confidence": round(ocr_confidence, 3),
                "meta": request.meta,
            },
        )
        return LearnExampleResponse(ok=True, stored=bool(stored), reason=None if stored else "Duplicate or not stored")
    except Exception as e:
        logger.error(f"Learn-example error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
