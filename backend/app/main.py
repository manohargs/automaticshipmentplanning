from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

from openpyxl import load_workbook

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .freight_rules import (
    FREIGHT_RULES,
    ODA_DISTANCE_BANDS,
    ODA_WEIGHT_BANDS,
)
from .models import (
    BatchCartonRecommendationItem,
    BatchCartonRecommendationRequest,
    BatchCartonRecommendationResponse,
    BoxCombinationLine,
    CartonLineResult,
    CartonOption,
    CartonRecommendationRequest,
    CartonRecommendationResponse,
    LoginRequest,
    LoginResponse,
    OptimizationSummary,
    ProductOption,
    FreightCalculationRequest,
    FreightCalculationResponse,
    FreightCarrierModeOption,
    FreightCarrierOption,
    FreightOptionsResponse,
    FreightChargeLine,
    ShipmentFreightOption,
    ShipmentPlannerRequest,
    ShipmentPlannerResponse,
    ShipmentSummary,
)

APP_TOKEN = "admin-session-token"
WORKBOOK_PATH = Path(__file__).resolve().parents[1] / "data" / "source.xlsx"
FIT_MATRIX_PATH = Path.home() / "Downloads" / "FG accomadation details carton wise.xlsx"
PRODUCT_SHEETS = [
    "AS-Trade",
    "AS-IB",
    "AS-Key Account",
    "AS-Tender",
    "Endo Budget FY27",
]
DEFAULT_BOX_COSTS = {
    10: 10.0,
    15: 12.0,
    20: 14.0,
    30: 18.0,
    60: 28.0,
    100: 40.0,
}
RAW_CARTONS = [
    ("1000002195", "10'S MASTER CARTON", "33X14X15 CM", 10, (33.0, 14.0, 15.0)),
    ("1000001103", "15'S MASTER CARTON", "33X21X15 CM", 15, (33.0, 21.0, 15.0)),
    ("1000001101", "20'S MASTER CARTON", "34X28X16 CM", 20, (34.0, 28.0, 16.0)),
    ("1000001104", "30'S MASTER CARTON", "33X21X29 CM", 30, (33.0, 21.0, 29.0)),
    ("1000000665", "60'S MASTER CARTONS", "35X33X29.5 CM", 60, (35.0, 33.0, 29.5)),
    ("1000000722", "100'S MASTER CARTONS", "58X35X35 CM", 100, (58.0, 35.0, 35.0)),
]


@dataclass(frozen=True)
class SupportedBoxEntry:
    carton: CartonOption
    fit_quantity: int
    cost: float


@dataclass
class CombinationCandidate:
    total_cost: float
    total_boxes: int
    capacity: int
    counts: tuple[int, ...]


def _to_carton_option(
    material_code: str,
    material_description: str,
    dimensions: str,
    capacity: int,
    size_cm: tuple[float, float, float],
) -> CartonOption:
    length, width, height = size_cm
    return CartonOption(
        material_code=material_code,
        material_description=material_description,
        dimensions=dimensions,
        capacity=capacity,
        dimensions_cm=size_cm,
        volume_cc=length * width * height,
        estimated_cost=DEFAULT_BOX_COSTS[capacity],
    )


