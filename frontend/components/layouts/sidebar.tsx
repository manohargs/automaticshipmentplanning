'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { IRootState } from '@/store';
import { toggleSidebar } from '@/store/themeConfigSlice';
import IconCaretsDown from '@/components/icon/icon-carets-down';
import IconMenuDashboard from '@/components/icon/menu/icon-menu-dashboard';
import IconMenuForms from '@/components/icon/menu/icon-menu-forms';

const navigation = [
    {
        href: '/',
        label: 'Control Tower',
        description: 'Carton and freight dashboard',
        icon: IconMenuDashboard,
    },
    {
        href: '/shipment-planner',
        label: 'Shipment Planner',
        description: 'Automatic weight and freight planning',
        icon: IconMenuForms,
    },
    {
        href: '/#freight',
        label: 'Freight Engine',
        description: 'Carrier and contract calculator',
        icon: IconMenuForms,
    },
];

const Sidebar = () => {
    const pathname = usePathname();
    const dispatch = useDispatch();
    const semidark = useSelector((state: IRootState) => state.themeConfig.semidark);

    return (
        <div className={semidark ? 'dark' : ''}>
            <nav
                className={`sidebar fixed bottom-0 top-0 z-50 h-full min-h-screen w-[260px] shadow-[5px_0_25px_0_rgba(94,92,154,0.1)] transition-all duration-300 ${
                    semidark ? 'text-white-dark' : ''
                }`}
            >
                <div className="flex h-full flex-col bg-white dark:bg-black">
                    <div className="flex items-center justify-between border-b border-[#e0e6ed] px-4 py-4 dark:border-[#1b2e4b]">
                        <Link href="/" className="flex items-center gap-3">
                            <Image src="/helthium-logo.png" alt="Healthium" width={132} height={40} className="h-auto w-32" />
                        </Link>

                        <button
                            type="button"
                            className="collapse-icon flex h-8 w-8 items-center rounded-full transition duration-300 hover:bg-gray-500/10 rtl:rotate-180 dark:text-white-light dark:hover:bg-dark-light/10"
                            onClick={() => dispatch(toggleSidebar())}
                        >
                            <IconCaretsDown className="m-auto rotate-90" />
                        </button>
                    </div>

                    <div className="px-5 py-6">
                        <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-primary">Packaging Intelligence</p>
                        <h2 className="mt-3 text-xl font-extrabold text-[#1f2c56] dark:text-white">Healthium Control Tower</h2>
                        <p className="mt-2 text-sm text-white-dark">
                            Packaging optimization, freight contracts, and shipment planning in one workspace.
                        </p>
                    </div>

                    <div className="px-4">
                        <p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-[0.28em] text-white-dark">Workspace</p>
                        <ul className="space-y-2 font-semibold">
                            {navigation.map((item) => {
                                const Icon = item.icon;
                                const active = pathname === item.href || (pathname === '/' && item.href === '/');
                                return (
                                    <li key={item.label}>
                                        <Link
                                            href={item.href}
                                            className={`group flex items-start gap-3 rounded-xl border px-3 py-3 transition ${
                                                active
                                                    ? 'border-primary bg-primary/[0.08] text-primary'
                                                    : 'border-transparent text-[#506690] hover:border-[#e0e6ed] hover:bg-[#f4f7ff] hover:text-[#1f2c56] dark:hover:border-[#1b2e4b] dark:hover:bg-[#0e1726]'
                                            }`}
                                        >
                                            <span className="mt-0.5 rounded-lg bg-white p-2 shadow-sm dark:bg-[#0e1726]">
                                                <Icon className="h-5 w-5 shrink-0" />
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block text-sm font-bold">{item.label}</span>
                                                <span className="mt-1 block text-xs font-medium text-white-dark">{item.description}</span>
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>

                    <div className="mt-auto px-4 pb-5">
                        <div className="rounded-2xl bg-[#0f172a] p-4 text-white">
                            <p className="text-xs font-bold uppercase tracking-[0.25em] text-warning">Status</p>
                            <h3 className="mt-2 text-lg font-bold">Operational</h3>
                            <p className="mt-2 text-xs text-white/70">
                                Carton engine and freight engine are available from the main dashboard route.
                            </p>
                        </div>
                    </div>
                </div>
            </nav>
        </div>
    );
};

export default Sidebar;
