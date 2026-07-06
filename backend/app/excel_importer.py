from __future__ import annotations

import json
from dataclasses import dataclass
from math import isfinite
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from openpyxl.worksheet.worksheet import Worksheet

from .database import WORKBOOK_PATH, get_connection, initialize_database


HEADER_ALIASES: dict[str, tuple[str, ...]] = {
    "item_code": ("FG Codes", "Material", "Material code", "FG code"),
    "description": (
        "Material Descrirption",
        "Material description 1",
        "Description",
        "Material description",
        "Product",
    ),
    "uom": ("UOM", "UoM"),
    "qty_per_uom": ("Qty per UOM", "PCs/UoM", "Units/UoM"),
    "pack_per_box": ("Pack/Box", "PER/BoX"),
}


TARGET_SHEETS = {
    "AS-Trade",
    "AS-IB",
    "AS-Key Account",
    "AS-Tender",
    "Endo Budget FY27",
}


@dataclass
class ParsedRow:
    source_sheet: str
    row_number: int
    item_code: str
    description: str
    uom: str | None
    qty_per_uom: float | None
    pack_per_box: float | None
    units_per_box: float
    calculation_method: str
    raw_payload: dict[str, Any]


def import_workbook(workbook_path: Path = WORKBOOK_PATH) -> int:
    initialize_database()
    workbook = load_workbook(workbook_path, data_only=True, keep_links=False)
    parsed_rows: list[ParsedRow] = []

    for sheet_name in workbook.sheetnames:
        if sheet_name not in TARGET_SHEETS:
            continue
        parsed_rows.extend(_parse_sheet(workbook[sheet_name]))

    with get_connection() as connection:
        connection.execute("DELETE FROM packaging_options")
        connection.executemany(
            """
            INSERT INTO packaging_options (
                source_sheet,
                row_number,
                item_code,
                description,
                uom,
                qty_per_uom,
                pack_per_box,
                units_per_box,
                calculation_method,
                raw_payload
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    row.source_sheet,
                    row.row_number,
                    row.item_code,
                    row.description,
                    row.uom,
                    row.qty_per_uom,
                    row.pack_per_box,
                    row.units_per_box,
                    row.calculation_method,
                    json.dumps(row.raw_payload, default=str),
                )
                for row in parsed_rows
            ],
        )

    return len(parsed_rows)


def _parse_sheet(sheet: Worksheet) -> list[ParsedRow]:
    header_row_index, header_map = _find_header_row(sheet)
    if header_row_index is None:
        return []

    parsed_rows: list[ParsedRow] = []
    max_column = sheet.max_column

    for row_number in range(header_row_index + 1, sheet.max_row + 1):
        values = {
            header: sheet.cell(row=row_number, column=column_index).value
            for header, column_index in header_map.items()
        }

        item_code = _clean_text(values.get("item_code"))
        description = _clean_text(values.get("description"))
        if not item_code or not description:
            continue

        uom = _clean_text(values.get("uom"))
        qty_per_uom = _to_number(values.get("qty_per_uom"))
        pack_per_box = _to_number(values.get("pack_per_box"))
        units_per_box, calculation_method = _calculate_units_per_box(
            qty_per_uom=qty_per_uom,
            pack_per_box=pack_per_box,
            uom=uom,
        )
        if units_per_box is None:
            continue

        raw_payload: dict[str, Any] = {}
        for column_index in range(1, max_column + 1):
            header_value = sheet.cell(row=header_row_index, column=column_index).value
            if header_value is None:
                continue
            raw_payload[str(header_value).strip()] = sheet.cell(
                row=row_number,
                column=column_index,
            ).value

        parsed_rows.append(
            ParsedRow(
                source_sheet=sheet.title,
                row_number=row_number,
                item_code=item_code,
                description=description,
                uom=uom,
                qty_per_uom=qty_per_uom,
                pack_per_box=pack_per_box,
                units_per_box=units_per_box,
                calculation_method=calculation_method,
                raw_payload=raw_payload,
            )
        )

    return parsed_rows


def _find_header_row(sheet: Worksheet) -> tuple[int | None, dict[str, int]]:
    for row_number in range(1, min(sheet.max_row, 20) + 1):
        normalized_to_column: dict[str, int] = {}
        for column_index in range(1, sheet.max_column + 1):
            value = sheet.cell(row=row_number, column=column_index).value
            text = _clean_text(value)
            if text:
                normalized_to_column[text.lower()] = column_index

        header_map: dict[str, int] = {}
        for field_name, aliases in HEADER_ALIASES.items():
            for alias in aliases:
                column_index = normalized_to_column.get(alias.lower())
                if column_index is not None:
                    header_map[field_name] = column_index
                    break

        if "item_code" in header_map and "description" in header_map:
            return row_number, header_map

    return None, {}


def _calculate_units_per_box(
    *,
    qty_per_uom: float | None,
    pack_per_box: float | None,
    uom: str | None,
) -> tuple[float | None, str]:
    if qty_per_uom and pack_per_box:
        return qty_per_uom * pack_per_box, "qty_per_uom_x_pack_per_box"

    if pack_per_box:
        return pack_per_box, "pack_per_box"

    if qty_per_uom and (uom or "").strip().upper() in {"BOX", "EA", "PC"}:
        return qty_per_uom, "qty_per_uom"

    return None, "unresolved"


def _clean_text(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _to_number(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not isfinite(number):
        return None
    return number
