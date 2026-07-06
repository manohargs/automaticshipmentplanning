# Packing Planner

This project converts the Excel workbook into a SQLite database and exposes a small web app for two workflows:

1. Pick an item and box option, then see how many items fit in a chosen number of boxes.
2. Enter a required item quantity, then get the most suitable box option and the number of boxes needed.

## Workbook mapping

The importer currently reads these sheets from the copied workbook in [backend/data/source.xlsx](/E:/HelthiumMasterBox/backend/data/source.xlsx):

- `AS-Trade`
- `AS-IB`
- `AS-Key Account`
- `AS-Tender`
- `Endo Budget FY27`

It normalizes the relevant packing columns:

- `Qty per UOM`
- `Pack/Box`
- `PCs/UoM`
- `Units/UoM`
- `PER/BoX`

## Backend

Install and run:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Useful API routes:

- `POST /import`
- `GET /items?query=...`
- `GET /item-options?item_key=...`
- `POST /calculate/capacity`
- `POST /calculate/recommendation`

The SQLite database is written to `backend/data/packaging.db`.

## Frontend

Install and run:

```bash
cd frontend
npm install
npm run dev
```

If your backend runs on a different address, set:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

## Notes

- The original workbook in Downloads was copied into the repo as `backend/data/source.xlsx` so the app has a stable import source.
- `units_per_box` is calculated from the sheet data. For most surgery rows this is `Qty per UOM * Pack/Box`; for Endo it uses `PER/BoX`.
