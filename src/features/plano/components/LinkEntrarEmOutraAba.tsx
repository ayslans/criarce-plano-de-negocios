import Link from "next/link"

/** Nova aba: esta continua aberta, com as alterações que ainda não foram salvas. */
export const LinkEntrarEmOutraAba = () => (
  <Link href="/entrar" target="_blank" rel="noopener" className="font-semibold underline underline-offset-4">
    Entrar em outra aba
  </Link>
)
