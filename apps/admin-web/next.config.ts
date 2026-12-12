import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: [
    '@abarhost/ui',
    '@abarhost/localization',
    '@abarhost/contracts',
    '@abarhost/api-client',
  ],
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
