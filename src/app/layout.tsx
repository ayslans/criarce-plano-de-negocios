import type { Metadata, Viewport } from "next"
import { Providers } from "@/components/providers"
import { modoDemo } from "@/features/plano/cliente-planos"
import { FaixaPrototipo } from "@/features/prototipo/components/FaixaPrototipo"
import "./globals.css"

export const metadata: Metadata = {
  title: "CriarCE · Jornada Hard",
  description: "A jornada guiada das startups cearenses de hardware, da ideia ao DemoDay.",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>
          {modoDemo && <FaixaPrototipo />}
          {children}
        </Providers>
      </body>
    </html>
  )
}
