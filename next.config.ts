import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.LOCAL_BACKEND_ENABLED === "1" ? undefined : "export",
  images: {
    unoptimized: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
