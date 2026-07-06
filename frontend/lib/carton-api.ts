export type LoginResponse = {
  success: boolean;
  message: string;
  token: string | null;
};

export type CartonOption = {
  material_code: string;
  material_description: string;
  dimensions: string;
  capacity: number;
  dimensions_cm: [number, number, number] | string;
  volume_cc: number;
  estimated_cost: number;
};

export type ProductOption = {
  product_code: string;
  product_name: string;
  display_name: string;
};

export type CartonLineResult = {
  carton: CartonOption;
  fit_quantity: number;
  is_supported: boolean;
  cartons_required: number;
  total_capacity: number;
  leftover_capacity: number;
  total_cost: number;
};

export type BoxCombinationLine = {
  carton: CartonOption;
  fit_quantity: number;
  box_count: number;
  total_units_packed: number;
  total_cost: number;
};

export type OptimizationSummary = {
  strategy: "mixed_box_cost_optimizer";
  total_cost: number;
  total_boxes: number;
  total_capacity: number;
  leftover_capacity: number;
  explanation: string;
};

export type BatchRecommendationItem = {
  product_name: string;
  requested_quantity: number;
  recommended_carton: CartonOption;
  cartons_required: number;
  total_capacity: number;
  leftover_capacity: number;
  carton_breakdown: CartonLineResult[];
  optimized_combination: BoxCombinationLine[];
  optimization_summary: OptimizationSummary;
};

export type BatchRecommendationResponse = {
  items: BatchRecommendationItem[];
};

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8001";

export async function postJson<T>(
  path: string,
  body: object,
  token?: string | null,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed: ${response.status}`);
  }

  return response.json();
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json();
}

export function buildRowExplanation(item: BatchRecommendationItem): string {
  const mix = summarizeCombination(item.optimized_combination);
  return [
    `Required quantity entered: ${item.requested_quantity} units.`,
    `Recommended mixed plan: ${mix}.`,
    `Total boxes required: ${item.optimization_summary.total_boxes}.`,
    `Estimated total cost shown: ${item.optimization_summary.total_cost.toFixed(2)}.`,
    `Leftover empty space after packing: ${item.leftover_capacity} units.`,
    item.optimization_summary.explanation,
  ].join(" ");
}

export function summarizeCombination(lines: BoxCombinationLine[]): string {
  if (!lines.length) {
    return "No valid box combination";
  }
  return lines
    .map((line) => `${line.box_count} x ${line.carton.capacity}'s Box`)
    .join(" + ");
}


