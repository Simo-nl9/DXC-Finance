"""
Rules-based fallback extraction using regex patterns.
Enhanced with line-based extraction and stronger heuristics.
"""
import re
import logging
from typing import Optional, Dict, Any, Tuple, List
from datetime import datetime
from dateutil import parser as date_parser

logger = logging.getLogger(__name__)

# =============================================================================
# TOLERANT DATE PATTERNS
# =============================================================================

DATE_REGEXES = [
    # Standard formats with various separators
    r'\b(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\b',  # DD.MM.YYYY, DD/MM/YY, etc.
    r'\b(\d{4}[./-]\d{1,2}[./-]\d{1,2})\b',    # YYYY-MM-DD, YYYY/MM/DD
    # Month name formats
    r'\b([A-Za-z]{3,9}\s+\d{1,2}\s*,?\s*\d{2,4})\b',  # Mar 06 2012, March 6, 2012
    r'\b(\d{1,2}\s+[A-Za-z]{3,9}\s*,?\s*\d{2,4})\b',  # 06 Mar 2012, 6 March 2012
    # French month names
    r'\b(\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\s+\d{2,4})\b',
]

# Keywords to identify date types
ISSUE_DATE_KEYWORDS = ['date:', 'date ', 'invoice date', 'date de facture', 'issued', 'created', 'invoice']
DUE_DATE_KEYWORDS = ['due', 'échéance', 'echeance', 'payment due', 'payable', 'deadline', 'balance due']

# =============================================================================
# AMOUNT/CURRENCY PATTERNS
# =============================================================================

# Amounts with optional currency prefix/suffix
AMOUNT_RE = re.compile(
    r'(?:[\$€£]|MAD|DH|USD|EUR|GBP)?\s*'  # Optional currency before
    r'([0-9]{1,3}(?:[,.\s][0-9]{3})*(?:[.,]\d{1,2})?)'  # Number with thousands/decimals
    r'\s*(?:[\$€£]|MAD|DH|USD|EUR|GBP)?',  # Optional currency after
    re.IGNORECASE
)

CURRENCY_PATTERNS = [
    (r'\$', 'USD'),
    (r'€', 'EUR'),
    (r'£', 'GBP'),
    (r'\b(?:USD|US\s*Dollars?)\b', 'USD'),
    (r'\b(?:EUR|Euros?)\b', 'EUR'),
    (r'\b(?:GBP|Pounds?)\b', 'GBP'),
    (r'\b(?:MAD|DH|DHs?|Dirhams?)\b', 'MAD'),
]

# =============================================================================
# SUPPLIER DETECTION
# =============================================================================

# Labels that precede supplier names
SUPPLIER_LABELS = ['from:', 'from', 'supplier:', 'supplier', 'vendor:', 'vendor', 
                   'issued by:', 'issued by', 'company:', 'company', 'seller:', 'seller']

# Labels that precede customer names (NOT supplier)
CUSTOMER_LABELS = ['bill to:', 'bill to', 'issued to:', 'issued to', 'ship to:', 'ship to',
                   'customer:', 'customer', 'client:', 'client', 'sold to:', 'sold to']

# Tokens that should NOT be considered as supplier names
NON_SUPPLIER_TOKENS = {
    'subtotal', 'total', 'tax', 'ship', 'balance', 'due', 'invoice', 'date', 
    'amount', 'notes', 'terms', 'ship mode', 'first class', 'standard', 'express',
    'payment', 'bank', 'account', 'description', 'quantity', 'qty', 'rate', 'price',
    'item', 'unit', 'discount', 'shipping', 'vat', 'net', 'gross', 'mode'
}

# Company suffixes that indicate a business name
COMPANY_SUFFIXES = [
    r'S\.?A\.?R\.?L\.?', r'SARL', r'S\.?A\.?', r'SA', r'LLC', r'Ltd\.?', r'Inc\.?', 
    r'Corp\.?', r'Unlimited', r'Limited', r'Co\.?', r'Company', r'Cie', r'Group', 
    r'Services', r'Enterprise', r'Consulting', r'Solutions', r'Studio', r'Agency', 
    r'Media', r'Store', r'Shop', r'Market', r'Tech', r'Digital', r'Global'
]


