import { redirect } from "next/navigation"

/** Só existe no build da demonstração (GitHub Pages), onde os redirects do next.config não valem. */
export default function Page() {
  redirect("/entrar")
}