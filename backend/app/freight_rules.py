from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ChargeRule:
    fuel_percent: float
    docket_charge: float
    fov_percent: float
    fov_minimum: float
    minimum_weight_kg: float
    minimum_amount: float
    serviceability: str
    volumetric_label: str
    volumetric_divisor: float | None = None
    volumetric_multiplier: float = 1.0
    oda_flat: float | None = None
    oda_mode: str = "flat"
    remarks: str | None = None


@dataclass(frozen=True)
class ModeRule:
    key: str
    label: str
    origins: dict[str, str]
    destinations: dict[str, str]
    destination_groups: dict[str, str]
    rate_matrix: dict[str, dict[str, float]]
    charge_rule: ChargeRule


@dataclass(frozen=True)
class CarrierRule:
    key: str
    label: str
    contract_type: str
    notes: str
    modes: dict[str, ModeRule]


SRI_DESTINATIONS = {
    "karnataka": "south",
    "tamil_nadu": "south",
    "telangana": "south",
    "kerala": "south",
    "andhra_pradesh": "south",
    "pondicherry": "south",
    "uttar_pradesh": "north",
    "delhi": "north",
    "haryana": "north",
    "uttarakhand": "north",
    "himachal_pradesh": "north",
    "rajasthan": "north",
    "madhya_pradesh": "north",
    "diu_and_daman": "north",
    "maharashtra": "west",
    "gujarat": "west",
    "goa": "west",
    "west_bengal": "east",
    "orissa": "east",
    "jharkhand": "east",
    "bihar": "east",
    "chhattisgarh": "east",
    "punjab": "east",
    "chandigarh": "east",
    "assam": "north_east",
    "tripura": "north_east",
    "meghalaya": "north_east",
    "arunachal_pradesh": "north_east",
    "manipur": "north_east",
    "nagaland": "north_east",
    "sikkim": "north_east",
    "jammu": "north_east",
}

GP_DESTINATIONS = {
    "karnataka": "south",
    "tamil_nadu": "south",
    "telangana": "south",
    "kerala": "south",
    "andhra_pradesh": "south",
    "pondicherry": "south",
    "uttar_pradesh": "north",
    "delhi": "north",
    "haryana": "north",
    "uttarakhand": "north",
    "himachal_pradesh": "north",
    "rajasthan": "north",
    "madhya_pradesh": "north",
    "punjab": "north",
    "chandigarh": "north",
    "maharashtra": "west",
    "gujarat": "west",
    "goa": "west",
    "diu_and_daman": "west",
    "west_bengal": "east",
    "orissa": "east",
    "jharkhand": "east",
    "bihar": "east",
    "chhattisgarh": "east",
    "assam": "north_east",
    "tripura": "north_east",
    "meghalaya": "north_east",
    "arunachal_pradesh": "north_east",
    "manipur": "north_east",
    "nagaland": "north_east",
    "sikkim": "north_east",
}

SAFEXPRESS_DESTINATIONS = {
    "andhra_pradesh": "a",
    "karnataka": "a",
    "tamil_nadu": "a",
    "telangana": "a",
    "maharashtra": "b",
    "madhya_pradesh": "b",
    "goa": "b",
    "kerala": "b",
    "pondicherry": "b",
    "gujarat": "b",
    "daman_and_diu": "c",
    "dadra_and_nagar_haveli": "c",
    "delhi": "c",
    "uttar_pradesh": "c",
    "haryana": "c",
    "rajasthan": "c",
    "punjab": "d",
    "himachal_pradesh": "d",
    "jammu_and_kashmir": "d",
    "west_bengal": "d",
    "orissa": "d",
    "bihar": "d",
    "jharkhand": "d",
    "uttarakhand": "d",
    "chandigarh": "d",
    "chhattisgarh": "d",
    "assam": "e",
    "meghalaya": "e",
    "tripura": "e",
    "arunachal_pradesh": "e",
    "mizoram": "e",
    "manipur": "e",
    "nagaland": "e",
    "sikkim": "e",
}

