import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /** Lets a page that has been open for a while notice that a newer version of the site has gone live. */
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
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
