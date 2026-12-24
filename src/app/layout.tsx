import type { Metadata, Viewport } from "next"
import { Providers } from "@/components/providers"
import { modoDemo } from "@/features/plano/cliente-planos"
import { FaixaPrototipo } from "@/features/prototipo/components/FaixaPrototipo"
import "./globals.css"

export const metadata: Metadata = {
  title: modoDemo ? "CriarCE · Jornada Hard" : "CriarCE · Plano de Negócios",
  description: "Plano de negócios guiado para startups cearenses.",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-prototipo={modoDemo ? "" : undefined} suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>
          {modoDemo && <FaixaPrototipo />}
          {children}
        </Providers>
      </body>
    </html>
  )
}
