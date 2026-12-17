import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The chat API reads the /knowledge folder at run time, so it must be shipped with the function.
  outputFileTracingIncludes: {
    "/api/chat": ["./knowledge/**/*"],
    "/chat": ["./knowledge/**/*"],
    "/embed": ["./knowledge/**/*"],
  },
  // Tailwind CSS v4.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
