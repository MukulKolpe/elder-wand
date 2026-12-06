import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // `next dev` would otherwise write an AGENTS.md into the app.
  agentRules: false,
  // The prover ships TypeScript source, so Next compiles it with the app.
  transpilePackages: ["@elder-wand/prover"],
  turbopack: {
    rules: {
      // Only the global sheet goes through Tailwind, so CSS modules keep their class names.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