CARTON_OPTIONS = [_to_carton_option(*raw_carton) for raw_carton in RAW_CARTONS]
FIT_MATRIX: dict[str, dict[int, int]] = {}
PRODUCT_OPTIONS: list[ProductOption] = []
app = FastAPI(title="FG Carton Recommender API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _load_product_options() -> list[ProductOption]:
    if not WORKBOOK_PATH.exists():
        return []

    workbook = load_workbook(WORKBOOK_PATH, data_only=True, read_only=True)
    product_map: dict[str, ProductOption] = {}

    for sheet_name in PRODUCT_SHEETS:
        if sheet_name not in workbook.sheetnames:
            continue

        sheet = workbook[sheet_name]
        header_row = None
        code_index = None
        name_index = None

        for row_number, row in enumerate(
            sheet.iter_rows(min_row=1, max_row=20, values_only=True),
            start=1,
        ):
            normalized = {
                str(value).strip().lower(): index
                for index, value in enumerate(row)
                if value is not None and str(value).strip()
            }
            code_index = normalized.get("fg codes")
            code_index = code_index if code_index is not None else normalized.get("material")
            code_index = code_index if code_index is not None else normalized.get("material code")
            code_index = code_index if code_index is not None else normalized.get("fg code")

            name_index = normalized.get("material descrirption")
            name_index = name_index if name_index is not None else normalized.get("material description 1")
            name_index = name_index if name_index is not None else normalized.get("description")

            if code_index is not None and name_index is not None:
                header_row = row_number
                break

        if header_row is None or code_index is None or name_index is None:
            continue

        for row in sheet.iter_rows(min_row=header_row + 1, values_only=True):
            code = row[code_index] if code_index < len(row) else None
            name = row[name_index] if name_index < len(row) else None
            if code is None or name is None:
                continue

            product_code = str(code).strip()
            product_name = str(name).strip()
            if not product_code or not product_name:
                continue

            key = product_code.upper()
            if key in product_map:
                continue

            product_map[key] = ProductOption(
                product_code=product_code,
                product_name=product_name,
                display_name=f"{product_code} - {product_name}",
            )

    return sorted(product_map.values(), key=lambda item: item.display_name.lower())


def _load_fit_matrix() -> dict[str, dict[int, int]]:
    if not FIT_MATRIX_PATH.exists():
        return {}

    workbook = load_workbook(FIT_MATRIX_PATH, data_only=True, read_only=True)
    sheet = workbook[workbook.sheetnames[0]]
    rows = list(sheet.iter_rows(min_row=1, values_only=True))
    if not rows:
        return {}

    headers = list(rows[0])
    capacities = [int(value) for value in headers[1:] if value is not None]
    fit_matrix: dict[str, dict[int, int]] = {}

    for row in rows[1:]:
        if not row or row[0] is None:
            continue
        product_code = str(row[0]).strip().upper()
        if not product_code:
            continue

        per_box_fit: dict[int, int] = {}
        for index, capacity in enumerate(capacities, start=1):
            value = row[index] if index < len(row) else None
            try:
                per_box_fit[capacity] = int(value) if value is not None else 0
            except (TypeError, ValueError):
                per_box_fit[capacity] = 0
        fit_matrix[product_code] = per_box_fit

    return fit_matrix


def _merge_fit_matrix_codes(
    product_options: list[ProductOption],
    fit_matrix: dict[str, dict[int, int]],
) -> list[ProductOption]:
    master_by_code = {option.product_code.upper(): option for option in product_options}
    merged: dict[str, ProductOption] = {}

    for product_code in fit_matrix:
        if product_code in master_by_code:
            merged[product_code] = master_by_code[product_code]
        else:
            merged[product_code] = ProductOption(
                product_code=product_code,
                product_name=product_code,
                display_name=f"{product_code} - A Record Code",
            )

    return sorted(merged.values(), key=lambda item: item.display_name.lower())


def _resolve_product_code(product_name: str) -> str:
    normalized = product_name.strip()
    if " - " in normalized:
        return normalized.split(" - ", maxsplit=1)[0].strip().upper()
    return normalized.upper()


def _resolve_costs(box_costs: dict[str, float] | None) -> dict[int, float]:
    resolved = dict(DEFAULT_BOX_COSTS)
    if not box_costs:
        return resolved

    for key, value in box_costs.items():
        try:
            capacity = int(key)
            cost = float(value)
        except (TypeError, ValueError):
            continue
        if capacity in resolved and cost > 0:
            resolved[capacity] = cost
    return resolved


def _bigger_box_preference(counts: tuple[int, ...]) -> tuple[int, ...]:
    # Prefer more larger boxes only after box count and waste are already tied.
    return tuple(-count for count in reversed(counts))


def _is_better_same_capacity(
    candidate: CombinationCandidate,
    existing: CombinationCandidate,
) -> bool:
    if candidate.total_boxes != existing.total_boxes:
        return candidate.total_boxes < existing.total_boxes
    return _bigger_box_preference(candidate.counts) < _bigger_box_preference(existing.counts)


def _is_better_final_candidate(
    candidate: CombinationCandidate,
    existing: CombinationCandidate,
    required_quantity: int,
) -> bool:
    if candidate.total_boxes != existing.total_boxes:
        return candidate.total_boxes < existing.total_boxes

    candidate_waste = candidate.capacity - required_quantity
    existing_waste = existing.capacity - required_quantity
    if candidate_waste != existing_waste:
        return candidate_waste < existing_waste
    return _bigger_box_preference(candidate.counts) < _bigger_box_preference(existing.counts)


def _supported_box_entries(
    product_name: str,
    box_costs: dict[str, float] | None,
) -> list[SupportedBoxEntry]:
    product_code = _resolve_product_code(product_name)
    fit_row = FIT_MATRIX.get(product_code, {})
    costs = _resolve_costs(box_costs)
    supported = [
        SupportedBoxEntry(
            carton=carton,
            fit_quantity=fit_row.get(carton.capacity, 0),
            cost=costs[carton.capacity],
        )
        for carton in CARTON_OPTIONS
        if fit_row.get(carton.capacity, 0) > 0
    ]
    if not supported:
        raise HTTPException(
            status_code=400,
            detail=f"No carton-fit mapping found for product code '{product_code}'.",
        )
    return supported


def _find_optimal_combination(
    product_name: str,
    quantity: int,
    box_costs: dict[str, float] | None,
) -> tuple[list[BoxCombinationLine], OptimizationSummary, CartonOption]:
    supported = _supported_box_entries(product_name, box_costs)
    max_fit = max(entry.fit_quantity for entry in supported)
    limit = quantity + max_fit - 1
    dp: list[CombinationCandidate | None] = [None] * (limit + 1)
    zero_counts = tuple(0 for _ in supported)
    dp[0] = CombinationCandidate(total_cost=0.0, total_boxes=0, capacity=0, counts=zero_counts)

    for capacity in range(limit + 1):
        current = dp[capacity]
        if current is None:
            continue
        for index, entry in enumerate(supported):
            next_capacity = capacity + entry.fit_quantity
            if next_capacity > limit:
                continue
            next_counts = list(current.counts)
            next_counts[index] += 1
            candidate = CombinationCandidate(
                total_cost=current.total_cost + entry.cost,
                total_boxes=current.total_boxes + 1,
                capacity=next_capacity,
                counts=tuple(next_counts),
            )
            existing = dp[next_capacity]
            if existing is None or _is_better_same_capacity(candidate, existing):
                dp[next_capacity] = candidate

    best: CombinationCandidate | None = None
    for capacity in range(quantity, limit + 1):
        candidate = dp[capacity]
        if candidate is None:
            continue
        if best is None or _is_better_final_candidate(candidate, best, quantity):
            best = candidate

    if best is None:
        raise HTTPException(status_code=400, detail="Could not build a valid carton combination.")

    combination: list[BoxCombinationLine] = []
    for count, entry in zip(best.counts, supported):
        if count <= 0:
            continue
        combination.append(
            BoxCombinationLine(
                carton=entry.carton,
                fit_quantity=entry.fit_quantity,
                box_count=count,
                total_units_packed=count * entry.fit_quantity,
                total_cost=round(count * entry.cost, 2),
            )
        )

    combination.sort(key=lambda line: line.carton.capacity, reverse=True)
    summary = OptimizationSummary(
        strategy="mixed_box_cost_optimizer",
        total_cost=round(best.total_cost, 2),
        total_boxes=best.total_boxes,
        total_capacity=best.capacity,
        leftover_capacity=best.capacity - quantity,
        explanation=(
            "Mixed-box optimizer selected the fewest total boxes first, "
            "then least waste, and finally preferred larger boxes on ties."
        ),
    )
    recommended_carton = combination[0].carton
    return combination, summary, recommended_carton


def _build_carton_breakdown(
    product_name: str,
    quantity: int,
    box_costs: dict[str, float] | None,
) -> list[CartonLineResult]:
    product_code = _resolve_product_code(product_name)
    fit_row = FIT_MATRIX.get(product_code, {})
    costs = _resolve_costs(box_costs)
    return [
        CartonLineResult(
            carton=CartonOption(**{**carton.model_dump(), "estimated_cost": costs[carton.capacity]}),
            fit_quantity=fit_row.get(carton.capacity, 0),
            is_supported=fit_row.get(carton.capacity, 0) > 0,
            cartons_required=(
                math.ceil(quantity / fit_row[carton.capacity]) if fit_row.get(carton.capacity, 0) > 0 else 0
            ),
            total_capacity=(
                math.ceil(quantity / fit_row[carton.capacity]) * fit_row[carton.capacity]
                if fit_row.get(carton.capacity, 0) > 0
                else 0
            ),
            leftover_capacity=(
                (math.ceil(quantity / fit_row[carton.capacity]) * fit_row[carton.capacity]) - quantity
                if fit_row.get(carton.capacity, 0) > 0
                else 0
            ),
            total_cost=(
                round(math.ceil(quantity / fit_row[carton.capacity]) * costs[carton.capacity], 2)
                if fit_row.get(carton.capacity, 0) > 0
                else 0.0
            ),
        )
        for carton in sorted(CARTON_OPTIONS, key=lambda item: item.capacity)
    ]


def _ranked_single_box_alternatives(
    product_name: str,
    quantity: int,
    box_costs: dict[str, float] | None,
) -> list[CartonOption]:
    product_code = _resolve_product_code(product_name)
    fit_row = FIT_MATRIX.get(product_code, {})
    costs = _resolve_costs(box_costs)
    supported = [carton for carton in CARTON_OPTIONS if fit_row.get(carton.capacity, 0) > 0]
    return sorted(
        [CartonOption(**{**carton.model_dump(), "estimated_cost": costs[carton.capacity]}) for carton in supported],
        key=lambda carton: (
            math.ceil(quantity / fit_row[carton.capacity]),
            (math.ceil(quantity / fit_row[carton.capacity]) * fit_row[carton.capacity]) - quantity,
            math.ceil(quantity / fit_row[carton.capacity]),
            carton.volume_cc,
        ),
    )


def _format_option_label(raw: str) -> str:
    replacements = {
        "jk": "J&K",
        "oda": "ODA",
        "tci": "TCI",
    }
    words = raw.replace("_", " ").split()
    normalized_words: list[str] = []
    for word in words:
        lowered = word.lower()
        normalized_words.append(replacements.get(lowered, word.title()))
    return " ".join(normalized_words)


def _freight_options() -> FreightOptionsResponse:
    carriers: list[FreightCarrierOption] = []
    for carrier in FREIGHT_RULES.values():
        modes = [
            FreightCarrierModeOption(
                key=mode.key,
                label=mode.label,
                origins=[f"{origin_key}::{origin_label}" for origin_key, origin_label in mode.origins.items()],
                destinations=[
                    f"{destination_key}::{_format_option_label(destination_key)}"
                    for destination_key in mode.destinations.keys()
                ],
                serviceability=mode.charge_rule.serviceability,
                volumetric_label=mode.charge_rule.volumetric_label,
                notes=mode.charge_rule.remarks,
            )
            for mode in carrier.modes.values()
        ]
        carriers.append(
            FreightCarrierOption(
                key=carrier.key,
                label=carrier.label,
                contract_type=carrier.contract_type,
                notes=carrier.notes,
                modes=modes,
            )
        )
    return FreightOptionsResponse(carriers=carriers)


def _resolve_freight_rule(
    carrier_key: str,
    mode_key: str,
):
    carrier = FREIGHT_RULES.get(carrier_key)
    if carrier is None:
        raise HTTPException(status_code=400, detail=f"Unknown carrier '{carrier_key}'.")

    mode = carrier.modes.get(mode_key)
    if mode is None:
        raise HTTPException(status_code=400, detail=f"Unknown mode '{mode_key}' for carrier '{carrier.label}'.")
    return carrier, mode


def _calculate_volumetric_weight(length_cm: float, width_cm: float, height_cm: float, divisor: float | None, multiplier: float) -> float:
    if divisor is None or divisor <= 0:
        return 0.0
    return round(((length_cm * width_cm * height_cm) / divisor) * multiplier, 3)


def _calculate_volumetric_weight_from_volume(volume_cc: float, divisor: float | None, multiplier: float) -> float:
    if divisor is None or divisor <= 0:
        return 0.0
    return round((volume_cc / divisor) * multiplier, 3)


def _lookup_oda_matrix(distance_km: float, chargeable_weight_kg: float) -> float:
    column_index = None
    for index, (lower, upper) in enumerate(ODA_WEIGHT_BANDS):
        if lower <= chargeable_weight_kg <= upper:
            column_index = index
            break
    if column_index is None:
        column_index = len(ODA_WEIGHT_BANDS)

    for lower, upper, row in ODA_DISTANCE_BANDS:
        if lower <= distance_km <= upper:
            value = row[column_index]
            if column_index == len(ODA_WEIGHT_BANDS):
                return round(float(value) * chargeable_weight_kg, 2)
            return round(float(value), 2)
    return 0.0


def _calculate_freight(payload: FreightCalculationRequest) -> FreightCalculationResponse:
    carrier, mode = _resolve_freight_rule(payload.carrier_key, payload.mode_key)
    if payload.origin_key not in mode.origins:
        raise HTTPException(status_code=400, detail=f"Origin '{payload.origin_key}' is not available for {carrier.label}.")
    if payload.destination_key not in mode.destinations:
        raise HTTPException(
            status_code=400,
            detail=f"Destination '{payload.destination_key}' is not configured for {carrier.label}.",
        )

    destination_group = mode.destinations[payload.destination_key]
    origin_rates = mode.rate_matrix.get(payload.origin_key)
    if origin_rates is None:
        raise HTTPException(status_code=400, detail=f"No rate matrix found for origin '{payload.origin_key}'.")

    rate_lookup_key = payload.destination_key if payload.destination_key in origin_rates else destination_group
    if rate_lookup_key not in origin_rates:
        raise HTTPException(
            status_code=400,
            detail=f"No freight rate found for destination '{payload.destination_key}'.",
        )

    charge_rule = mode.charge_rule
    volume_cc = payload.length_cm * payload.width_cm * payload.height_cm
    volumetric_weight = _calculate_volumetric_weight_from_volume(
        volume_cc,
        charge_rule.volumetric_divisor,
        charge_rule.volumetric_multiplier,
    )
    chargeable_weight = max(payload.actual_weight_kg, volumetric_weight, charge_rule.minimum_weight_kg)
    rate_per_kg = origin_rates[rate_lookup_key]
    raw_freight = round(chargeable_weight * rate_per_kg, 2)
    base_freight = max(raw_freight, charge_rule.minimum_amount)
    fuel_surcharge = round(base_freight * charge_rule.fuel_percent / 100, 2)
    fov_charge = 0.0
    if payload.invoice_value > 0 and charge_rule.fov_percent > 0:
        fov_charge = max(round(payload.invoice_value * charge_rule.fov_percent / 100, 2), charge_rule.fov_minimum)
    elif charge_rule.fov_minimum > 0 and charge_rule.fov_percent > 0:
        fov_charge = charge_rule.fov_minimum

    oda_charge = 0.0
    notes: list[str] = [carrier.notes]
    if charge_rule.remarks:
        notes.append(charge_rule.remarks)
    if payload.oda_applicable:
        if charge_rule.oda_mode == "matrix":
            if payload.distance_km is None:
                raise HTTPException(status_code=400, detail="Distance in km is required for TCI ODA calculation.")
            oda_charge = _lookup_oda_matrix(payload.distance_km, chargeable_weight)
        elif charge_rule.oda_flat is not None:
            oda_charge = charge_rule.oda_flat

    total_amount = round(base_freight + fuel_surcharge + charge_rule.docket_charge + fov_charge + oda_charge, 2)
    charge_lines = [
        FreightChargeLine(
            label="Base Freight",
            amount=round(base_freight, 2),
            explanation=f"Rate {rate_per_kg:.2f} per kg on chargeable weight {chargeable_weight:.2f} kg.",
        ),
        FreightChargeLine(
            label="Fuel Surcharge",
            amount=fuel_surcharge,
            explanation=f"{charge_rule.fuel_percent:.2f}% on base freight.",
        ),
        FreightChargeLine(
            label="Docket Charge",
            amount=round(charge_rule.docket_charge, 2),
            explanation="Flat docket charge from contract.",
        ),
        FreightChargeLine(
            label="FOV Charge",
            amount=round(fov_charge, 2),
            explanation="Higher of percentage on invoice value and contract minimum.",
        ),
        FreightChargeLine(
            label="ODA Charge",
            amount=round(oda_charge, 2),
            explanation="Applied only when ODA is marked applicable.",
        ),
    ]
    return FreightCalculationResponse(
        carrier_name=carrier.label,
        mode_name=mode.label,
        origin_name=mode.origins[payload.origin_key],
        destination_name=_format_option_label(payload.destination_key),
        destination_group=mode.destination_groups.get(destination_group, _format_option_label(destination_group)),
        rate_per_kg=round(rate_per_kg, 2),
        actual_weight_kg=round(payload.actual_weight_kg, 3),
        volumetric_weight_kg=volumetric_weight,
        minimum_weight_kg=charge_rule.minimum_weight_kg,
        chargeable_weight_kg=round(chargeable_weight, 3),
        base_freight=round(base_freight, 2),
        fuel_surcharge_amount=fuel_surcharge,
        docket_charge=round(charge_rule.docket_charge, 2),
        fov_charge=round(fov_charge, 2),
        oda_charge=round(oda_charge, 2),
        total_amount=total_amount,
        volumetric_formula=charge_rule.volumetric_label,
        serviceability=charge_rule.serviceability,
        notes=notes,
        charge_lines=charge_lines,
    )


def _matches_mode_preference(mode_key: str, mode_label: str, mode_preference: str) -> bool:
    normalized = f"{mode_key} {mode_label}".lower()
    is_air = "air" in normalized
    is_road = not is_air and any(token in normalized for token in ("road", "surface", "courier"))
    if mode_preference == "air_only":
        return is_air
    if mode_preference == "road_only":
        return is_road and not is_air
    return True


def _total_actual_weight(payload: ShipmentPlannerRequest) -> float:
    total_units = sum(item.quantity for item in payload.items)
    if payload.actual_weight_input_mode == "per_unit":
        if payload.unit_weight_kg is None:
            raise HTTPException(status_code=400, detail="Unit weight is required when actual weight mode is per unit.")
        return round(total_units * payload.unit_weight_kg, 3)
    if payload.total_actual_weight_kg is None:
        raise HTTPException(status_code=400, detail="Total actual weight is required when actual weight mode is total shipment.")
    return round(payload.total_actual_weight_kg, 3)


def _shipment_equivalent_dimensions(total_volume_cc: float, combination_lines: list[BoxCombinationLine]) -> tuple[float, float, float]:
    if not combination_lines or total_volume_cc <= 0:
        return 0.0, 0.0, 0.0
    length = max(line.carton.dimensions_cm[0] for line in combination_lines)
    width = max(line.carton.dimensions_cm[1] for line in combination_lines)
    base_area = max(length * width, 1.0)
    height = round(total_volume_cc / base_area, 2)
    return round(length, 2), round(width, 2), height


def _build_shipment_plan(payload: ShipmentPlannerRequest) -> ShipmentPlannerResponse:
    carton_plan = [
        _build_batch_item(
            product_name=item.product_name,
            quantity=item.quantity,
            box_costs=payload.box_costs,
        )
        for item in payload.items
    ]

    total_units = sum(item.requested_quantity for item in carton_plan)
    all_combination_lines = [
        line
        for item in carton_plan
        for line in item.optimized_combination
    ]
    total_boxes = sum(line.box_count for line in all_combination_lines)
    total_volume_cc = round(sum(line.box_count * line.carton.volume_cc for line in all_combination_lines), 3)
    equivalent_length_cm, equivalent_width_cm, equivalent_height_cm = _shipment_equivalent_dimensions(
        total_volume_cc,
        all_combination_lines,
    )
    actual_weight_kg = _total_actual_weight(payload)

    shipment_summary = ShipmentSummary(
        total_products=len(carton_plan),
        total_units=total_units,
        total_boxes=total_boxes,
        total_carton_volume_cc=total_volume_cc,
        equivalent_length_cm=equivalent_length_cm,
        equivalent_width_cm=equivalent_width_cm,
        equivalent_height_cm=equivalent_height_cm,
        actual_weight_kg=actual_weight_kg,
    )

    freight_options: list[ShipmentFreightOption] = []
    destination_supported_by: list[str] = []
    mode_filtered_out: list[str] = []
    origin_filtered_out: list[str] = []
    for carrier in FREIGHT_RULES.values():
        for mode in carrier.modes.values():
            if payload.destination_key not in mode.destinations:
                continue
            destination_supported_by.append(f"{carrier.label} / {mode.label}")
            if not _matches_mode_preference(mode.key, mode.label, payload.mode_preference):
                mode_filtered_out.append(f"{carrier.label} / {mode.label}")
                continue

            for origin_key in mode.origins:
                if payload.origin_filter and payload.origin_filter != origin_key:
                    origin_filtered_out.append(f"{carrier.label} / {mode.label} / {mode.origins[origin_key]}")
                    continue
                request = FreightCalculationRequest(
                    carrier_key=carrier.key,
                    mode_key=mode.key,
                    origin_key=origin_key,
                    destination_key=payload.destination_key,
                    actual_weight_kg=actual_weight_kg,
                    length_cm=max(equivalent_length_cm, 1.0),
                    width_cm=max(equivalent_width_cm, 1.0),
                    height_cm=max(equivalent_height_cm, 1.0),
                    invoice_value=payload.invoice_value,
                    distance_km=payload.distance_km,
                    oda_applicable=payload.oda_applicable,
                )
                result = _calculate_freight(request)
                normalized_mode = f"{mode.key} {mode.label}".lower()
                is_air = "air" in normalized_mode
                freight_options.append(
                    ShipmentFreightOption(
                        carrier_key=carrier.key,
                        mode_key=mode.key,
                        is_air=is_air,
                        is_road=not is_air and any(token in normalized_mode for token in ("road", "surface", "courier")),
                        result=result,
                    )
                )

    freight_options.sort(key=lambda option: (option.result.total_amount, option.result.chargeable_weight_kg, option.result.carrier_name.lower()))
    recommended_option = freight_options[0] if freight_options else None
    recommended_road_option = next((option for option in freight_options if option.is_road), None)
    recommended_air_option = next((option for option in freight_options if option.is_air), None)

    recommendation_notes: list[str] = []
    if recommended_option is not None:
        recommendation_notes.append(
            f"Best overall option is {recommended_option.result.carrier_name} / {recommended_option.result.mode_name} at {recommended_option.result.total_amount:.2f}."
        )
    if recommended_road_option is not None:
        recommendation_notes.append(
            f"Best road option is {recommended_road_option.result.carrier_name} at {recommended_road_option.result.total_amount:.2f}."
        )
    if recommended_air_option is not None:
        recommendation_notes.append(
            f"Best air option is {recommended_air_option.result.carrier_name} at {recommended_air_option.result.total_amount:.2f}."
        )
    if not freight_options:
        recommendation_notes.append(
            f"No freight option matched the current filters for destination { _format_option_label(payload.destination_key) }."
        )
        if destination_supported_by:
            recommendation_notes.append(
                "This destination exists in these contracts: " + ", ".join(destination_supported_by[:8]) + "."
            )
        if payload.mode_preference != "all" and mode_filtered_out:
            recommendation_notes.append(
                f"Your transport scope '{payload.mode_preference}' removed some valid contracts. Try 'Compare road and air' to widen the match."
            )
        if payload.origin_filter and origin_filtered_out:
            recommendation_notes.append(
                f"Your origin filter '{payload.origin_filter}' also removed valid routes. Try 'Auto compare all origins'."
            )
        if not destination_supported_by:
            recommendation_notes.append(
                "This destination is not present in the currently loaded freight contract sheets, so carton planning is available but freight comparison is not."
            )
    recommendation_notes.append(
        "Actual weight comes from your shipment input, while volumetric weight is auto-derived from the optimized carton mix volume."
    )
    recommendation_notes.append(
        "Chargeable weight is the highest of actual weight, volumetric weight, and each carrier's contract minimum."
    )

    return ShipmentPlannerResponse(
        shipment_summary=shipment_summary,
        carton_plan=carton_plan,
        freight_options=freight_options,
        recommended_option=recommended_option,
        recommended_road_option=recommended_road_option,
        recommended_air_option=recommended_air_option,
        recommendation_notes=recommendation_notes,
    )


FIT_MATRIX = _load_fit_matrix()
PRODUCT_OPTIONS = _merge_fit_matrix_codes(_load_product_options(), FIT_MATRIX)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest) -> LoginResponse:
    if payload.username == "admin" and payload.password == "12345":
        return LoginResponse(success=True, message="Login successful.", token=APP_TOKEN)
    raise HTTPException(status_code=401, detail="Invalid username or password.")


