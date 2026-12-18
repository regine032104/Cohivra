import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const require = createRequire(import.meta.url);
const headers = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ["VITE_", "NEXT_PUBLIC_", "COHIVRA_API_ORIGIN"]);
  // Existing installations can keep their public settings in .env.local.
  const keys = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "COHIVRA_CLOUD", "PASSWORD_LOGIN"];
  const define = Object.fromEntries(keys.map(key => [
    "import.meta.env.VITE_" + key, JSON.stringify(env["VITE_" + key] ?? env["NEXT_PUBLIC_" + key] ?? ""),
  ]));
  const server = {
    port: Number(process.env.PORT || 3000), strictPort: true, headers,
    proxy: {
      "/api/v1": {
        target: env.COHIVRA_API_ORIGIN || "http://127.0.0.1:8010",
        changeOrigin: true, proxyTimeout: 60000,
      },
    },
  };
  return {
    plugins: [react(), tailwindcss()],
    define,
    server,
    preview: server,
    // Discover worker dependencies before opening an editor to avoid a dev reload mid-draft.
    optimizeDeps: { include: ["nspell", "harper.js", "harper.js/binary"] },
    worker: { format: "es" },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
        "@dictionary": dirname(require.resolve("dictionary-en")),
      },
      dedupe: ["react", "react-dom"],
    },
  };
});
