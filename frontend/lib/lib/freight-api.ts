import { API_BASE_URL } from "./carton-api";

export type FreightCarrierModeOption = {
  key: string;
  label: string;
  origins: string[];
  destinations: string[];
  serviceability: string;
  volumetric_label: string;
  notes: string | null;
};

export type FreightCarrierOption = {
  key: string;
  label: string;
  contract_type: string;
  notes: string;
  modes: FreightCarrierModeOption[];
};

export type FreightOptionsResponse = {
  carriers: FreightCarrierOption[];
};

export type FreightChargeLine = {
  label: string;
  amount: number;
  explanation: string;
};

export type FreightCalculationRequest = {
  carrier_key: string;
  mode_key: string;
  origin_key: string;
  destination_key: string;
  actual_weight_kg: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  invoice_value: number;
  distance_km?: number;
  oda_applicable: boolean;
};

export type FreightCalculationResponse = {
  carrier_name: string;
  mode_name: string;
  origin_name: string;
  destination_name: string;
  destination_group: string;
  rate_per_kg: number;
  actual_weight_kg: number;
  volumetric_weight_kg: number;
  minimum_weight_kg: number;
  chargeable_weight_kg: number;
  base_freight: number;
  fuel_surcharge_amount: number;
  docket_charge: number;
  fov_charge: number;
  oda_charge: number;
  total_amount: number;
  volumetric_formula: string;
  serviceability: string;
  notes: string[];
  charge_lines: FreightChargeLine[];
};

export async function getFreightOptions(): Promise<FreightOptionsResponse> {
  const response = await fetch(`${API_BASE_URL}/freight/options`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Could not load freight options: ${response.status}`);
  }
  return response.json();
}

export async function calculateFreight(
  payload: FreightCalculationRequest,
  token: string,
): Promise<FreightCalculationResponse> {
  const response = await fetch(`${API_BASE_URL}/freight/calculate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Could not calculate freight: ${response.status}`);
  }

  return response.json();
}

export function parseOptionValue(option: string): { key: string; label: string } {
  const [key, label] = option.split("::", 2);
  return { key, label: label ?? key };
}
