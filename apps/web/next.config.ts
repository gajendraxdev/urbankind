import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import path from "node:path";

const workspaceEnv = path.resolve(process.cwd(), "../../.env");
if (existsSync(workspaceEnv)) process.loadEnvFile(workspaceEnv);

const nextConfig: NextConfig = {
  // Preserve the requested hostname in auth redirects, including loopback previews.
  skipMiddlewareUrlNormalize: true,
  // Linux CI produces the standalone release. Normal local builds also work
  // on Windows machines where creating native symlinks requires extra rights.
  output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined,
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  distDir: process.env.NEXT_BUILD_DIR ?? ".next",
  transpilePackages: ["@urbankind/shared", "@urbankind/db"],
  async rewrites() {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    return [
      { source: "/backend/:path*", destination: `${api}/:path*` },
      { source: "/uploads/:path*", destination: `${api}/uploads/:path*` },
      { source: "/media/:path*", destination: `${api}/media/:path*` },
    ];
  },
};

export default nextConfig;
