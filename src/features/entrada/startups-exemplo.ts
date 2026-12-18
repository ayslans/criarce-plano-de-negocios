/** Startups fictícias para o carrossel da entrada. Nomes inventados, sem relação com empresas reais. */
export type StartupExemplo = { nome: string; segmento: string; cidade: string; descricao: string }

export const STARTUPS_EXEMPLO: readonly StartupExemplo[] = [
  { nome: "Sensora Agro", segmento: "AGTECH E IOT", cidade: "Juazeiro do Norte", descricao: "Sensores de solo para irrigação precisa no semiárido." },
  { nome: "Pulso Vivo", segmento: "HEALTHTECH", cidade: "Fortaleza", descricao: "Monitor cardíaco vestível para acompanhamento remoto." },
  { nome: "Trilha Lab", segmento: "EDTECH", cidade: "Sobral", descricao: "Kits de robótica para escolas públicas do interior." },
  { nome: "Mãos Livres", segmento: "ASSISTIVE TECH", cidade: "Fortaleza", descricao: "Controle por voz para cadeiras de rodas motorizadas." },
  { nome: "Vento Norte", segmento: "ENERGIAS RENOVÁVEIS E ROBÓTICA", cidade: "Camocim", descricao: "Robôs de inspeção para pás de aerogeradores." },
  { nome: "Rede Sertão", segmento: "COMUNICAÇÃO B2B", cidade: "Crateús", descricao: "Gateways de longo alcance para empresas rurais." },
  { nome: "Painel Certo", segmento: "TI E MARKETING", cidade: "Maracanaú", descricao: "Totens interativos para o varejo local." },
]
