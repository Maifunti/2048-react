import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["react-native-web"],
  turbopack: {
    resolveAlias: { "react-native": "react-native-web" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
