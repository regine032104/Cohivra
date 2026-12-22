export function websiteConfig(origin?: string, direct = false) {
  const spa = { source: "/((?!api/|assets/).*)", destination: "/index.html" };
  const headers = [{
    source: "/(.*)",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
    ],
  }];
  if (direct) {
    if (origin) throw new Error("Choose either direct Supabase or a trusted Laravel origin.");
    return { framework: "vite", rewrites: [spa], headers };
  }
  const message = "Set COHIVRA_API_ORIGIN to the trusted HTTPS Laravel origin before deploying.";
  if (!origin) throw new Error(message);
  const api = new URL(origin);
  if (api.protocol !== "https:" || api.origin + "/" !== api.href ||
      api.username || api.password || !api.hostname.includes(".") ||
      /(^|\.)(example\.(org|com|net)|localhost|local|invalid|test)$/.test(api.hostname) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(api.hostname)) throw new Error(message);
  return {
    framework: "vite",
    rewrites: [
      { source: "/api/v1/:path*", destination: api.origin + "/api/v1/:path*" },
      spa,
    ],
    headers,
  };
}
