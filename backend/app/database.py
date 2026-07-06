from __future__ import annotations

import sqlite3
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "packaging.db"
WORKBOOK_PATH = DATA_DIR / "source.xlsx"


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database() -> None:
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS packaging_options (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source_sheet TEXT NOT NULL,
                row_number INTEGER NOT NULL,
                item_code TEXT NOT NULL,
                description TEXT NOT NULL,
                uom TEXT,
                qty_per_uom REAL,
                pack_per_box REAL,
                units_per_box REAL NOT NULL,
                calculation_method TEXT NOT NULL,
                raw_payload TEXT NOT NULL,
                UNIQUE(source_sheet, row_number)
            );

            CREATE INDEX IF NOT EXISTS idx_packaging_options_item_code
            ON packaging_options(item_code);

            CREATE INDEX IF NOT EXISTS idx_packaging_options_description
            ON packaging_options(description);
            """
        )
