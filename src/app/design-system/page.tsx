import type { Metadata } from "next"
import { Vitrine } from "./Vitrine"

export const metadata: Metadata = { title: "Design system · Jornada Hard", robots: { index: false } }

export default function Page() {
  return <Vitrine />
}
