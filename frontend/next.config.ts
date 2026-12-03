import type { NextConfig } from "next";
import { validateFrontendEnv } from "./src/lib/env";

validateFrontendEnv();

const nextConfig: NextConfig = {
  output:
    process.env.NEXT_STANDALONE === "true" || process.platform !== "win32"
      ? "standalone"
      : undefined,
  transpilePackages: ["@spectrace/shared"],
};

export default nextConfig;
