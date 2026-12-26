import type { ComponentProps } from "react"
import { Confirmacao } from "@/components/shared/Confirmacao"

// Mudar este texto exige uma versão nova do consentimento, e com ela um novo aceite.
const TEXTO =
  "Para pesquisar preços, o CriarCE envia o item, as especificações e o link ou modelo à OpenAI, que prepara a busca e compara os resultados. O Serper consulta o Google e recebe só a frase de busca e, de cada oferta escolhida, o nome da loja e do produto. As duas empresas podem processar dados fora do Brasil. O nome da startup, a quantidade e os documentos não são enviados. Evite escrever nomes de pessoas nesses campos. Você pode retirar a autorização quando quiser."

type Props = Pick<ComponentProps<typeof Confirmacao>, "origem" | "confirmar" | "aoFechar">

/** Antes da primeira pesquisa. O foco volta para o botão que a pediu. */
export const AutorizacaoDaPesquisa = ({ origem, ...props }: Props) => (
  <Confirmacao titulo="Pesquisar preços com IA" efeito={TEXTO} acao="Concordo e continuar" recusar="Agora não" origem={origem} destino={{ current: origem }} {...props} />
)
