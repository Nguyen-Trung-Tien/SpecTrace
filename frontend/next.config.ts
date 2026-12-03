import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { validateFrontendEnv } from "./src/lib/env";

validateFrontendEnv();

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output:
    process.env.NEXT_STANDALONE === "true" || process.platform !== "win32"
      ? "standalone"
      : undefined,
  transpilePackages: ["@spectrace/shared"],
};

export default withNextIntl(nextConfig);
