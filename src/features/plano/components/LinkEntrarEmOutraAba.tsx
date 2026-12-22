/** Nova aba: esta continua aberta, com as alterações que ainda não foram salvas. */
export const LinkEntrarEmOutraAba = ({ href = "/entrar" }: { href?: string }) => (
  <a href={href} target="_blank" rel="noopener" className="font-semibold underline underline-offset-4">
    Entrar em outra aba
  </a>
)
