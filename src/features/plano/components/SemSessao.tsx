import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"

/** No lugar da situação do salvamento, quando a sessão termina com texto que só existe nesta aba. */
export const SemSessao = () => (
  <p role="alert" className="text-negativo">
    Sua sessão expirou, e há texto que ainda não foi salvo. Entre de novo em outra aba e volte a esta. <LinkEntrarEmOutraAba />
  </p>
)
