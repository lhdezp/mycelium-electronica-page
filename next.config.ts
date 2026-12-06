import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs", "cloudinary"],
  experimental: {
    serverActions: {
      // Cloudinary uploads travel inside a Server Action. Keep it under the
      // 4.5 MB request-body limit enforced by Vercel's free tier.
      bodySizeLimit: "4mb",
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
