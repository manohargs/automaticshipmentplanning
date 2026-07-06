'use client';

import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import { IRootState } from '@/store';
import { toggleSidebar, toggleTheme } from '@/store/themeConfigSlice';
import IconMenu from '@/components/icon/icon-menu';
import IconSun from '@/components/icon/icon-sun';
import IconMoon from '@/components/icon/icon-moon';

const Header = () => {
    const dispatch = useDispatch();
    const themeConfig = useSelector((state: IRootState) => state.themeConfig);
    const isDark = themeConfig.theme === 'dark';

    return (
        <header className="z-20 bg-[#fafafa] px-4 pt-4 dark:bg-[#060818] sm:px-6">
            <div className="panel mb-5 flex flex-col gap-4 border border-[#e0e6ed] !p-4 dark:border-[#1b2e4b] md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e0e6ed] bg-white text-[#1f2c56] shadow-sm transition hover:bg-[#f4f7ff] dark:border-[#1b2e4b] dark:bg-[#0e1726] dark:text-white"
                        onClick={() => dispatch(toggleSidebar())}
                    >
                        <IconMenu className="h-5 w-5" />
                    </button>
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.25em] text-primary">Healthium Workspace</p>
                        <h1 className="text-2xl font-extrabold text-[#1f2c56] dark:text-white">Packaging and freight command center</h1>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <Link href="/" className="btn btn-outline-primary">
                        Dashboard Home
                    </Link>
                    <button
                        type="button"
                        className="btn btn-outline-primary gap-2"
                        onClick={() => dispatch(toggleTheme(isDark ? 'light' : 'dark'))}
                    >
                        {isDark ? <IconSun className="h-4.5 w-4.5" /> : <IconMoon className="h-4.5 w-4.5" />}
                        {isDark ? 'Light Mode' : 'Dark Mode'}
                    </button>
                    <div className="rounded-xl bg-[#f4f7ff] px-4 py-2 text-right dark:bg-[#0e1726]">
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Access</p>
                        <p className="text-sm font-semibold text-[#1f2c56] dark:text-white">Admin Session</p>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Header;
