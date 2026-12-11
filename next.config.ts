import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  // ملفات الكتب خاصة (خارج public) فيجب تضمينها صراحةً في دوال الخادم
  outputFileTracingIncludes: {
    "/api/book/[id]": ["./content/library/books/**/*"],
    "/api/search": ["./content/library/search.json"],
  },
  allowedDevOrigins: ["192.168.0.111"],
};

export default nextConfig;
