import { caminhoPublico } from "@/lib/caminho-publico"

/** Startup do portfólio CriarCE (criarce.info) como guardada no banco: a foto fica em public/portfolio/<arquivo>. */
type LinhaPortfolio = { nome: string; segmento: string; descricao: string; arquivo: string }
export type StartupPortfolio = Omit<LinhaPortfolio, "arquivo"> & { foto: string }

export const paraStartup = ({ arquivo, ...resto }: LinhaPortfolio): StartupPortfolio => ({
  ...resto,
  foto: caminhoPublico(`/portfolio/${arquivo}`),
})

/** Lista padrão, igual à semente do banco em backend/src/criarce/portfolio.py: vale sem a API, como na demo do Pages. Fotos usadas com autorização do usuário. */
const PORTFOLIO_PADRAO: readonly LinhaPortfolio[] = [
  { nome: "Vale Tech", segmento: "EDTECH", descricao: "Soluções tecnológicas para educação, com robótica, impressão 3D e laboratórios maker.", arquivo: "vale-tech.webp" },
  { nome: "AuriCheeks", segmento: "ASSISTIVE TECH", descricao: "Dispositivo vestível que controla o computador com movimentos da cabeça.", arquivo: "auricheeks.webp" },
  { nome: "InsuTemp", segmento: "HEALTHTECH", descricao: "Conservação segura da insulina no armazenamento e no transporte.", arquivo: "insutemp.webp" },
  { nome: "Safenest", segmento: "HEALTHTECH", descricao: "Mais segurança no transporte de recém-nascidos prematuros.", arquivo: "safenest.webp" },
  { nome: "GlaucoMask", segmento: "HEALTHTECH", descricao: "Máscara ocular termorreguladora para o controle do glaucoma.", arquivo: "glaucomask.webp" },
  { nome: "Mobilis Fetal", segmento: "HEALTHTECH", descricao: "Cinto vestível que monitora a vitalidade fetal.", arquivo: "mobilis-fetal.webp" },
  { nome: "Prognos", segmento: "HEALTHTECH", descricao: "Teleassistência médica com robótica e inteligência clínica.", arquivo: "prognos.webp" },
  { nome: "Sincro", segmento: "AGTECH E IOT", descricao: "Agricultura de precisão com IoT e inteligência artificial.", arquivo: "sincro.webp" },
  { nome: "Codasense", segmento: "ASSISTIVE TECH", descricao: "Sensores que avisam pais e mães surdos quando o bebê chora.", arquivo: "codasense.webp" },
  { nome: "AlertAlergo", segmento: "HEALTHTECH", descricao: "Mais segurança para pacientes alérgicos em ambientes de saúde.", arquivo: "alertalergo.webp" },
  { nome: "BSID", segmento: "TI E MARKETING", descricao: "Identificação por áudio inaudível que conecta o físico ao digital.", arquivo: "bsid.webp" },
  { nome: "Clube do Hardware", segmento: "ENERGIAS RENOVÁVEIS E ROBÓTICA", descricao: "Coleta autônoma de dados ambientais em ambientes aquáticos.", arquivo: "clube-do-hardware.webp" },
  { nome: "Sintesy", segmento: "COMUNICAÇÃO B2B", descricao: "Áudios e vídeos transformados em inteligência de dados.", arquivo: "sintesy.webp" },
  { nome: "EPPO", segmento: "HEALTHTECH", descricao: "Preservação e recuperação de fígados para transplante.", arquivo: "eppo.webp" },
  { nome: "EdukaBraille", segmento: "ASSISTIVE TECH", descricao: "Dispositivo eletromecânico para alfabetização em Braille.", arquivo: "edukabraille.webp" },
  { nome: "NBEX", segmento: "HEALTHTECH", descricao: "Diagnóstico mais preciso da leishmaniose.", arquivo: "nbex.webp" },
  { nome: "S-MAP", segmento: "TELEMETRIA E IOT", descricao: "Monitoramento inteligente de sistemas de abastecimento de água.", arquivo: "s-map.webp" },
  { nome: "Conexão", segmento: "SEGURANÇA DO TRABALHO", descricao: "Comunicação por voz para quem trabalha em ambientes confinados.", arquivo: "conexao.webp" },
  { nome: "Orango Inovação", segmento: "ASSISTIVE TECH", descricao: "Segurança de crianças neurodivergentes em deslocamentos.", arquivo: "orango.webp" },
]

export const STARTUPS_PORTFOLIO: readonly StartupPortfolio[] = PORTFOLIO_PADRAO.map(paraStartup)
