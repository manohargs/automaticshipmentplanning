'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
    BatchRecommendationItem,
    BatchRecommendationResponse,
    CartonOption,
    LoginResponse,
    ProductOption,
    buildRowExplanation,
    getJson,
    postJson,
    summarizeCombination,
} from '@/lib/carton-api';
import {
    FreightCalculationResponse,
    FreightCarrierModeOption,
    FreightCarrierOption,
    calculateFreight,
    getFreightOptions,
    parseOptionValue,
} from '@/lib/freight-api';

type ProductInputRow = {
    id: number;
    productName: string;
    quantity: string;
};

type FreightFormState = {
    carrierKey: string;
    modeKey: string;
    originKey: string;
    destinationKey: string;
    actualWeightKg: string;
    lengthCm: string;
    widthCm: string;
    heightCm: string;
    invoiceValue: string;
    distanceKm: string;
    odaApplicable: boolean;
};

function createEmptyRow(id: number): ProductInputRow {
    return { id, productName: '', quantity: '' };
}

function findMode(carriers: FreightCarrierOption[], carrierKey: string, modeKey: string): FreightCarrierModeOption | undefined {
    return carriers.find((carrier) => carrier.key === carrierKey)?.modes.find((mode) => mode.key === modeKey);
}

const emptyFreightForm: FreightFormState = {
    carrierKey: '',
    modeKey: '',
    originKey: '',
    destinationKey: '',
    actualWeightKg: '25',
    lengthCm: '40',
    widthCm: '30',
    heightCm: '20',
    invoiceValue: '10000',
    distanceKm: '',
    odaApplicable: false,
};

