import { caminhoPublico } from "@/lib/caminho-publico"

/** Startups do portfólio CriarCE (criarce.info). Fotos em public/portfolio, usadas com autorização do usuário. */
export type StartupPortfolio = { nome: string; segmento: string; descricao: string; foto: string }

const foto = (arquivo: string) => caminhoPublico(`/portfolio/${arquivo}.webp`)

export const STARTUPS_PORTFOLIO: readonly StartupPortfolio[] = [
  { nome: "Vale Tech", segmento: "EDTECH", descricao: "Soluções tecnológicas para educação, com robótica, impressão 3D e laboratórios maker.", foto: foto("vale-tech") },
  { nome: "AuriCheeks", segmento: "ASSISTIVE TECH", descricao: "Dispositivo vestível que controla o computador com movimentos da cabeça.", foto: foto("auricheeks") },
  { nome: "InsuTemp", segmento: "HEALTHTECH", descricao: "Conservação segura da insulina no armazenamento e no transporte.", foto: foto("insutemp") },
  { nome: "Safenest", segmento: "HEALTHTECH", descricao: "Mais segurança no transporte de recém-nascidos prematuros.", foto: foto("safenest") },
  { nome: "GlaucoMask", segmento: "HEALTHTECH", descricao: "Máscara ocular termorreguladora para o controle do glaucoma.", foto: foto("glaucomask") },
  { nome: "Mobilis Fetal", segmento: "HEALTHTECH", descricao: "Cinto vestível que monitora a vitalidade fetal.", foto: foto("mobilis-fetal") },
  { nome: "Prognos", segmento: "HEALTHTECH", descricao: "Teleassistência médica com robótica e inteligência clínica.", foto: foto("prognos") },
  { nome: "Sincro", segmento: "AGTECH E IOT", descricao: "Agricultura de precisão com IoT e inteligência artificial.", foto: foto("sincro") },
  { nome: "Codasense", segmento: "ASSISTIVE TECH", descricao: "Sensores que avisam pais e mães surdos quando o bebê chora.", foto: foto("codasense") },
  { nome: "AlertAlergo", segmento: "HEALTHTECH", descricao: "Mais segurança para pacientes alérgicos em ambientes de saúde.", foto: foto("alertalergo") },
  { nome: "BSID", segmento: "TI E MARKETING", descricao: "Identificação por áudio inaudível que conecta o físico ao digital.", foto: foto("bsid") },
  { nome: "Clube do Hardware", segmento: "ENERGIAS RENOVÁVEIS E ROBÓTICA", descricao: "Coleta autônoma de dados ambientais em ambientes aquáticos.", foto: foto("clube-do-hardware") },
  { nome: "Sintesy", segmento: "COMUNICAÇÃO B2B", descricao: "Áudios e vídeos transformados em inteligência de dados.", foto: foto("sintesy") },
  { nome: "EPPO", segmento: "HEALTHTECH", descricao: "Preservação e recuperação de fígados para transplante.", foto: foto("eppo") },
  { nome: "EdukaBraille", segmento: "ASSISTIVE TECH", descricao: "Dispositivo eletromecânico para alfabetização em Braille.", foto: foto("edukabraille") },
  { nome: "NBEX", segmento: "HEALTHTECH", descricao: "Diagnóstico mais preciso da leishmaniose.", foto: foto("nbex") },
  { nome: "S-MAP", segmento: "TELEMETRIA E IOT", descricao: "Monitoramento inteligente de sistemas de abastecimento de água.", foto: foto("s-map") },
  { nome: "Conexão", segmento: "SEGURANÇA DO TRABALHO", descricao: "Comunicação por voz para quem trabalha em ambientes confinados.", foto: foto("conexao") },
  { nome: "Orango Inovação", segmento: "ASSISTIVE TECH", descricao: "Segurança de crianças neurodivergentes em deslocamentos.", foto: foto("orango") },
]
