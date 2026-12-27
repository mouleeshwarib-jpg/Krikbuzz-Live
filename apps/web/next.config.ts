import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@krikbuzz/shared'],
  async redirects() {
    return [
      {
        source: '/match/demo',
        destination: '/matches',
        permanent: false,
      },
      {
        source: '/match/demo/:path*',
        destination: '/matches',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
