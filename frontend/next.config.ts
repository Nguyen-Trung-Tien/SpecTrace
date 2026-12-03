import type { NextConfig } from "next";
import { validateFrontendEnv } from "./src/lib/env";

validateFrontendEnv();

const nextConfig: NextConfig = {
  transpilePackages: ["@spectrace/shared"],
};

export default nextConfig;
