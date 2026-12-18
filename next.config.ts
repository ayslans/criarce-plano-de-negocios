import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Esconde o indicador "N" do Next em desenvolvimento; erros continuam aparecendo.
  devIndicators: false,
  // A raiz não tem conteúdo próprio: a tela de entrada (T0.01) é a porta do app.
  redirects: async () => [{ source: "/", destination: "/entrar", permanent: false }],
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
