import ShipmentPlanner from '@/components/shipment-planner';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Healthium Shipment Planner',
};

const ShipmentPlannerPage = () => {
    return <ShipmentPlanner />;
};

export default ShipmentPlannerPage;
