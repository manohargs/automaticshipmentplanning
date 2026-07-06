import { API_BASE_URL, BatchRecommendationItem } from './carton-api';
import { FreightCalculationResponse } from './freight-api';

export type ShipmentPlannerLine = {
    product_name: string;
    quantity: number;
};

export type ShipmentPlannerRequest = {
    items: ShipmentPlannerLine[];
    destination_key: string;
    invoice_value: number;
    distance_km?: number;
    oda_applicable: boolean;
    actual_weight_input_mode: 'total_shipment' | 'per_unit';
    total_actual_weight_kg?: number;
    unit_weight_kg?: number;
    origin_filter?: string;
    mode_preference: 'all' | 'road_only' | 'air_only';
    box_costs?: Record<string, number>;
};

export type ShipmentSummary = {
    total_products: number;
    total_units: number;
    total_boxes: number;
    total_carton_volume_cc: number;
    equivalent_length_cm: number;
    equivalent_width_cm: number;
    equivalent_height_cm: number;
    actual_weight_kg: number;
};

export type ShipmentFreightOption = {
    carrier_key: string;
    mode_key: string;
    is_air: boolean;
    is_road: boolean;
    result: FreightCalculationResponse;
};

export type ShipmentPlannerResponse = {
    shipment_summary: ShipmentSummary;
    carton_plan: BatchRecommendationItem[];
    freight_options: ShipmentFreightOption[];
    recommended_option: ShipmentFreightOption | null;
    recommended_road_option: ShipmentFreightOption | null;
    recommended_air_option: ShipmentFreightOption | null;
    recommendation_notes: string[];
};

export async function planShipment(
    payload: ShipmentPlannerRequest,
    token: string,
): Promise<ShipmentPlannerResponse> {
    const response = await fetch(`${API_BASE_URL}/shipment-planner/plan`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const message = await response.text();
        throw new Error(message || `Could not build shipment plan: ${response.status}`);
    }

    return response.json();
}
