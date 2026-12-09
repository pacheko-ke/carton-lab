import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/production",
          destination: "/production/admin",
        },
        {
          source: "/production/studio",
          destination: "/app",
        },
        { source: "/cartonlab/:path*", destination: "/packstudio/:path*" },
        { source: "/cartonlab-icon.png", destination: "/packstudio-icon.png" },
        { source: "/cartonlab-symbol.png", destination: "/packstudio-symbol.png" },
        {
          source: "/production/viewer/:machineName",
          destination: "/production/admin?view=stations&machine=:machineName",
        },
      ],
    };
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
