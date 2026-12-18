import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Esconde o indicador "N" do Next em desenvolvimento; erros continuam aparecendo.
  devIndicators: false,
  // A raiz não tem conteúdo próprio: a lista de planos é a porta de entrada.
  redirects: async () => [{ source: "/", destination: "/planos", permanent: false }],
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