TCI_DESTINATIONS = {
    "chandigarh": "north",
    "haryana": "north",
    "punjab": "north",
    "rajasthan": "north",
    "uttar_pradesh": "north",
    "uttarakhand": "north",
    "delhi": "north",
    "goa": "west",
    "gujarat": "west",
    "maharashtra": "west",
    "chhattisgarh": "central",
    "madhya_pradesh": "central",
    "nagpur": "central",
    "andhra_pradesh": "south",
    "karnataka": "south",
    "pondicherry": "south",
    "tamil_nadu": "south",
    "telangana": "south",
    "bihar": "east",
    "jharkhand": "east",
    "odisha": "east",
    "west_bengal": "east",
    "sikkim": "north_east",
    "arunachal_pradesh": "north_east",
    "mizoram": "north_east",
    "nagaland": "north_east",
    "tripura": "north_east",
    "assam": "north_east",
    "jammu_and_kashmir": "jk_hp",
    "himachal_pradesh": "jk_hp",
    "kerala": "kerala",
}

GLOBAL_DESTINATIONS = {
    "andhra_pradesh": "south_cluster",
    "karnataka": "south_cluster",
    "kerala": "south_cluster",
    "pondicherry": "south_cluster",
    "tamil_nadu": "south_cluster",
    "telangana": "south_cluster",
}

EKART_ZONES = {
    "north": "north",
    "east": "east",
    "west": "west",
    "south": "south",
    "north_east_jk": "north_east_jk",
}

ODA_DISTANCE_BANDS = [
    (0, 50, [600, 750, 1500, 2000, 3000, 4000, 5000, 2]),
    (51, 100, [650, 1000, 2000, 3000, 4000, 5000, 6000, 3]),
    (101, 200, [1300, 2000, 3000, 4000, 5000, 6000, 7000, 5]),
    (201, 300, [2500, 4000, 6000, 8000, 9000, 10000, 15000, 7]),
    (301, 999999, [5000, 8000, 10000, 10000, 10000, 12000, 20000, 8]),
]

ODA_WEIGHT_BANDS = [
    (0, 100),
    (100.01, 250),
    (250.01, 500),
    (500.01, 1000),
    (1000.01, 1500),
    (1500.01, 2000),
    (2000.01, 4000),
]