@app.get("/cartons", response_model=list[CartonOption])
def list_cartons() -> list[CartonOption]:
    return CARTON_OPTIONS


@app.get("/freight/options", response_model=FreightOptionsResponse)
def list_freight_options() -> FreightOptionsResponse:
    return _freight_options()


@app.post("/freight/calculate", response_model=FreightCalculationResponse)
def calculate_freight(
    payload: FreightCalculationRequest,
    authorization: str | None = Header(default=None),
) -> FreightCalculationResponse:
    _validate_auth_header(authorization)
    return _calculate_freight(payload)


@app.post("/shipment-planner/plan", response_model=ShipmentPlannerResponse)
def plan_shipment(
    payload: ShipmentPlannerRequest,
    authorization: str | None = Header(default=None),
) -> ShipmentPlannerResponse:
    _validate_auth_header(authorization)
    return _build_shipment_plan(payload)


@app.get("/products", response_model=list[ProductOption])
def list_products(query: str = "") -> list[ProductOption]:
    normalized_query = query.strip().lower()
    if not normalized_query:
        return PRODUCT_OPTIONS[:200]
    return [
        product
        for product in PRODUCT_OPTIONS
        if normalized_query in product.product_code.lower()
        or normalized_query in product.product_name.lower()
        or normalized_query in product.display_name.lower()
    ][:200]