export default function HealthiumDashboard() {
    const [username, setUsername] = useState('admin');
    const [password, setPassword] = useState('12345');
    const [token, setToken] = useState<string | null>(null);
    const [loginError, setLoginError] = useState('');
    const [activeTab, setActiveTab] = useState<'carton' | 'freight'>('carton');

    const [cartons, setCartons] = useState<CartonOption[]>([]);
    const [products, setProducts] = useState<ProductOption[]>([]);
    const [rows, setRows] = useState<ProductInputRow[]>([createEmptyRow(1), createEmptyRow(2)]);
    const [boxCosts, setBoxCosts] = useState<Record<string, string>>({});
    const [cartonResults, setCartonResults] = useState<BatchRecommendationItem[]>([]);
    const [cartonError, setCartonError] = useState('');
    const [cartonStatus, setCartonStatus] = useState('Loading carton and FG code masters...');

    const [freightCarriers, setFreightCarriers] = useState<FreightCarrierOption[]>([]);
    const [freightForm, setFreightForm] = useState<FreightFormState>(emptyFreightForm);
    const [freightResult, setFreightResult] = useState<FreightCalculationResponse | null>(null);
    const [freightError, setFreightError] = useState('');
    const [freightStatus, setFreightStatus] = useState('Loading freight contracts...');

    useEffect(() => {
        const savedToken = window.localStorage.getItem('helthium_token');
        const savedCosts = window.localStorage.getItem('helthium_box_costs');
        if (savedToken) {
            setToken(savedToken);
        }

        async function loadMasters() {
            try {
                const [cartonMaster, productMaster, freightMaster] = await Promise.all([
                    getJson<CartonOption[]>('/cartons'),
                    getJson<ProductOption[]>('/products'),
                    getFreightOptions(),
                ]);

                const sortedCartons = cartonMaster.sort((left, right) => left.capacity - right.capacity);
                setCartons(sortedCartons);
                setProducts(productMaster);
                setBoxCosts(
                    savedCosts
                        ? (JSON.parse(savedCosts) as Record<string, string>)
                        : Object.fromEntries(sortedCartons.map((carton) => [String(carton.capacity), String(carton.estimated_cost)])),
                );
                setCartonStatus('');

                setFreightCarriers(freightMaster.carriers);
                const firstCarrier = freightMaster.carriers[0];
                const firstMode = firstCarrier?.modes[0];
                const firstOrigin = firstMode?.origins[0];
                const firstDestination = firstMode?.destinations[0];
                setFreightForm((current) => ({
                    ...current,
                    carrierKey: firstCarrier?.key ?? '',
                    modeKey: firstMode?.key ?? '',
                    originKey: firstOrigin ? parseOptionValue(firstOrigin).key : '',
                    destinationKey: firstDestination ? parseOptionValue(firstDestination).key : '',
                }));
                setFreightStatus('');
            } catch {
                setCartonStatus('Could not load carton or FG master data.');
                setFreightStatus('Could not load freight contracts.');
            }
        }

        void loadMasters();
    }, []);

    const selectedCarrier = useMemo(
        () => freightCarriers.find((carrier) => carrier.key === freightForm.carrierKey),
        [freightCarriers, freightForm.carrierKey],
    );

    const selectedMode = useMemo(
        () => findMode(freightCarriers, freightForm.carrierKey, freightForm.modeKey),
        [freightCarriers, freightForm.carrierKey, freightForm.modeKey],
    );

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

    function updateBoxCost(capacity: string, value: string) {
        setBoxCosts((current) => ({ ...current, [capacity]: value }));
    }

    async function handleCartonSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setCartonError('');
        const validRows = rows.filter((row) => row.productName.trim() && Number(row.quantity) > 0);
        if (!validRows.length) {
            setCartonError('Add at least one FG code or product with a quantity.');
            return;
        }

        try {
            const response = await postJson<BatchRecommendationResponse>(
                '/cartons/recommend-batch',
                {
                    items: validRows.map((row) => ({
                        product_name: row.productName.trim(),
                        quantity: Number(row.quantity),
                        box_costs: Object.fromEntries(Object.entries(boxCosts).map(([key, value]) => [key, Number(value) || 0])),
                    })),
                },
                token,
            );
            setCartonResults(response.items);
            window.localStorage.setItem('helthium_box_costs', JSON.stringify(boxCosts));
        } catch (error) {
            setCartonError(error instanceof Error ? error.message : 'Could not generate carton recommendations.');
        }
    }

    function handleCarrierChange(value: string) {
        const carrier = freightCarriers.find((item) => item.key === value);
        const mode = carrier?.modes[0];
        const origin = mode?.origins[0];
        const destination = mode?.destinations[0];
        setFreightForm((current) => ({
            ...current,
            carrierKey: value,
            modeKey: mode?.key ?? '',
            originKey: origin ? parseOptionValue(origin).key : '',
            destinationKey: destination ? parseOptionValue(destination).key : '',
        }));
        setFreightResult(null);
    }

    function handleModeChange(value: string) {
        const mode = findMode(freightCarriers, freightForm.carrierKey, value);
        const origin = mode?.origins[0];
        const destination = mode?.destinations[0];
        setFreightForm((current) => ({
            ...current,
            modeKey: value,
            originKey: origin ? parseOptionValue(origin).key : '',
            destinationKey: destination ? parseOptionValue(destination).key : '',
        }));
        setFreightResult(null);
    }

    function updateFreightField(field: keyof FreightFormState, value: string | boolean) {
        setFreightForm((current) => ({ ...current, [field]: value }));
    }

    async function handleFreightSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setFreightError('');
        try {
            const response = await calculateFreight(
                {
                    carrier_key: freightForm.carrierKey,
                    mode_key: freightForm.modeKey,
                    origin_key: freightForm.originKey,
                    destination_key: freightForm.destinationKey,
                    actual_weight_kg: Number(freightForm.actualWeightKg),
                    length_cm: Number(freightForm.lengthCm),
                    width_cm: Number(freightForm.widthCm),
                    height_cm: Number(freightForm.heightCm),
                    invoice_value: Number(freightForm.invoiceValue) || 0,
                    distance_km: freightForm.distanceKm ? Number(freightForm.distanceKm) : undefined,
                    oda_applicable: freightForm.odaApplicable,
                },
                token ?? '',
            );
            setFreightResult(response);
        } catch (error) {
            setFreightError(error instanceof Error ? error.message : 'Could not calculate freight.');
        }
    }

    if (!token) {
        return (
            <div className="grid min-h-[80vh] place-items-center">
                <div className="panel w-full max-w-md">
                    <div className="mb-8 flex items-center gap-4">
                        <Image alt="Helthium logo" src="/helthium-logo.png" width={140} height={42} className="h-auto w-36" />
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Packaging Intelligence</p>
                            <h1 className="text-2xl font-extrabold text-[#1f2c56]">Healthium Control Tower</h1>
                        </div>
                    </div>
                    <p className="mb-6 text-sm text-white-dark">
                        Sign in to use carton optimization and freight calculation in the new Vristo dashboard frontend.
                    </p>
                    <form className="space-y-5" onSubmit={handleLogin}>
                        <div>
                            <label className="mb-2 block text-sm font-semibold">Username</label>
                            <input className="form-input" value={username} onChange={(event) => setUsername(event.target.value)} />
                        </div>
                        <div>
                            <label className="mb-2 block text-sm font-semibold">Password</label>
                            <input className="form-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
                        </div>
                        <button className="btn btn-primary w-full" type="submit">Login</button>
                        <p className="text-xs text-white-dark">Default login: admin / 12345</p>
                        {loginError && <p className="text-sm font-semibold text-danger">{loginError}</p>}
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="panel overflow-hidden bg-gradient-to-r from-[#0f172a] via-[#132c55] to-[#1f3b73] text-white">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-3">
                        <p className="text-xs font-bold uppercase tracking-[0.35em] text-warning">Packaging Intelligence</p>
                        <h1 className="text-3xl font-extrabold md:text-5xl">Healthium packaging and freight control tower</h1>
                        <p className="max-w-3xl text-sm text-white-dark md:text-base">
                            Plan carton combinations from FG fit logic and calculate freight contract costs from the selected transport sheets in one professional dashboard.
                        </p>
                    </div>
                    <div className="rounded-2xl bg-white/10 p-5 backdrop-blur">
                        <Image alt="Helthium logo" src="/helthium-logo.png" width={220} height={66} className="h-auto w-52" />
                    </div>
                </div>
            </div>

            <div className="panel">
                <div className="mb-5 flex flex-wrap gap-3">
                    <button className={`btn ${activeTab === 'carton' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('carton')} type="button">
                        Carton Optimizer
                    </button>
                    <button className={`btn ${activeTab === 'freight' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('freight')} type="button">
                        Freight Calculator
                    </button>
                </div>

                {activeTab === 'carton' ? (
                    <div className="space-y-6">
                        <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
                            <div className="panel border border-[#e0e6ed]">
                                <div className="mb-5 flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Carton Planning</p>
                                        <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">FG code carton optimizer</h2>
                                    </div>
                                    <p className="max-w-md text-sm text-white-dark">
                                        Search FG codes from the fit sheet, add multiple product lines, and optimize carton mix with fewer boxes first.
                                    </p>
                                </div>

                                <form className="space-y-4" onSubmit={handleCartonSubmit}>
                                    <datalist id="healthium-product-master">
                                        {products.map((product) => (
                                            <option key={product.display_name} value={product.display_name} />
                                        ))}
                                    </datalist>

                                    {rows.map((row) => (
                                        <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_180px_110px]" key={row.id}>
                                            <input
                                                className="form-input"
                                                list="healthium-product-master"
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

                                    <div className="flex flex-wrap gap-3">
                                        <button className="btn btn-outline-primary" onClick={addRow} type="button">Add Product</button>
                                        <button className="btn btn-primary" type="submit">Optimize Cartons</button>
                                    </div>

                                    {cartonStatus && <p className="text-sm text-white-dark">{cartonStatus}</p>}
                                    {cartonError && <p className="text-sm font-semibold text-danger">{cartonError}</p>}
                                </form>
                            </div>

                            <div className="panel border border-[#e0e6ed]">
                                <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Carton Master</p>
                                <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">Box Types</h2>
                                <div className="mt-5 space-y-3">
                                    {cartons.map((carton) => (
                                        <div className="rounded-xl border border-[#e0e6ed] p-4" key={carton.material_code}>
                                            <div className="flex items-center justify-between gap-4">
                                                <strong className="text-lg text-primary">{carton.capacity}'s Box</strong>
                                                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                                                    {carton.material_code}
                                                </span>
                                            </div>
                                            <p className="mt-2 text-sm font-semibold text-[#1f2c56]">{carton.material_description}</p>
                                            <p className="text-xs text-white-dark">{carton.dimensions}</p>
                                            <label className="mt-3 block text-xs font-semibold uppercase tracking-[0.2em] text-white-dark">Reference Cost</label>
                                            <input
                                                className="form-input mt-2"
                                                min="0.01"
                                                step="0.01"
                                                type="number"
                                                value={boxCosts[String(carton.capacity)] ?? String(carton.estimated_cost)}
                                                onChange={(event) => updateBoxCost(String(carton.capacity), event.target.value)}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="panel border border-[#e0e6ed]">
                            <div className="mb-4 flex items-start justify-between gap-4">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Result Matrix</p>
                                    <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">Carton recommendation by box type</h2>
                                </div>
                                <p className="max-w-lg text-sm text-white-dark">
                                    Each fit column shows how many units go into one carton of that type. The recommendation uses the mixed-box optimizer now configured for fewer cartons first.
                                </p>
                            </div>
                            <div className="table-responsive">
                                <table className="table-striped table-hover w-full whitespace-nowrap">
                                    <thead>
                                        <tr>
                                            <th>FG Code / Product</th>
                                            <th>Qty</th>
                                            {cartons.map((carton) => (
                                                <th key={carton.capacity}>{carton.capacity}</th>
                                            ))}
                                            <th>Optimized Mix</th>
                                            <th>Boxes</th>
                                            <th>Summary</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {cartonResults.length === 0 ? (
                                            <tr>
                                                <td className="text-center text-white-dark" colSpan={cartons.length + 4}>
                                                    Add FG codes and optimize to see recommendations.
                                                </td>
                                            </tr>
                                        ) : (
                                            cartonResults.map((item) => (
                                                <tr key={`${item.product_name}-${item.requested_quantity}`}>
                                                    <td className="max-w-[320px] whitespace-normal font-semibold text-[#1f2c56]">{item.product_name}</td>
                                                    <td>{item.requested_quantity}</td>
                                                    {cartons.map((carton) => {
                                                        const match = item.carton_breakdown.find((entry) => entry.carton.capacity === carton.capacity);
                                                        return <td key={`${item.product_name}-${carton.capacity}`}>{match?.fit_quantity ?? '-'}</td>;
                                                    })}
                                                    <td className="max-w-[260px] whitespace-normal text-primary">{summarizeCombination(item.optimized_combination)}</td>
                                                    <td>{item.optimization_summary.total_boxes}</td>
                                                    <td className="max-w-[420px] whitespace-normal text-xs text-white-dark">{buildRowExplanation(item)}</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
                            <div className="panel border border-[#e0e6ed]">
                                <div className="mb-5 flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Freight Contracts</p>
                                        <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">Transport cost calculator</h2>
                                    </div>
                                    <p className="max-w-md text-sm text-white-dark">
                                        This uses the six selected contract sheets, including carrier-specific volumetric rules and TCI ODA matrix handling.
                                    </p>
                                </div>
                                <form className="space-y-4" onSubmit={handleFreightSubmit}>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Carrier</label>
                                            <select className="form-select" value={freightForm.carrierKey} onChange={(event) => handleCarrierChange(event.target.value)}>
                                                {freightCarriers.map((carrier) => (
                                                    <option key={carrier.key} value={carrier.key}>{carrier.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Mode</label>
                                            <select className="form-select" value={freightForm.modeKey} onChange={(event) => handleModeChange(event.target.value)}>
                                                {selectedCarrier?.modes.map((mode) => (
                                                    <option key={mode.key} value={mode.key}>{mode.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Origin</label>
                                            <select className="form-select" value={freightForm.originKey} onChange={(event) => updateFreightField('originKey', event.target.value)}>
                                                {selectedMode?.origins.map((origin) => {
                                                    const parsed = parseOptionValue(origin);
                                                    return <option key={parsed.key} value={parsed.key}>{parsed.label}</option>;
                                                })}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Destination</label>
                                            <select className="form-select" value={freightForm.destinationKey} onChange={(event) => updateFreightField('destinationKey', event.target.value)}>
                                                {selectedMode?.destinations.map((destination) => {
                                                    const parsed = parseOptionValue(destination);
                                                    return <option key={parsed.key} value={parsed.key}>{parsed.label}</option>;
                                                })}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Actual Weight (kg)</label>
                                            <input className="form-input" type="number" min="0.01" step="0.01" value={freightForm.actualWeightKg} onChange={(event) => updateFreightField('actualWeightKg', event.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Invoice Value</label>
                                            <input className="form-input" type="number" min="0" step="0.01" value={freightForm.invoiceValue} onChange={(event) => updateFreightField('invoiceValue', event.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Length (cm)</label>
                                            <input className="form-input" type="number" min="0.01" step="0.01" value={freightForm.lengthCm} onChange={(event) => updateFreightField('lengthCm', event.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Width (cm)</label>
                                            <input className="form-input" type="number" min="0.01" step="0.01" value={freightForm.widthCm} onChange={(event) => updateFreightField('widthCm', event.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">Height (cm)</label>
                                            <input className="form-input" type="number" min="0.01" step="0.01" value={freightForm.heightCm} onChange={(event) => updateFreightField('heightCm', event.target.value)} />
                                        </div>
                                        <div>
                                            <label className="mb-2 block text-sm font-semibold">ODA Distance (km)</label>
                                            <input className="form-input" type="number" min="0" step="1" value={freightForm.distanceKm} onChange={(event) => updateFreightField('distanceKm', event.target.value)} />
                                        </div>
                                    </div>

                                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                                        <input type="checkbox" checked={freightForm.odaApplicable} onChange={(event) => updateFreightField('odaApplicable', event.target.checked)} />
                                        Apply ODA charges
                                    </label>

                                    <div className="flex flex-wrap gap-3">
                                        <button className="btn btn-primary" type="submit">Calculate Freight</button>
                                    </div>
                                    {freightStatus && <p className="text-sm text-white-dark">{freightStatus}</p>}
                                    {freightError && <p className="text-sm font-semibold text-danger">{freightError}</p>}
                                </form>
                            </div>

                            <div className="panel border border-[#e0e6ed]">
                                <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Active Rule</p>
                                <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">{selectedCarrier?.label ?? 'Carrier'}</h2>
                                <div className="mt-4 space-y-3 text-sm text-white-dark">
                                    <div className="rounded-xl bg-[#f4f7ff] p-4 text-[#1f2c56]">
                                        <p className="font-semibold">{selectedCarrier?.contract_type ?? '-'}</p>
                                        <p>{selectedMode?.label ?? '-'}</p>
                                    </div>
                                    <p><span className="font-semibold text-[#1f2c56]">Volumetric:</span> {selectedMode?.volumetric_label ?? '-'}</p>
                                    <p><span className="font-semibold text-[#1f2c56]">Serviceability:</span> {selectedMode?.serviceability ?? '-'}</p>
                                    <p>{selectedCarrier?.notes ?? ''}</p>
                                    {selectedMode?.notes && <p>{selectedMode.notes}</p>}
                                </div>
                            </div>
                        </div>

                        {freightResult && (
                            <div className="space-y-6">
                                <div className="grid gap-6 xl:grid-cols-3">
                                    <div className="panel border border-[#e0e6ed] bg-primary/[0.06]">
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Total Freight</p>
                                        <h3 className="mt-3 text-4xl font-extrabold text-[#1f2c56]">{freightResult.total_amount.toFixed(2)}</h3>
                                        <p className="mt-2 text-sm text-white-dark">Carrier: {freightResult.carrier_name}</p>
                                        <p className="text-sm text-white-dark">Mode: {freightResult.mode_name}</p>
                                    </div>
                                    <div className="panel border border-[#e0e6ed]">
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Weight Logic</p>
                                        <div className="mt-4 space-y-2 text-sm text-[#1f2c56]">
                                            <p>Actual weight: <span className="font-semibold">{freightResult.actual_weight_kg.toFixed(3)} kg</span></p>
                                            <p>Volumetric weight: <span className="font-semibold">{freightResult.volumetric_weight_kg.toFixed(3)} kg</span></p>
                                            <p>Minimum weight: <span className="font-semibold">{freightResult.minimum_weight_kg.toFixed(3)} kg</span></p>
                                            <p>Chargeable weight: <span className="font-semibold">{freightResult.chargeable_weight_kg.toFixed(3)} kg</span></p>
                                        </div>
                                    </div>
                                    <div className="panel border border-[#e0e6ed]">
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Routing Logic</p>
                                        <div className="mt-4 space-y-2 text-sm text-[#1f2c56]">
                                            <p>Origin: <span className="font-semibold">{freightResult.origin_name}</span></p>
                                            <p>Destination: <span className="font-semibold">{freightResult.destination_name}</span></p>
                                            <p>Group used: <span className="font-semibold">{freightResult.destination_group}</span></p>
                                            <p>Rate per kg: <span className="font-semibold">{freightResult.rate_per_kg.toFixed(2)}</span></p>
                                        </div>
                                    </div>
                                </div>

                                <div className="panel border border-[#e0e6ed]">
                                    <div className="mb-4">
                                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Charge Breakdown</p>
                                        <h2 className="mt-2 text-2xl font-bold text-[#1f2c56]">Freight calculation details</h2>
                                    </div>
                                    <div className="table-responsive">
                                        <table className="table-striped table-hover w-full whitespace-nowrap">
                                            <thead>
                                                <tr>
                                                    <th>Charge Line</th>
                                                    <th>Amount</th>
                                                    <th>Explanation</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {freightResult.charge_lines.map((line) => (
                                                    <tr key={line.label}>
                                                        <td>{line.label}</td>
                                                        <td>{line.amount.toFixed(2)}</td>
                                                        <td className="whitespace-normal text-white-dark">{line.explanation}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="mt-4 rounded-xl bg-[#f4f7ff] p-4 text-sm text-[#1f2c56]">
                                        <p className="font-semibold">Volumetric formula used: {freightResult.volumetric_formula}</p>
                                        <p className="mt-2">Serviceability: {freightResult.serviceability}</p>
                                        {freightResult.notes.map((note) => (
                                            <p className="mt-2 text-white-dark" key={note}>{note}</p>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
