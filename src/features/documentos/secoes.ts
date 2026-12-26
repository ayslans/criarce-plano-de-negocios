import type { Orientacao } from "@/components/shared/BotaoOrientacao"

/** Os documentos feitos só de textos, um por seção. */
export type TipoDeTexto = "requisitos" | "levantamento"

/** Os `campo` são os do servidor e os do protótipo. `exemploIa`, fixo e fictício, serve só ao protótipo. */
export type SecaoDocumento = { campo: string; titulo: string; orientacao: Orientacao; exemploIa: string }

type Texto = { campo: string; titulo: string; finalidade: string; como: string; exemplo: string; exemploIa: string }

const secao = ({ campo, titulo, finalidade, como, exemplo, exemploIa }: Texto): SecaoDocumento => ({
  campo,
  titulo,
  orientacao: { finalidade, itens: [{ campo: titulo, como, exemplo }] },
  exemploIa,
})

export const SECOES: Record<TipoDeTexto, readonly SecaoDocumento[]> = {
  requisitos: [
    secao({
      campo: "objetivos",
      titulo: "Objetivos",
      finalidade: "Diga o que o projeto quer alcançar e para quem.",
      como: "Escreva de um a três objetivos. Em cada um, diga quem se beneficia e como o resultado será medido.",
      exemplo: "Avisar pequenos fruticultores da hora de irrigar e reduzir em 20% o uso de água em uma safra.",
      exemploIa: "Ajudar [público] a resolver [problema], com um resultado que possa ser medido em [prazo].",
    }),
    secao({
      campo: "requisitos",
      titulo: "Requisitos",
      finalidade: "Liste o que o produto precisa fazer e em quais condições.",
      como: "Um requisito por linha. Comece pelo que é indispensável e inclua condições de uso, como local, energia e conexão.",
      exemplo: "Medir a umidade do solo a cada 30 minutos. Funcionar 30 dias com bateria. Resistir à chuva.",
      exemploIa: "O produto mede [grandeza] a cada [intervalo], avisa a pessoa quando [condição] e funciona por [autonomia] sem energia da rede.",
    }),
    secao({
      campo: "entregas",
      titulo: "Entregas",
      finalidade: "Descreva o que será entregue ao fim do projeto.",
      como: "Liste itens que possam ser mostrados ou testados, e não atividades.",
      exemplo: "Protótipo com dois sensores, painel no celular e guia de instalação.",
      exemploIa: "Protótipo funcional de [produto], registro dos testes e guia de instalação.",
    }),
    secao({
      campo: "escopoNegativo",
      titulo: "Escopo negativo",
      finalidade: "Registre o que fica fora do projeto.",
      como: "Pense no que alguém poderia esperar e que não será feito agora.",
      exemplo: "Ficam fora o acionamento automático da bomba e a previsão do tempo.",
      exemploIa: "Ficam fora desta versão [funcionalidade] e [serviço].",
    }),
    secao({
      campo: "tarefas",
      titulo: "Tarefas",
      finalidade: "Liste os principais passos até a entrega.",
      como: "Coloque os passos em ordem, com o prazo previsto de cada um. Prefira funções a nomes de pessoas.",
      exemplo: "Semana 1: escolher os componentes. Semanas 2 e 3: montar e programar. Semana 4: testar em campo.",
      exemploIa: "Escolher os componentes, montar o circuito, programar o essencial e testar com [quem vai usar].",
    }),
    secao({
      campo: "aprovacao",
      titulo: "Aprovação",
      finalidade: "Explique como saber que o projeto atendeu ao esperado.",
      como: "Descreva o teste, a medida que precisa ser alcançada e quem confirma o resultado.",
      exemplo: "O protótipo mede por 15 dias em um pomar, com diferença de até 5% de um medidor de referência.",
      exemploIa: "O protótipo opera por [período] em ambiente real, com erro de até [limite], acompanhado por [quem aprova].",
    }),
  ],
  levantamento: [
    secao({
      campo: "contexto",
      titulo: "Contexto",
      finalidade: "Descreva a situação de hoje e quem convive com ela.",
      como: "Conte como o problema é resolvido agora e o que isso custa em tempo, dinheiro ou qualidade.",
      exemplo: "Hoje, o produtor decide a irrigação pelo toque no solo, uma vez ao dia, e costuma irrigar além do necessário.",
      exemploIa: "Hoje, [público] faz [atividade] de forma manual, o que causa [consequência].",
    }),
    secao({
      campo: "abordagens",
      titulo: "Abordagens",
      finalidade: "Compare os caminhos técnicos considerados.",
      como: "Descreva dois ou três caminhos, com a vantagem e o limite de cada um, e indique o preferido.",
      exemplo: "Sensor capacitivo: barato e durável, exige calibração. Sensor resistivo: mais simples, porém oxida.",
      exemploIa: "Caminho A: [solução], mais simples de montar. Caminho B: [solução], com maior alcance e custo.",
    }),
    secao({
      campo: "dados",
      titulo: "Dados",
      finalidade: "Liste os dados que o produto coleta ou usa.",
      como: "Para cada dado, informe a unidade, a frequência e onde ele fica guardado. Indique se algum identifica pessoas.",
      exemplo: "Umidade em %, a cada 30 minutos, guardada no aparelho e enviada uma vez por dia.",
      exemploIa: "[Grandeza medida], horário da leitura e nível da bateria.",
    }),
    secao({
      campo: "sugestoes",
      titulo: "Sugestões",
      finalidade: "Indique por onde começar.",
      como: "Escolha o menor teste que responde à maior dúvida e diga o que ele precisa mostrar.",
      exemplo: "Comparar dois sensores no mesmo vaso por uma semana antes de projetar a placa.",
      exemploIa: "Começar com uma unidade em [local], medindo só o essencial, antes de ampliar.",
    }),
    secao({
      campo: "pontosDeAtencao",
      titulo: "Pontos de atenção",
      finalidade: "Registre riscos e cuidados.",
      como: "Para cada risco, escreva como percebê-lo cedo e o que fazer.",
      exemplo: "A leitura muda com o tipo de solo. Calibrar em três solos antes do teste em campo.",
      exemploIa: "Calibração do sensor, proteção contra água e poeira e sinal de rede no local.",
    }),
    secao({
      campo: "pesquisar",
      titulo: "O que pesquisar",
      finalidade: "Anote as dúvidas que ainda faltam responder.",
      como: "Escreva em forma de pergunta e indique onde procurar a resposta.",
      exemplo: "Qual sensor resiste a adubo líquido? Consultar as fichas técnicas dos fabricantes.",
      exemploIa: "Verificar fornecedores de [componente], consumo de energia e normas aplicáveis.",
    }),
  ],
}

/** As seções vazias, cada uma com o endereço do campo. */
export const faltasDoTexto = (tipo: TipoDeTexto, textos: Record<string, string>) =>
  SECOES[tipo].filter(({ campo }) => !textos[campo]?.trim()).map(({ campo, titulo }) => ({ nome: titulo, href: `/documentos/${tipo}#${campo}` }))

/** Onde o documento é editado e onde é lido, pronto para impressão. */
export const enderecosDoTexto = (tipo: TipoDeTexto) => ({ editar: `/documentos/${tipo}`, ler: `/documentos/${tipo}/relatorio` })
