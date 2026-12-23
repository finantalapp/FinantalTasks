import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // pdfkit reads its font data from disk, and the report fonts are loaded at runtime.
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: { "/reports/export": ["./src/assets/fonts/IBMPlexSansArabic-*.ttf"] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default config;
