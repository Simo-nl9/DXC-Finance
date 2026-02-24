# Backend scripts

These scripts are **development utilities** (they are not executed by the backend server in production).

## seedStatsInvoices.js
Generates a large number of **approved** invoices for one organization to help test dashboards/statistics.

Example:
- `node scripts/seedStatsInvoices.js --count 1000 --from 2010-01-01`

Cleanup:
- The script prints a `--delete --tag ...` command to remove seeded invoices.

## sample-invoices-import.csv
A small sample CSV file used to test the **CSV import** feature:
- Upload it from the UI: Dashboard → Upload → "Upload from CSV" (admin only)
- Or call the endpoint: `POST /api/invoices/import-csv`
