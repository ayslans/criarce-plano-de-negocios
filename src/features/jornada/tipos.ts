export type Trilha = "ideacao" | "tracao"
export type Perfil = { nome: string; startup: string; papel: string; cidade: string; telefone: string; maiorDeIdade: boolean }
export type Jornada = { perfil: Perfil; trilha: Trilha | null }
/** O perfil inteiro só vale quando ainda não há um gravado. Havendo, entram por cima dele só os `alterados`. */
export type MudancaJornada = { trilha: Trilha } | { perfil: Perfil; alterados: Partial<Perfil> }
/** O que é da equipe, e não de cada pessoa. */
export type DadosDaEquipe = { startup: string; cidade: string; trilha: Trilha | null }
export type LeituraJornada = { jornada: Jornada | null; nomeSugerido: string | null; equipe: DadosDaEquipe | null }

/** O Ivo chama a pessoa pelo primeiro nome. */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0]

/** "Marina, o seu plano" ou, sem o nome, "O seu plano". */
export const chamar = (nome: string | null, frase: string) => (nome ? `${primeiroNome(nome)}, ${frase}` : frase.charAt(0).toUpperCase() + frase.slice(1))
