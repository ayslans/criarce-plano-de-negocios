export type Trilha = "ideacao" | "tracao"
export type Perfil = { nome: string; startup: string; papel: string; cidade: string; telefone: string; maiorDeIdade: boolean }

/** O Ivo chama a pessoa pelo primeiro nome. */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0]
