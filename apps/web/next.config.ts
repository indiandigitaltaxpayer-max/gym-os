import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep dev artifacts isolated so a production build cannot invalidate a running dev server.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  async rewrites() {
    const upstream = process.env.API_PROXY_ORIGIN?.trim() || (process.env.NODE_ENV === "development" ? "http://127.0.0.1:4000" : undefined);
    if (!upstream) return [];
    const url = new URL(upstream);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("API_PROXY_ORIGIN must be an HTTPS origin (or localhost for testing)");
    return [{ source: "/v1/:path*", destination: `${url.origin}/v1/:path*` }];
  },
};

export default nextConfig;
