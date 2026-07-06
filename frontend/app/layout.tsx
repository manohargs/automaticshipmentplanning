import 'react-perfect-scrollbar/dist/css/styles.css';
import '../styles/tailwind.css';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: {
        template: '%s | VRISTO - Multipurpose Tailwind Dashboard Template',
        default: 'VRISTO - Multipurpose Tailwind Dashboard Template',
    },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html
            lang="en"
            style={
                {
                    '--font-nunito': "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                } as React.CSSProperties
            }
        >
            <body>{children}</body>
        </html>
    );
}