# =============================================================================
# HELPER FUNCTIONS
# =============================================================================

def normalize_amount(amount_str: str) -> Optional[float]:
    """Convert amount string to float, handling various formats"""
    if not amount_str:
        return None
    
    # Remove currency symbols and spaces
    amount_str = re.sub(r'[\$€£]', '', amount_str)
    amount_str = amount_str.replace(' ', '').strip()
    
    if not amount_str:
        return None
    
    # Detect decimal separator
    has_dot = '.' in amount_str
    has_comma = ',' in amount_str
    
    if has_dot and has_comma:
        # Determine which is decimal based on position
        if amount_str.rfind(',') > amount_str.rfind('.'):
            # European: 1.234,56
            amount_str = amount_str.replace('.', '').replace(',', '.')
        else:
            # US: 1,234.56
            amount_str = amount_str.replace(',', '')
    elif has_comma:
        parts = amount_str.split(',')
        if len(parts) == 2 and len(parts[1]) <= 2:
            # Decimal comma: 1,50
            amount_str = amount_str.replace(',', '.')
        else:
            # Thousand separator: 1,000
            amount_str = amount_str.replace(',', '')
    
    try:
        return float(amount_str)
    except ValueError:
        return None


def normalize_date(date_str: str) -> Optional[str]:
    """Parse date string and return ISO format (YYYY-MM-DD)"""
    if not date_str:
        return None
    
    try:
        # Use dateutil parser with dayfirst=True for European dates
        parsed = date_parser.parse(date_str, dayfirst=True, fuzzy=True)
        # Sanity check: year should be reasonable
        if parsed.year < 1990 or parsed.year > 2100:
            return None
        return parsed.strftime('%Y-%m-%d')
    except Exception:
        return None


def is_valid_supplier_name(name: str) -> bool:
    """Check if extracted name is a valid supplier name"""
    if not name or len(name) < 2 or len(name) > 100:
        return False
    
    name_lower = name.lower().strip()
    
    # Check against non-supplier tokens
    for token in NON_SUPPLIER_TOKENS:
        if name_lower == token or name_lower.startswith(token + ' ') or name_lower.startswith(token + ':'):
            return False
        # Also check if it contains "ship mode" or similar
        if token in name_lower and len(name_lower) < 30:
            return False
    
    # Must have at least one letter
    if not any(c.isalpha() for c in name):
        return False
    
    # Should not be just numbers with some text
    if re.match(r'^[\d\s\-/#:]+$', name):
        return False
    
    return True


def clean_name(name: str) -> str:
    """Clean up extracted name"""
    name = ' '.join(name.split())  # Normalize whitespace
    name = name.split('\n')[0].strip()  # Take first line only
    name = name.rstrip('.,;:')  # Remove trailing punctuation
    return name


# =============================================================================
# LINE-BASED EXTRACTION FUNCTIONS
# =============================================================================

def find_dates_in_lines(lines: List[str]) -> Tuple[Optional[str], Optional[str]]:
    """
    Find issue date and due date from lines.
    Returns (issue_date, due_date) in ISO format.
    """
    found_dates = []  # List of (date_str, iso_date, is_due_date, line_idx)
    
    for idx, line in enumerate(lines):
        line_lower = line.lower()
        
        # Check if this line is about due date
        is_due_context = any(kw in line_lower for kw in DUE_DATE_KEYWORDS)
        is_issue_context = any(kw in line_lower for kw in ISSUE_DATE_KEYWORDS) and not is_due_context
        
        # Find dates in this line
        for pattern in DATE_REGEXES:
            matches = re.findall(pattern, line, re.IGNORECASE)
            for match in matches:
                iso_date = normalize_date(match)
                if iso_date:
                    found_dates.append((match, iso_date, is_due_context, idx))
    
    if not found_dates:
        return None, None
    
    # Separate by context
    due_dates = [d for d in found_dates if d[2]]
    issue_dates = [d for d in found_dates if not d[2]]
    
    issue_date = None
    due_date = None
    
    # Get due date if found
    if due_dates:
        due_date = due_dates[0][1]
    
    # Get issue date
    if issue_dates:
        issue_date = issue_dates[0][1]
    elif found_dates and not due_date:
        # No explicit issue date context, use first date found
        issue_date = found_dates[0][1]
    elif found_dates:
        # Have due date, use another date as issue
        for d in found_dates:
            if d[1] != due_date:
                issue_date = d[1]
                break
    
    return issue_date, due_date


