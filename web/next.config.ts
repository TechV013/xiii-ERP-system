import type { NextConfig } from "next";

const backend = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    return [
      { source: "/api/method/:path*", destination: `${backend}/api/method/:path*` },
      { source: "/api/health", destination: `${backend}/api/health` },
    ];
  },
};

export default nextConfig;
