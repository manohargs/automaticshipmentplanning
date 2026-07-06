import HealthiumDashboard from '@/components/healthium-dashboard';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Healthium Packaging Intelligence',
};

const Dashboard = () => {
    return <HealthiumDashboard />;
};

export default Dashboard;
