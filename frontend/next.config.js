/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    swcMinify: true,
    distDir: 'next-build',
    eslint: {
        ignoreDuringBuilds: true,
    },
    experimental: {
        typedRoutes: false,
    },
};

module.exports = nextConfig;
