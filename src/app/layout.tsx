import type { Metadata } from "next"
import { Inter, Sora } from "next/font/google"
import { Providers } from "@/components/providers"
import "./globals.css"

const sora = Sora({ variable: "--font-sora", subsets: ["latin"], weight: ["600", "700", "800"] })
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600", "700"] })

export const metadata: Metadata = {
  title: "CriarCE · Plano de Negócios",
  description: "Plano de negócios guiado para startups cearenses.",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${sora.variable} ${inter.variable}`}>
      <body className="min-h-screen">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
