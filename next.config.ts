import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep configuration clean and Vercel-ready
  reactStrictMode: true,
  // The saved hospital and city data must travel with the server code when it is deployed.
  outputFileTracingIncludes: { "/api/**": ["./data/*.json"], "/insights/**": ["./data/insights_snapshot.json"] },
  async redirects() {
    return [
      {
        source: "/asli-kharcha",
        destination: "/cost?view=real",
        permanent: false,
      },
      {
        source: "/report",
        destination: "/scan?mode=report",
        permanent: false,
      },
      {
        source: "/bill-check",
        destination: "/scan?mode=bill",
        permanent: false,
      },
      {
        source: "/hospitals",
        destination: "/find-care?tab=hospitals",
        permanent: false,
      },
      {
        source: "/doctors",
        destination: "/find-care?tab=doctors",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
