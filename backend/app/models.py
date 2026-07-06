from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    success: bool
    message: str
    token: str | None = None


class CartonOption(BaseModel):
    material_code: str
    material_description: str
    dimensions: str
    capacity: int
    dimensions_cm: tuple[float, float, float]
    volume_cc: float
    estimated_cost: float


class ProductOption(BaseModel):
    product_code: str
    product_name: str
    display_name: str


class CartonRecommendationRequest(BaseModel):
    product_name: str = Field(min_length=1)
    quantity: int = Field(gt=0)
    box_costs: dict[str, float] | None = None


class CartonLineResult(BaseModel):
    carton: CartonOption
    fit_quantity: int
    is_supported: bool
    cartons_required: int
    total_capacity: int
    leftover_capacity: int
    total_cost: float


class BoxCombinationLine(BaseModel):
    carton: CartonOption
    fit_quantity: int
    box_count: int
    total_units_packed: int
    total_cost: float


class OptimizationSummary(BaseModel):
    strategy: Literal["mixed_box_cost_optimizer"]
    total_cost: float
    total_boxes: int
    total_capacity: int
    leftover_capacity: int
    explanation: str


class CartonRecommendationResponse(BaseModel):
    product_name: str
    requested_quantity: int
    recommended_carton: CartonOption
    cartons_required: int
    total_capacity: int
    leftover_capacity: int
    alternative_cartons: list[CartonOption]
    carton_breakdown: list[CartonLineResult]
    optimized_combination: list[BoxCombinationLine]
    optimization_summary: OptimizationSummary


class BatchCartonRecommendationLine(BaseModel):
    product_name: str = Field(min_length=1)
    quantity: int = Field(gt=0)
    box_costs: dict[str, float] | None = None


class BatchCartonRecommendationRequest(BaseModel):
    items: list[BatchCartonRecommendationLine] = Field(min_length=1)


class BatchCartonRecommendationItem(BaseModel):
    product_name: str
    requested_quantity: int
    recommended_carton: CartonOption
    cartons_required: int
    total_capacity: int
    leftover_capacity: int
    carton_breakdown: list[CartonLineResult]
    optimized_combination: list[BoxCombinationLine]
    optimization_summary: OptimizationSummary


class BatchCartonRecommendationResponse(BaseModel):
    items: list[BatchCartonRecommendationItem]


class FreightCarrierModeOption(BaseModel):
    key: str
    label: str
    origins: list[str]
    destinations: list[str]
    serviceability: str
    volumetric_label: str
    notes: str | None = None


class FreightCarrierOption(BaseModel):
    key: str
    label: str
    contract_type: str
    notes: str
    modes: list[FreightCarrierModeOption]


class FreightOptionsResponse(BaseModel):
    carriers: list[FreightCarrierOption]


class FreightCalculationRequest(BaseModel):
    carrier_key: str = Field(min_length=1)
    mode_key: str = Field(min_length=1)
    origin_key: str = Field(min_length=1)
    destination_key: str = Field(min_length=1)
    actual_weight_kg: float = Field(gt=0)
    length_cm: float = Field(gt=0)
    width_cm: float = Field(gt=0)
    height_cm: float = Field(gt=0)
    invoice_value: float = Field(ge=0, default=0)
    distance_km: float | None = Field(default=None, ge=0)
    oda_applicable: bool = False


class FreightChargeLine(BaseModel):
    label: str
    amount: float
    explanation: str


class FreightCalculationResponse(BaseModel):
    carrier_name: str
    mode_name: str
    origin_name: str
    destination_name: str
    destination_group: str
    rate_per_kg: float
    actual_weight_kg: float
    volumetric_weight_kg: float
    minimum_weight_kg: float
    chargeable_weight_kg: float
    base_freight: float
    fuel_surcharge_amount: float
    docket_charge: float
    fov_charge: float
    oda_charge: float
    total_amount: float
    volumetric_formula: str
    serviceability: str
    notes: list[str]
    charge_lines: list[FreightChargeLine]


class ShipmentPlannerLine(BaseModel):
    product_name: str = Field(min_length=1)
    quantity: int = Field(gt=0)


class ShipmentPlannerRequest(BaseModel):
    items: list[ShipmentPlannerLine] = Field(min_length=1)
    destination_key: str = Field(min_length=1)
    invoice_value: float = Field(ge=0, default=0)
    distance_km: float | None = Field(default=None, ge=0)
    oda_applicable: bool = False
    actual_weight_input_mode: Literal["total_shipment", "per_unit"] = "total_shipment"
    total_actual_weight_kg: float | None = Field(default=None, gt=0)
    unit_weight_kg: float | None = Field(default=None, gt=0)
    origin_filter: str | None = None
    mode_preference: Literal["all", "road_only", "air_only"] = "all"
    box_costs: dict[str, float] | None = None


class ShipmentSummary(BaseModel):
    total_products: int
    total_units: int
    total_boxes: int
    total_carton_volume_cc: float
    equivalent_length_cm: float
    equivalent_width_cm: float
    equivalent_height_cm: float
    actual_weight_kg: float


class ShipmentFreightOption(BaseModel):
    carrier_key: str
    mode_key: str
    is_air: bool
    is_road: bool
    result: FreightCalculationResponse


class ShipmentPlannerResponse(BaseModel):
    shipment_summary: ShipmentSummary
    carton_plan: list[BatchCartonRecommendationItem]
    freight_options: list[ShipmentFreightOption]
    recommended_option: ShipmentFreightOption | None
    recommended_road_option: ShipmentFreightOption | None
    recommended_air_option: ShipmentFreightOption | None
    recommendation_notes: list[str]