def find_amounts_in_lines(lines: List[str]) -> Tuple[Optional[float], Optional[float], Optional[float]]:
    """
    Find total, subtotal, and tax amounts from lines.
    Returns (total, subtotal, tax)
    """
    total = None
    subtotal = None
    tax = None
    all_amounts = []
    
    for line in lines:
        line_lower = line.lower()
        
        # Extract amounts from this line
        amount_matches = AMOUNT_RE.findall(line)
        
        for match in amount_matches:
            amount = normalize_amount(match)
            if amount and amount > 0:
                all_amounts.append((amount, line_lower))
                
                # Check context - prefer explicit "Total:" label
                if re.search(r'\btotal\b', line_lower) and 'subtotal' not in line_lower and 'sub-total' not in line_lower:
                    if total is None or amount > total:
                        total = amount
                elif 'subtotal' in line_lower or 'sub-total' in line_lower or 'sub total' in line_lower:
                    subtotal = amount
                elif 'tax' in line_lower or 'vat' in line_lower or 'tva' in line_lower:
                    if 'rate' not in line_lower and '%' not in line_lower:  # Not tax rate
                        tax = amount
    
    # If no labeled total found, look for "Balance Due" or largest amount
    if total is None:
        for amount, context in all_amounts:
            if 'balance' in context and 'due' in context:
                total = amount
                break
        
        # Still no total? Use largest amount
        if total is None and all_amounts:
            total = max(a[0] for a in all_amounts)
    
    return total, subtotal, tax


def find_currency_in_lines(lines: List[str]) -> Optional[str]:
    """Find currency from lines"""
    text = '\n'.join(lines)
    
    for pattern, currency in CURRENCY_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            return currency
    
    return None


def find_invoice_number_in_lines(lines: List[str]) -> Optional[str]:
    """Find invoice number from lines"""
    patterns = [
        r'(?:invoice\s*(?:no|number|#|num)?|inv|facture)[\s#:.\-]*([A-Z0-9][A-Z0-9\-/]*\d)',
        r'#\s*(\d{4,})',  # #12345
        r'(?:order\s*id|ref|reference)[\s:]*([A-Z0-9][A-Z0-9\-/]+)',
    ]
    
    for line in lines:
        for pattern in patterns:
            match = re.search(pattern, line, re.IGNORECASE)
            if match:
                result = match.group(1).strip()
                if len(result) >= 2:
                    logger.debug(f"Found invoice number '{result}' in line: {line[:50]}")
                    return result
    
    return None


def find_supplier_in_lines(lines: List[str]) -> Optional[str]:
    """
    Find supplier name from lines using multiple strategies.
    """
    # Strategy 1: Look for company with known suffixes
    suffix_pattern = r'([A-Z][A-Za-z0-9\s&\-\']+(?:' + '|'.join(COMPANY_SUFFIXES) + r'))\b'
    
    for line in lines[:20]:  # Check first 20 lines
        # Skip lines that are clearly customer/shipping info
        line_lower = line.lower()
        if any(label in line_lower for label in CUSTOMER_LABELS):
            continue
        if any(token in line_lower for token in NON_SUPPLIER_TOKENS):
            continue
            
        matches = re.findall(suffix_pattern, line, re.IGNORECASE)
        for match in matches:
            name = clean_name(match)
            if is_valid_supplier_name(name):
                logger.debug(f"Found supplier via suffix: {name}")
                return name
    
    # Strategy 2: Look for supplier-related labels
    for idx, line in enumerate(lines):
        line_lower = line.lower()
        
        # Skip if this is a customer label
        if any(label in line_lower for label in CUSTOMER_LABELS):
            continue
        
        for label in SUPPLIER_LABELS:
            if label in line_lower:
                # Try to get value from same line after colon
                if ':' in line:
                    parts = line.split(':', 1)
                    if len(parts) > 1 and parts[1].strip():
                        name = clean_name(parts[1])
                        if is_valid_supplier_name(name):
                            logger.debug(f"Found supplier via label: {name}")
                            return name
                
                # Try next line
                if idx + 1 < len(lines):
                    name = clean_name(lines[idx + 1])
                    if is_valid_supplier_name(name):
                        logger.debug(f"Found supplier via next line: {name}")
                        return name
    
    # Strategy 3: First capitalized multi-word line (likely company name at top)
    for line in lines[:8]:  # Check first 8 lines
        line = line.strip()
        if not line or len(line) < 3:
            continue
        
        # Skip lines with invoice-related keywords
        line_lower = line.lower()
        skip_keywords = ['invoice', 'date:', 'bill to', 'ship to', 'issued to', '#', 'order', 
                         'balance', 'due', 'total', 'mode', 'class']
        if any(kw in line_lower for kw in skip_keywords):
            continue
        
        words = line.split()
        if 1 <= len(words) <= 4:
            # Check if it looks like a company name
            alpha_words = [w for w in words if len(w) > 0 and w[0].isalpha()]
            if alpha_words:
                caps_ratio = sum(1 for w in alpha_words if w[0].isupper()) / len(alpha_words)
                if caps_ratio >= 0.5:
                    name = clean_name(line)
                    if is_valid_supplier_name(name):
                        logger.debug(f"Found supplier via top line: {name}")
                        return name
    
    return None


