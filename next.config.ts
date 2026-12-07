import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* App interativo e client-side: sem cache de componentes.
     As páginas de roteiro carregam dados do navegador (localStorage/Supabase)
     e por isso são dinâmicas (export const dynamic = "force-dynamic"). */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