@app.post("/cartons/recommend", response_model=CartonRecommendationResponse)
def recommend_carton(
    payload: CartonRecommendationRequest,
    authorization: str | None = Header(default=None),
) -> CartonRecommendationResponse:
    _validate_auth_header(authorization)
    return _build_single_recommendation(
        product_name=payload.product_name,
        quantity=payload.quantity,
        box_costs=payload.box_costs,
    )


@app.post("/cartons/recommend-batch", response_model=BatchCartonRecommendationResponse)
def recommend_cartons_batch(
    payload: BatchCartonRecommendationRequest,
    authorization: str | None = Header(default=None),
) -> BatchCartonRecommendationResponse:
    _validate_auth_header(authorization)
    return BatchCartonRecommendationResponse(
        items=[
            _build_batch_item(
                product_name=item.product_name,
                quantity=item.quantity,
                box_costs=item.box_costs,
            )
            for item in payload.items
        ]
    )


def _validate_auth_header(authorization: str | None) -> None:
    if authorization != f"Bearer {APP_TOKEN}":
        raise HTTPException(status_code=401, detail="Unauthorized")


def _build_single_recommendation(
    *,
    product_name: str,
    quantity: int,
    box_costs: dict[str, float] | None,
) -> CartonRecommendationResponse:
    combination, summary, recommended_carton = _find_optimal_combination(product_name, quantity, box_costs)
    carton_breakdown = _build_carton_breakdown(product_name, quantity, box_costs)
    alternatives = _ranked_single_box_alternatives(product_name, quantity, box_costs)[1:4]
    return CartonRecommendationResponse(
        product_name=product_name.strip(),
        requested_quantity=quantity,
        recommended_carton=recommended_carton,
        cartons_required=summary.total_boxes,
        total_capacity=summary.total_capacity,
        leftover_capacity=summary.leftover_capacity,
        alternative_cartons=alternatives,
        carton_breakdown=carton_breakdown,
        optimized_combination=combination,
        optimization_summary=summary,
    )


def _build_batch_item(
    *,
    product_name: str,
    quantity: int,
    box_costs: dict[str, float] | None,
) -> BatchCartonRecommendationItem:
    combination, summary, recommended_carton = _find_optimal_combination(product_name, quantity, box_costs)
    return BatchCartonRecommendationItem(
        product_name=product_name.strip(),
        requested_quantity=quantity,
        recommended_carton=recommended_carton,
        cartons_required=summary.total_boxes,
        total_capacity=summary.total_capacity,
        leftover_capacity=summary.leftover_capacity,
        carton_breakdown=_build_carton_breakdown(product_name, quantity, box_costs),
        optimized_combination=combination,
        optimization_summary=summary,
    )


