import type { NextConfig } from "next";

/**
 * GITHUB_PAGES=1 gera a demonstração estática publicada no GitHub Pages:
 * sem servidor, os planos ficam no navegador (NEXT_PUBLIC_MODO_DEMO) e o site vive em uma subpasta.
 */
const paraPages = process.env.GITHUB_PAGES === "1";
const basePath = paraPages ? (process.env.PAGES_BASE_PATH ?? "/criarce-plano-de-negocios") : "";

const turbopack: NextConfig["turbopack"] = {
  rules: {
    "*.css": {
      loaders: ["@tailwindcss/turbopack"],
      as: "*.css",
    },
  },
};

// Em desenvolvimento não há Nginx: o próprio Next envia a API e o login ao FastAPI.
const API_URL = process.env.API_URL || "http://127.0.0.1:8000";
const paraApi = ["api", "auth"].map((raiz) => ({
  source: `/${raiz}/:path*`,
  destination: `${API_URL.replace(/\/+$/, "")}/${raiz}/:path*`,
}));

const servidor: NextConfig = {
  // O Dockerfile define NEXT_OUTPUT=standalone; fora dele o app segue com `next start`.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Esconde o indicador "N" do Next em desenvolvimento; erros continuam aparecendo.
  devIndicators: false,
  // A raiz não tem conteúdo próprio: a tela de entrada (T0.01) é a porta do app.
  redirects: async () => [
    { source: "/", destination: "/entrar", permanent: false },
    // Endereço que existiu até o parecer passar ao mentor.
    { source: "/planos/:id/parecer", destination: "/planos/:id/relatorio", permanent: false },
  ],
  rewrites: async () => (process.env.NODE_ENV === "production" ? [] : { beforeFiles: paraApi }),
  turbopack,
};

const demonstracaoEstatica: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  // Só .tsx vira rota: exclui os Route Handlers (route.ts) e inclui a raiz da demonstração (page.demo.tsx).
  pageExtensions: ["demo.tsx", "tsx"],
  env: { NEXT_PUBLIC_MODO_DEMO: "1", NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack,
};

export default paraPages ? demonstracaoEstatica : servidor;
