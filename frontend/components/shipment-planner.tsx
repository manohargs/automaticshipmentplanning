'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
    BatchRecommendationItem,
    CartonOption,
    LoginResponse,
    ProductOption,
    getJson,
    postJson,
    summarizeCombination,
} from '@/lib/carton-api';
import { FreightCarrierOption, getFreightOptions, parseOptionValue } from '@/lib/freight-api';
import { ShipmentFreightOption, ShipmentPlannerResponse, planShipment } from '@/lib/shipment-planner-api';

type ProductInputRow = {
    id: number;
    productName: string;
    quantity: string;
};

type PlannerFormState = {
    destinationKey: string;
    originFilter: string;
    invoiceValue: string;
    distanceKm: string;
    odaApplicable: boolean;
    actualWeightInputMode: 'total_shipment' | 'per_unit';
    totalActualWeightKg: string;
    unitWeightKg: string;
    modePreference: 'all' | 'road_only' | 'air_only';
};

function createEmptyRow(id: number): ProductInputRow {
    return { id, productName: '', quantity: '' };
}

function toDisplayLabel(rawKey: string): string {
    return rawKey
        .split('_')
        .map((part) => {
            if (part.toLowerCase() === 'jk') {
                return 'J&K';
            }
            return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join(' ');
}

function optionBadgeClasses(option: ShipmentFreightOption | null): string {
    if (!option) {
        return 'rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500';
    }
    return option.is_air
        ? 'rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700'
        : 'rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700';
}

const emptyPlannerForm: PlannerFormState = {
    destinationKey: '',
    originFilter: '',
    invoiceValue: '10000',
    distanceKm: '',
    odaApplicable: false,
    actualWeightInputMode: 'total_shipment',
    totalActualWeightKg: '25',
    unitWeightKg: '0.05',
    modePreference: 'all',
};

export default function ShipmentPlanner() {
    const [username, setUsername] = useState('admin');
    const [password, setPassword] = useState('12345');
    const [token, setToken] = useState<string | null>(null);
    const [loginError, setLoginError] = useState('');

    const [products, setProducts] = useState<ProductOption[]>([]);
    const [cartons, setCartons] = useState<CartonOption[]>([]);
    const [carriers, setCarriers] = useState<FreightCarrierOption[]>([]);
    const [rows, setRows] = useState<ProductInputRow[]>([createEmptyRow(1), createEmptyRow(2)]);
    const [plannerForm, setPlannerForm] = useState<PlannerFormState>(emptyPlannerForm);
    const [plannerResult, setPlannerResult] = useState<ShipmentPlannerResponse | null>(null);
    const [status, setStatus] = useState('Loading planner masters...');
    const [plannerError, setPlannerError] = useState('');

    useEffect(() => {
        const savedToken = window.localStorage.getItem('helthium_token');
        if (savedToken) {
            setToken(savedToken);
        }

        async function loadMasters() {
            try {
                const [productMaster, cartonMaster, freightMaster] = await Promise.all([
                    getJson<ProductOption[]>('/products'),
                    getJson<CartonOption[]>('/cartons'),
                    getFreightOptions(),
                ]);
                setProducts(productMaster);
                setCartons(cartonMaster.sort((left, right) => left.capacity - right.capacity));
                setCarriers(freightMaster.carriers);
                const firstDestination = freightMaster.carriers.flatMap((carrier) => carrier.modes).flatMap((mode) => mode.destinations)[0];
                setPlannerForm((current) => ({
                    ...current,
                    destinationKey: firstDestination ? parseOptionValue(firstDestination).key : '',
                }));
                setStatus('');
            } catch {
                setStatus('Could not load shipment planner masters.');
            }
        }

        void loadMasters();
    }, []);

    const destinationOptions = useMemo(() => {
        const unique = new Map<string, string>();
        carriers.forEach((carrier) => {
            carrier.modes.forEach((mode) => {
                mode.destinations.forEach((destination) => {
                    const parsed = parseOptionValue(destination);
                    if (!unique.has(parsed.key)) {
                        unique.set(parsed.key, parsed.label);
                    }
                });
            });
        });
        return Array.from(unique.entries())
            .map(([key, label]) => ({ key, label }))
            .sort((left, right) => left.label.localeCompare(right.label));
    }, [carriers]);

    const originOptions = useMemo(() => {
        const unique = new Map<string, string>();
        carriers.forEach((carrier) => {
            carrier.modes.forEach((mode) => {
                mode.origins.forEach((origin) => {
                    const parsed = parseOptionValue(origin);
                    if (!unique.has(parsed.key)) {
                        unique.set(parsed.key, parsed.label);
                    }
                });
            });
        });
        return Array.from(unique.entries())
            .map(([key, label]) => ({ key, label }))
            .sort((left, right) => left.label.localeCompare(right.label));
    }, [carriers]);

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoginError('');
        try {
            const result = await postJson<LoginResponse>('/auth/login', { username, password });
            if (result.success && result.token) {
                setToken(result.token);
                window.localStorage.setItem('helthium_token', result.token);
            }
        } catch {
            setLoginError('Invalid login. Use admin / 12345.');
        }
    }

    function updateRow(rowId: number, field: 'productName' | 'quantity', value: string) {
        setRows((currentRows) => currentRows.map((row) => (row.id === rowId ? { ...row, [field]: value } : row)));
    }

    function addRow() {
        setRows((currentRows) => [...currentRows, createEmptyRow(Math.max(...currentRows.map((row) => row.id)) + 1)]);
    }

    function removeRow(rowId: number) {
        setRows((currentRows) => (currentRows.length === 1 ? currentRows : currentRows.filter((row) => row.id !== rowId)));
    }

    function updatePlannerField(field: keyof PlannerFormState, value: string | boolean) {
        setPlannerForm((current) => ({ ...current, [field]: value }));
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setPlannerError('');
        const validRows = rows.filter((row) => row.productName.trim() && Number(row.quantity) > 0);
        if (!validRows.length) {
            setPlannerError('Add at least one FG code and quantity.');
            return;
        }

        try {
            const response = await planShipment(
                {
                    items: validRows.map((row) => ({
                        product_name: row.productName.trim(),
                        quantity: Number(row.quantity),
                    })),
                    destination_key: plannerForm.destinationKey,
                    origin_filter: plannerForm.originFilter || undefined,
                    invoice_value: Number(plannerForm.invoiceValue) || 0,
                    distance_km: plannerForm.distanceKm ? Number(plannerForm.distanceKm) : undefined,
                    oda_applicable: plannerForm.odaApplicable,
                    actual_weight_input_mode: plannerForm.actualWeightInputMode,
                    total_actual_weight_kg:
                        plannerForm.actualWeightInputMode === 'total_shipment' ? Number(plannerForm.totalActualWeightKg) : undefined,
                    unit_weight_kg: plannerForm.actualWeightInputMode === 'per_unit' ? Number(plannerForm.unitWeightKg) : undefined,
                    mode_preference: plannerForm.modePreference,
                },
                token ?? '',
            );
            setPlannerResult(response);
        } catch (error) {
            setPlannerError(error instanceof Error ? error.message : 'Could not generate shipment plan.');
        }
    }

    if (!token) {
        return (
            <div className="grid min-h-[80vh] place-items-center">
                <div className="panel w-full max-w-md">
                    <div className="mb-8 space-y-4">
                        <p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Packaging Intelligence</p>
                        <Image alt="Helthium logo" src="/helthium-logo.png" width={220} height={72} className="h-auto w-52" />
                        <h1 className="text-2xl font-extrabold text-[#12395b]">Shipment planner access</h1>
                        <p className="text-sm text-white-dark">Sign in once to use the automatic carton, volumetric, and freight planner.</p>
                    </div>
                    <form className="space-y-5" onSubmit={handleLogin}>
                        <div>
                            <label className="mb-2 block text-sm font-semibold">Username</label>
                            <input className="form-input" value={username} onChange={(event) => setUsername(event.target.value)} />
                        </div>
                        <div>
                            <label className="mb-2 block text-sm font-semibold">Password</label>
                            <input className="form-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
                        </div>
                        <button className="btn btn-primary w-full" type="submit">
                            Login
                        </button>
                        <p className="text-xs text-white-dark">Default login: admin / 12345</p>
                        {loginError && <p className="text-sm font-semibold text-danger">{loginError}</p>}
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="panel overflow-hidden bg-[radial-gradient(circle_at_top_left,_rgba(249,115,22,0.16),_transparent_32%),linear-gradient(135deg,#082f49_0%,#12395b_55%,#1e5b86_100%)] text-white">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-3">
                        <p className="text-xs font-bold uppercase tracking-[0.35em] text-orange-300">Packaging Intelligence</p>
                        <h1 className="text-3xl font-extrabold md:text-5xl">Automatic shipment planning</h1>
                        <p className="max-w-3xl text-sm text-slate-200 md:text-base">
                            Enter FG codes, quantity, destination, and weight input. The page will calculate carton mix, actual weight, volumetric impact, and the best road or air contract options automatically.
                        </p>
                    </div>
                    <div className="rounded-3xl bg-white/10 p-5 backdrop-blur">
                        <Image alt="Helthium logo" src="/helthium-logo.png" width={240} height={80} className="h-auto w-56" />
                    </div>
                </div>
            </div>

            <div className="panel border border-[#e0e6ed]">
                    <div className="mb-5 flex items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Planner Input</p>
                            <h2 className="mt-2 text-2xl font-bold text-[#12395b]">Products and routing</h2>
                        </div>
                        <p className="max-w-md text-sm text-white-dark">
                            Use searchable FG codes, then let the planner compare the compatible freight contracts for that shipment.
                        </p>
                    </div>

                    <form className="space-y-5" onSubmit={handleSubmit}>
                        <datalist id="shipment-product-master">
                            {products.map((product) => (
                                <option key={product.display_name} value={product.display_name} />
                            ))}
                        </datalist>

                        <div className="space-y-3">
                            {rows.map((row) => (
                                <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_160px_110px]" key={row.id}>
                                    <input
                                        className="form-input"
                                        list="shipment-product-master"
                                        placeholder="Search FG code or product"
                                        value={row.productName}
                                        onChange={(event) => updateRow(row.id, 'productName', event.target.value)}
                                    />
                                    <input
                                        className="form-input"
                                        min="1"
                                        placeholder="Quantity"
                                        type="number"
                                        value={row.quantity}
                                        onChange={(event) => updateRow(row.id, 'quantity', event.target.value)}
                                    />
                                    <button className="btn btn-outline-danger" onClick={() => removeRow(row.id)} type="button">
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>

                        <button className="btn btn-outline-primary" onClick={addRow} type="button">
                            Add Product
                        </button>

                        <div className="grid gap-4 md:grid-cols-2">
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Destination</label>
                                <select className="form-select" value={plannerForm.destinationKey} onChange={(event) => updatePlannerField('destinationKey', event.target.value)}>
                                    {destinationOptions.map((destination) => (
                                        <option key={destination.key} value={destination.key}>
                                            {destination.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Origin Filter</label>
                                <select className="form-select" value={plannerForm.originFilter} onChange={(event) => updatePlannerField('originFilter', event.target.value)}>
                                    <option value="">Auto compare all origins</option>
                                    {originOptions.map((origin) => (
                                        <option key={origin.key} value={origin.key}>
                                            {origin.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Transport Scope</label>
                                <select className="form-select" value={plannerForm.modePreference} onChange={(event) => updatePlannerField('modePreference', event.target.value)}>
                                    <option value="all">Compare road and air</option>
                                    <option value="road_only">Road only</option>
                                    <option value="air_only">Air only</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Invoice Value</label>
                                <input className="form-input" min="0" step="0.01" type="number" value={plannerForm.invoiceValue} onChange={(event) => updatePlannerField('invoiceValue', event.target.value)} />
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Weight Input Mode</label>
                                <select className="form-select" value={plannerForm.actualWeightInputMode} onChange={(event) => updatePlannerField('actualWeightInputMode', event.target.value)}>
                                    <option value="total_shipment">Enter total actual weight</option>
                                    <option value="per_unit">Enter per unit weight</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">
                                    {plannerForm.actualWeightInputMode === 'total_shipment' ? 'Total Actual Weight (kg)' : 'Unit Weight (kg)'}
                                </label>
                                <input
                                    className="form-input"
                                    min="0.001"
                                    step="0.001"
                                    type="number"
                                    value={plannerForm.actualWeightInputMode === 'total_shipment' ? plannerForm.totalActualWeightKg : plannerForm.unitWeightKg}
                                    onChange={(event) =>
                                        updatePlannerField(
                                            plannerForm.actualWeightInputMode === 'total_shipment' ? 'totalActualWeightKg' : 'unitWeightKg',
                                            event.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div>
                                <label className="mb-2 block text-sm font-semibold">Distance for ODA (km)</label>
                                <input className="form-input" min="0" step="1" type="number" value={plannerForm.distanceKm} onChange={(event) => updatePlannerField('distanceKm', event.target.value)} />
                            </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-sm font-semibold">
                            <input checked={plannerForm.odaApplicable} type="checkbox" onChange={(event) => updatePlannerField('odaApplicable', event.target.checked)} />
                            Apply ODA charges where contract requires it
                        </label>

                        <div className="flex flex-wrap gap-3">
                            <button className="btn btn-primary" type="submit">
                                Build Shipment Plan
                            </button>
                        </div>

                        {status && <p className="text-sm text-white-dark">{status}</p>}
                        {plannerError && <p className="text-sm font-semibold text-danger">{plannerError}</p>}
                    </form>
            </div>

            {plannerResult && (
                <div className="space-y-6">
                    <div className="grid gap-6 xl:grid-cols-3">
                        <div className="panel border border-[#e0e6ed] bg-[#eff6ff]">
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Shipment Summary</p>
                            <h3 className="mt-3 text-4xl font-extrabold text-[#12395b]">{plannerResult.shipment_summary.total_boxes}</h3>
                            <p className="mt-2 text-sm text-[#12395b]">total boxes for {plannerResult.shipment_summary.total_units} units</p>
                            <p className="mt-2 text-sm text-white-dark">Products: {plannerResult.shipment_summary.total_products}</p>
                            <p className="text-sm text-white-dark">Actual weight: {plannerResult.shipment_summary.actual_weight_kg.toFixed(3)} kg</p>
                        </div>

                        <div className="panel border border-[#e0e6ed]">
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Equivalent Shipment Volume</p>
                            <div className="mt-4 space-y-2 text-sm text-[#12395b]">
                                <p>Total carton volume: <span className="font-semibold">{plannerResult.shipment_summary.total_carton_volume_cc.toFixed(2)} cc</span></p>
                                <p>Equivalent length: <span className="font-semibold">{plannerResult.shipment_summary.equivalent_length_cm.toFixed(2)} cm</span></p>
                                <p>Equivalent width: <span className="font-semibold">{plannerResult.shipment_summary.equivalent_width_cm.toFixed(2)} cm</span></p>
                                <p>Equivalent height: <span className="font-semibold">{plannerResult.shipment_summary.equivalent_height_cm.toFixed(2)} cm</span></p>
                            </div>
                        </div>

                        <div className="panel border border-[#e0e6ed]">
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Recommendation Logic</p>
                            <div className="mt-4 space-y-2 text-sm text-[#12395b]">
                                {plannerResult.recommendation_notes.map((note) => (
                                    <p key={note}>{note}</p>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="rounded-3xl border border-[#f59e0b]/30 bg-[linear-gradient(135deg,rgba(245,158,11,0.14),rgba(249,115,22,0.08))] p-6 shadow-[0_18px_50px_-30px_rgba(245,158,11,0.55)]">
                        <div className="flex items-start gap-4">
                            <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f59e0b] text-lg font-extrabold text-white">
                                !
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#c2410c]">Planner Guidance</p>
                                <h2 className="mt-2 text-2xl font-extrabold text-[#12395b]">Freight matching notes</h2>
                                <div className="mt-4 space-y-3 text-sm font-medium text-[#7c2d12]">
                                    {plannerResult.recommendation_notes.map((note) => (
                                        <p key={note}>{note}</p>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid gap-6 xl:grid-cols-3">
                        {[
                            { title: 'Best Overall', option: plannerResult.recommended_option },
                            { title: 'Best Road', option: plannerResult.recommended_road_option },
                            { title: 'Best Air', option: plannerResult.recommended_air_option },
                        ].map(({ title, option }) => {
                            const cardOption = option;
                            return (
                                <div className="panel border border-[#e0e6ed]" key={title}>
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">{title}</p>
                                        <span className={optionBadgeClasses(cardOption)}>{cardOption ? (cardOption.is_air ? 'Air' : 'Road') : 'NA'}</span>
                                    </div>
                                    {cardOption ? (
                                        <div className="mt-4 space-y-2 text-sm text-[#12395b]">
                                            <h3 className="text-2xl font-extrabold">{cardOption.result.total_amount.toFixed(2)}</h3>
                                            <p className="font-semibold">{cardOption.result.carrier_name}</p>
                                            <p>{cardOption.result.mode_name}</p>
                                            <p>Origin: {cardOption.result.origin_name}</p>
                                            <p>Destination: {cardOption.result.destination_name}</p>
                                            <p>Chargeable weight: {cardOption.result.chargeable_weight_kg.toFixed(3)} kg</p>
                                        </div>
                                    ) : (
                                        <p className="mt-4 text-sm text-white-dark">No matching option for this filter.</p>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <div className="panel border border-[#e0e6ed]">
                        <div className="mb-4 flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Carton Plan</p>
                                <h2 className="mt-2 text-2xl font-bold text-[#12395b]">Product-wise carton mix</h2>
                            </div>
                            <p className="max-w-lg text-sm text-white-dark">Each row shows the optimized carton combination generated from the FG fit matrix for that product quantity.</p>
                        </div>
                        <div className="table-responsive">
                            <table className="table-striped table-hover w-full whitespace-nowrap">
                                <thead>
                                    <tr>
                                        <th>FG Code / Product</th>
                                        <th>Qty</th>
                                        <th>Recommended Mix</th>
                                        <th>Total Boxes</th>
                                        <th>Capacity</th>
                                        <th>Leftover</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {plannerResult.carton_plan.map((item: BatchRecommendationItem) => (
                                        <tr key={`${item.product_name}-${item.requested_quantity}`}>
                                            <td className="max-w-[320px] whitespace-normal font-semibold text-[#12395b]">{item.product_name}</td>
                                            <td>{item.requested_quantity}</td>
                                            <td className="max-w-[320px] whitespace-normal text-primary">{summarizeCombination(item.optimized_combination)}</td>
                                            <td>{item.optimization_summary.total_boxes}</td>
                                            <td>{item.total_capacity}</td>
                                            <td>{item.leftover_capacity}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="panel border border-[#e0e6ed]">
                        <div className="mb-4 flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Freight Comparison</p>
                                <h2 className="mt-2 text-2xl font-bold text-[#12395b]">All matching contract options</h2>
                            </div>
                            <p className="max-w-lg text-sm text-white-dark">
                                The planner sorts options by lowest total amount first, then lower chargeable weight impact.
                            </p>
                        </div>
                        {plannerResult.freight_options.length === 0 && (
                            <div className="mb-5 rounded-2xl border border-[#fca5a5] bg-[#fff1f2] px-4 py-3 text-sm font-semibold text-[#b42318]">
                                No freight contract matched the current destination and filter combination. Review the guidance above and try widening the transport scope or origin selection.
                            </div>
                        )}
                        <div className="table-responsive">
                            <table className="table-striped table-hover w-full whitespace-nowrap">
                                <thead>
                                    <tr>
                                        <th>Carrier</th>
                                        <th>Mode</th>
                                        <th>Origin</th>
                                        <th>Destination</th>
                                        <th>Actual Wt</th>
                                        <th>Volumetric Wt</th>
                                        <th>Chargeable Wt</th>
                                        <th>Total Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {plannerResult.freight_options.map((option) => (
                                        <tr key={`${option.carrier_key}-${option.mode_key}-${option.result.origin_name}`}>
                                            <td>{option.result.carrier_name}</td>
                                            <td>{option.result.mode_name}</td>
                                            <td>{option.result.origin_name}</td>
                                            <td>{option.result.destination_name}</td>
                                            <td>{option.result.actual_weight_kg.toFixed(3)}</td>
                                            <td>{option.result.volumetric_weight_kg.toFixed(3)}</td>
                                            <td>{option.result.chargeable_weight_kg.toFixed(3)}</td>
                                            <td className="font-semibold text-primary">{option.result.total_amount.toFixed(2)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
