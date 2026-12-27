import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /** The old address forwards every page to the new one, so old links and bookmarks keep working. */
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "srd-dm.vercel.app" }],
        destination: "https://pocketquestrpg.com/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