FREIGHT_RULES: dict[str, CarrierRule] = {
    "sri_enterprises": CarrierRule(
        key="sri_enterprises",
        label="SRI Enterprises - Road",
        contract_type="Surface Express",
        notes="Smart Express matrix revised from June 2025.",
        modes={
            "surface": ModeRule(
                key="surface",
                label="Surface Express",
                origins={"south": "South"},
                destinations=SRI_DESTINATIONS,
                destination_groups={
                    "south": "South",
                    "north": "North",
                    "west": "West",
                    "east": "East",
                    "central": "Central",
                    "north_east": "North East",
                },
                rate_matrix={
                    "south": {
                        "south": 6.0,
                        "north": 10.0,
                        "west": 8.0,
                        "east": 12.0,
                        "central": 10.0,
                        "north_east": 15.0,
                    }
                },
                charge_rule=ChargeRule(
                    fuel_percent=15.0,
                    docket_charge=100.0,
                    fov_percent=0.2,
                    fov_minimum=100.0,
                    minimum_weight_kg=25.0,
                    minimum_amount=500.0,
                    serviceability="Pin Code Based",
                    volumetric_label="L * B * H (cms) / 27000",
                    volumetric_divisor=27000.0,
                    oda_flat=1500.0,
                    remarks="Penalty on delivery delay is operational and not added to freight total.",
                ),
            )
        },
    ),
    "gp_supply_chain": CarrierRule(
        key="gp_supply_chain",
        label="GP Supply Chain - Air / Surface",
        contract_type="Courier and Surface Express",
        notes="Smart Express matrix with separate air and surface volumetric rules.",
        modes={
            "air": ModeRule(
                key="air",
                label="Courier Air",
                origins={"south": "South", "west": "West"},
                destinations=GP_DESTINATIONS,
                destination_groups={
                    "south": "South",
                    "north": "North",
                    "west": "West",
                    "east": "East",
                    "central": "Central",
                    "north_east": "North East",
                },
                rate_matrix={
                    "south": {
                        "south": 32.0,
                        "north": 54.0,
                        "west": 48.0,
                        "east": 59.0,
                        "central": 54.0,
                        "north_east": 85.0,
                    },
                    "west": {
                        "south": 52.0,
                        "north": 56.0,
                        "west": 35.0,
                        "east": 60.0,
                        "central": 85.0,
                        "north_east": 85.0,
                    },
                },
                charge_rule=ChargeRule(
                    fuel_percent=12.0,
                    docket_charge=50.0,
                    fov_percent=0.01,
                    fov_minimum=50.0,
                    minimum_weight_kg=10.0,
                    minimum_amount=0.0,
                    serviceability="Pin Code Based",
                    volumetric_label="L * B * H (cms) / 5000",
                    volumetric_divisor=5000.0,
                    oda_flat=1200.0,
                ),
            ),
            "surface": ModeRule(
                key="surface",
                label="Surface Express",
                origins={"south": "South", "west": "West"},
                destinations=GP_DESTINATIONS,
                destination_groups={
                    "south": "South",
                    "north": "North",
                    "west": "West",
                    "east": "East",
                    "central": "Central",
                    "north_east": "North East",
                },
                rate_matrix={
                    "south": {
                        "south": 16.0,
                        "north": 22.0,
                        "west": 20.0,
                        "east": 24.0,
                        "central": 22.0,
                        "north_east": 40.0,
                    },
                    "west": {
                        "south": 18.0,
                        "north": 20.0,
                        "west": 17.0,
                        "east": 25.0,
                        "central": 20.0,
                        "north_east": 40.0,
                    },
                },
                charge_rule=ChargeRule(
                    fuel_percent=10.0,
                    docket_charge=50.0,
                    fov_percent=0.01,
                    fov_minimum=50.0,
                    minimum_weight_kg=20.0,
                    minimum_amount=0.0,
                    serviceability="Pin Code Based",
                    volumetric_label="L * B * H (cms) / 1728 * 6",
                    volumetric_divisor=1728.0,
                    volumetric_multiplier=6.0,
                    oda_flat=1200.0,
                    remarks="The workbook expresses the surface volumetric rule exactly as shown above.",
                ),
            ),
        },
    ),
    "safexpress": CarrierRule(
        key="safexpress",
        label="Safexpress - Road",
        contract_type="PTL",
        notes="Surface rates are the revised May 2026 values.",
        modes={
            "surface": ModeRule(
                key="surface",
                label="Surface",
                origins={"ex_bangalore_coimbatore_mumbai": "Ex Bangalore / Coimbatore / Mumbai"},
                destinations=SAFEXPRESS_DESTINATIONS,
                destination_groups={
                    "a": "A",
                    "b": "B",
                    "c": "C",
                    "d": "D",
                    "e": "E",
                },
                rate_matrix={
                    "ex_bangalore_coimbatore_mumbai": {
                        "a": 5.51,
                        "b": 6.62,
                        "c": 8.16,
                        "d": 8.82,
                        "e": 14.33,
                    }
                },
                charge_rule=ChargeRule(
                    fuel_percent=12.0,
                    docket_charge=100.0,
                    fov_percent=0.02,
                    fov_minimum=100.0,
                    minimum_weight_kg=0.0,
                    minimum_amount=300.0,
                    serviceability="Pin code based",
                    volumetric_label="(L * B * H (cms) / 27000) * 6",
                    volumetric_divisor=27000.0,
                    volumetric_multiplier=6.0,
                    oda_flat=1500.0,
                ),
            ),
            "air": ModeRule(
                key="air",
                label="Air",
                origins={"ex_bangalore_coimbatore_mumbai": "Ex Bangalore / Coimbatore / Mumbai"},
                destinations=SAFEXPRESS_DESTINATIONS,
                destination_groups={
                    "a": "A",
                    "b": "B",
                    "c": "C",
                    "d": "D",
                    "e": "E",
                },
                rate_matrix={
                    "ex_bangalore_coimbatore_mumbai": {
                        "a": 45.0,
                        "b": 45.0,
                        "c": 50.0,
                        "d": 60.0,
                        "e": 70.0,
                    }
                },
                charge_rule=ChargeRule(
                    fuel_percent=12.0,
                    docket_charge=100.0,
                    fov_percent=0.02,
                    fov_minimum=100.0,
                    minimum_weight_kg=0.0,
                    minimum_amount=400.0,
                    serviceability="Pin code based",
                    volumetric_label="Use actual shipment rules agreed for air consignments",
                    volumetric_divisor=None,
                    oda_flat=1500.0,
                    remarks="The sheet does not state an explicit air volumetric formula; actual weight is used in this version.",
                ),
            ),
        },
    ),
    "tci_express": CarrierRule(
        key="tci_express",
        label="TCI Express - Road",
        contract_type="PTL",
        notes="Includes a distance and weight based ODA matrix.",
        modes={
            "surface": ModeRule(
                key="surface",
                label="Road",
                origins={"bangalore": "Bangalore"},
                destinations=TCI_DESTINATIONS,
                destination_groups={
                    "north": "North",
                    "west": "West",
                    "central": "Central",
                    "south": "South",
                    "east": "East",
                    "north_east": "North East",
                    "jk_hp": "J&K / HP",
                    "kerala": "Kerala",
                },
                rate_matrix={
                    "bangalore": {
                        "north": 8.0,
                        "west": 6.5,
                        "central": 6.5,
                        "south": 5.5,
                        "east": 10.0,
                        "north_east": 15.0,
                        "jk_hp": 15.0,
                        "kerala": 5.5,
                    }
                },
                charge_rule=ChargeRule(
                    fuel_percent=10.0,
                    docket_charge=100.0,
                    fov_percent=0.02,
                    fov_minimum=100.0,
                    minimum_weight_kg=20.0,
                    minimum_amount=300.0,
                    serviceability="Pin code based",
                    volumetric_label="L * B * H (cms) / 27000",
                    volumetric_divisor=27000.0,
                    oda_flat=None,
                    oda_mode="matrix",
                ),
            )
        },
    ),
    "global_transport": CarrierRule(
        key="global_transport",
        label="Global Transport - Surface (South)",
        contract_type="Courier",
        notes="Location based southern lane contract from Bangalore.",
        modes={
            "courier": ModeRule(
                key="courier",
                label="Courier",
                origins={"bangalore": "Bangalore"},
                destinations=GLOBAL_DESTINATIONS,
                destination_groups={"south_cluster": "South Cluster"},
                rate_matrix={
                    "bangalore": {
                        "andhra_pradesh": 14.0,
                        "karnataka": 12.0,
                        "kerala": 15.0,
                        "pondicherry": 14.0,
                        "tamil_nadu": 14.0,
                        "telangana": 14.0,
                    }
                },
                charge_rule=ChargeRule(
                    fuel_percent=10.0,
                    docket_charge=20.0,
                    fov_percent=0.0,
                    fov_minimum=0.0,
                    minimum_weight_kg=6.0,
                    minimum_amount=0.0,
                    serviceability="Location based",
                    volumetric_label="1 CFT = 1 kg",
                    volumetric_divisor=28316.8,
                    oda_flat=None,
                    remarks="Actual weight should be equal to volumetric weight per contract note.",
                ),
            )
        },
    ),
    "ekart": CarrierRule(
        key="ekart",
        label="Ekart - Road",
        contract_type="Surface",
        notes="All India per kg zone matrix.",
        modes={
            "surface": ModeRule(
                key="surface",
                label="Surface",
                origins={
                    "north": "North",
                    "east": "East",
                    "west": "West",
                    "south": "South",
                    "north_east_jk": "North East / J&K",
                },
                destinations=EKART_ZONES,
                destination_groups={
                    "north": "North",
                    "east": "East",
                    "west": "West",
                    "south": "South",
                    "north_east_jk": "North East / J&K",
                },
                rate_matrix={
                    "north": {"north": 5.5, "east": 9.0, "west": 8.0, "south": 8.0, "north_east_jk": 15.0},
                    "east": {"north": 11.0, "east": 5.5, "west": 14.0, "south": 10.0, "north_east_jk": 10.0},
                    "west": {"north": 8.0, "east": 12.0, "west": 5.5, "south": 6.5, "north_east_jk": 15.0},
                    "south": {"north": 8.0, "east": 10.0, "west": 6.5, "south": 5.5, "north_east_jk": 15.0},
                    "north_east_jk": {"north": 15.0, "east": 10.0, "west": 15.0, "south": 15.0, "north_east_jk": 9.0},
                },
                charge_rule=ChargeRule(
                    fuel_percent=0.0,
                    docket_charge=0.0,
                    fov_percent=0.0,
                    fov_minimum=0.0,
                    minimum_weight_kg=0.0,
                    minimum_amount=0.0,
                    serviceability="Zone based",
                    volumetric_label="Actual weight",
                    volumetric_divisor=None,
                ),
            )
        },
    ),
}


def normalized_label(code: str) -> str:
    return code.replace("_", " ").replace("jk", "J&K").title()