def find_customer_in_lines(lines: List[str]) -> Optional[str]:
    """Find customer name from lines"""
    for idx, line in enumerate(lines):
        line_lower = line.lower()
        
        for label in CUSTOMER_LABELS:
            if label in line_lower:
                # Try to get value from same line after colon
                if ':' in line:
                    parts = line.split(':', 1)
                    if len(parts) > 1 and parts[1].strip():
                        name = clean_name(parts[1])
                        if is_valid_supplier_name(name):  # Same validation
                            return name
                
                # Try next line
                if idx + 1 < len(lines):
                    name = clean_name(lines[idx + 1])
                    if is_valid_supplier_name(name):
                        return name
    
    return None


# =============================================================================
# MAIN EXTRACTION FUNCTION
# =============================================================================

def extract_with_rules(text: str) -> Tuple[Dict[str, Any], float]:
    """
    Main function to extract invoice data using rule-based patterns.
    Uses line-based extraction for better accuracy.
    
    Returns:
        Tuple of (Dictionary with extracted fields, confidence score)
    """
    if not text:
        return {}, 0.0
    
    # Split into lines for line-based extraction
    lines = [line.strip() for line in text.split('\n') if line.strip()]
    
    logger.debug(f"Rules extraction starting, {len(lines)} lines")
    
    # Extract all fields
    date_issued, due_date = find_dates_in_lines(lines)
    total, subtotal, tax = find_amounts_in_lines(lines)
    supplier = find_supplier_in_lines(lines)
    customer = find_customer_in_lines(lines)
    invoice_num = find_invoice_number_in_lines(lines)
    currency = find_currency_in_lines(lines)
    
    result = {
        'supplierName': supplier,
        'customerName': customer,
        'invoiceNumber': invoice_num,
        'dateIssued': date_issued,
        'dueDate': due_date,  # Can be None - that's OK
        'currency': currency,
        'amountTotal': total,
        'subtotal': subtotal,
        'taxAmount': tax,
        'contactInfo': None
    }
    
    # Log what we found
    logger.info(f"Rules extracted: supplier={supplier}, customer={customer}, invoice={invoice_num}, "
                f"date={date_issued}, due={due_date}, currency={currency}, total={total}")
    
    # Calculate confidence based on core fields found
    # Due date is optional, so don't penalize for missing it
    core_fields = ['supplierName', 'invoiceNumber', 'dateIssued', 'amountTotal']
    found = sum(1 for f in core_fields if result.get(f) is not None)
    
    # Base confidence from core fields (max 0.7 for rules)
    confidence = (found / len(core_fields)) * 0.7
    
    # Bonus for having currency
    if result.get('currency'):
        confidence = min(confidence + 0.05, 0.75)
    
    logger.info(f"Rules extraction: {found}/{len(core_fields)} core fields, confidence: {confidence:.2f}")
    
    return result, confidence
