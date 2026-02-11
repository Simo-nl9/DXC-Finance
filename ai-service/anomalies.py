"""
Anomaly detection rules for invoice validation
"""
import os
import logging
from datetime import datetime, timedelta
from typing import List, Optional
from schemas import AnomalyItem, AnomalySummary, AnomalyCheckResponse

logger = logging.getLogger(__name__)


def check_period_anomalies(date_issued_str: str) -> Optional[AnomalyItem]:
    """
    Check for date-related anomalies:
    - Future dates
    - Dates older than 12 months
    """
    if not date_issued_str:
        return None
    
    try:
        date_issued = datetime.strptime(date_issued_str, '%Y-%m-%d')
    except ValueError:
        try:
            from dateutil import parser
            date_issued = parser.parse(date_issued_str)
        except Exception:
            return None
    
    now = datetime.now()
    twelve_months_ago = now - timedelta(days=365)
    
    if date_issued > now:
        return AnomalyItem(
            type='period',
            severity='warn',
            message=f'Invoice date is in the future: {date_issued.strftime("%Y-%m-%d")}',
            details={
                'dateIssued': date_issued.isoformat(),
                'currentDate': now.isoformat(),
                'daysDifference': (date_issued - now).days
            }
        )
    
    if date_issued < twelve_months_ago:
        return AnomalyItem(
            type='period',
            severity='warn',
            message=f'Invoice is older than 12 months: {date_issued.strftime("%Y-%m-%d")}',
            details={
                'dateIssued': date_issued.isoformat(),
                'threshold': twelve_months_ago.isoformat(),
                'monthsOld': round((now - date_issued).days / 30, 1)
            }
        )
    
    return None


def check_anomalies(
    supplier_name: str,
    amount_total: float,
    date_issued: str,
    invoice_number: Optional[str] = None,
    due_date: Optional[str] = None,
    currency: Optional[str] = None
) -> AnomalyCheckResponse:
    """
    Run all anomaly checks.
    
    Note: Duplicate and amount history checks require database access,
    which is handled by the Node.js backend. This endpoint focuses on
    validation rules that don't need database access.
    """
    anomalies = []
    summary = AnomalySummary()
    
    # Period check
    period_anomaly = check_period_anomalies(date_issued)
    if period_anomaly:
        anomalies.append(period_anomaly)
        summary.period = True
    
    # Basic validation checks
    if amount_total is not None and amount_total < 0:
        anomalies.append(AnomalyItem(
            type='amount',
            severity='warn',
            message='Invoice amount is negative',
            details={'amount': amount_total}
        ))
        summary.amount = True
    
    if amount_total is not None and amount_total > 10000000:  # 10 million
        anomalies.append(AnomalyItem(
            type='amount',
            severity='warn',
            message='Invoice amount is unusually large (>10M)',
            details={'amount': amount_total}
        ))
        summary.amount = True
    
    # Due date validation
    if due_date and date_issued:
        try:
            issued = datetime.strptime(date_issued, '%Y-%m-%d')
            due = datetime.strptime(due_date, '%Y-%m-%d')
            if due < issued:
                anomalies.append(AnomalyItem(
                    type='period',
                    severity='warn',
                    message='Due date is before issue date',
                    details={
                        'dateIssued': date_issued,
                        'dueDate': due_date
                    }
                ))
                summary.period = True
        except ValueError:
            pass
    
    return AnomalyCheckResponse(
        anomalies=anomalies,
        summary=summary
    )
