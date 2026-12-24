import { verificarCompletude } from "@/features/plano/completude"
import { planoDaStartup, type Jornada, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import { ETAPAS } from "@/lib/etapas"
import type { BusinessPlan } from "@/types/business-plan"

export type SecaoDocumento = { campo: string; titulo: string; ajuda: string; exemploIa: string }

/** Os `campo` são os mesmos dos dados iniciais. Os exemplos são fixos e fictícios. */
export const SECOES: Record<"requisitos" | "levantamento", readonly SecaoDocumento[]> = {
  requisitos: [
    {
      campo: "objetivos",
      titulo: "Objetivos",
      ajuda: "Diga o que o projeto quer alcançar e para quem.",
      exemploIa: "Ajudar [público] a resolver [problema], com um resultado que possa ser medido em [prazo].",
    },
    {
      campo: "requisitos",
      titulo: "Requisitos",
      ajuda: "Liste o que o produto precisa fazer e em quais condições.",
      exemploIa: "O produto mede [grandeza] a cada [intervalo], avisa a pessoa quando [condição] e funciona por [autonomia] sem energia da rede.",
    },
    {
      campo: "entregas",
      titulo: "Entregas",
      ajuda: "Descreva o que será entregue ao fim do projeto.",
      exemploIa: "Protótipo funcional de [produto], registro dos testes e guia de instalação.",
    },
    {
      campo: "escopoNegativo",
      titulo: "Escopo negativo",
      ajuda: "Registre o que fica fora do projeto.",
      exemploIa: "Ficam fora desta versão [funcionalidade] e [serviço].",
    },
    {
      campo: "tarefas",
      titulo: "Tarefas",
      ajuda: "Liste os principais passos até a entrega.",
      exemploIa: "Escolher os componentes, montar o circuito, programar o essencial e testar com [quem vai usar].",
    },
    {
      campo: "aprovacao",
      titulo: "Aprovação",
      ajuda: "Explique como saber que o projeto atendeu ao esperado.",
      exemploIa: "O protótipo opera por [período] em ambiente real, com erro de até [limite], acompanhado por [quem aprova].",
    },
  ],
  levantamento: [
    {
      campo: "contexto",
      titulo: "Contexto",
      ajuda: "Descreva a situação de hoje e quem convive com ela.",
      exemploIa: "Hoje, [público] faz [atividade] de forma manual, o que causa [consequência].",
    },
    {
      campo: "abordagens",
      titulo: "Abordagens",
      ajuda: "Compare os caminhos técnicos considerados.",
      exemploIa: "Caminho A: [solução], mais simples de montar. Caminho B: [solução], com maior alcance e custo.",
    },
    {
      campo: "dados",
      titulo: "Dados",
      ajuda: "Liste os dados que o produto coleta ou usa.",
      exemploIa: "[Grandeza medida], horário da leitura e nível da bateria.",
    },
    {
      campo: "sugestoes",
      titulo: "Sugestões",
      ajuda: "Indique por onde começar.",
      exemploIa: "Começar com uma unidade em [local], medindo só o essencial, antes de ampliar.",
    },
    {
      campo: "pontosDeAtencao",
      titulo: "Pontos de atenção",
      ajuda: "Registre riscos e cuidados.",
      exemploIa: "Calibração do sensor, proteção contra água e poeira e sinal de rede no local.",
    },
    {
      campo: "pesquisar",
      titulo: "O que pesquisar",
      ajuda: "Anote as dúvidas que ainda faltam responder.",
      exemploIa: "Verificar fornecedores de [componente], consumo de energia e normas aplicáveis.",
    },
  ],
}

export type Falta = { nome: string; href: string }

export function oQueFalta(id: StartupId, tipo: TipoDocumento, jornada: Jornada, plano: BusinessPlan | null): Falta[] {
  if (tipo !== "plano") {
    const { respostas } = jornada.documentos[tipo]
    return SECOES[tipo]
      .filter(({ campo }) => !respostas[campo]?.trim())
      .map(({ campo, titulo }) => ({ nome: titulo, href: `/documentos/${tipo}#${campo}` }))
  }
  if (!plano) return []
  const telas = ETAPAS.flatMap((e) => e.telas)
  return verificarCompletude(plano).map(({ codigo, tela, pendencias }) => ({
    nome: `${tela}: ${pendencias.join(", ")}`,
    href: `/planos/${planoDaStartup[id]}/${telas.find((t) => t.codigo.startsWith(codigo))!.slug}`,
  }))
}
