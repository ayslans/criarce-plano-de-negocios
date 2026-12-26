import type { Situacao } from "@/features/documentos/tipos"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"

export type Avaliacao = StartupDoMentor["documentos"][number] & { startup: string; nome: string }

export const antesDoEnvio = (situacao: Situacao) => situacao === "nao-iniciado" || situacao === "em-preenchimento"

const FAIXAS: readonly Situacao[] = ["em-avaliacao", "ajustes", "aceito"]
const data = ({ situacao, enviadoEm, prazo }: Avaliacao) => (situacao === "ajustes" ? prazo : enviadoEm) ?? ""

/** Só o que já foi enviado: o que aguarda parecer, do envio mais antigo ao mais novo; os ajustes, pelo prazo; e os aceitos. */
export const ordenarAvaliacoes = (startups: Omit<StartupDoMentor, "listaEnviadaEm">[]): Avaliacao[] =>
  startups
    .flatMap(({ id, nome, documentos }) => documentos.map((documento) => ({ ...documento, startup: id, nome })))
    .filter(({ situacao }) => !antesDoEnvio(situacao))
    .sort((a, b) => FAIXAS.indexOf(a.situacao) - FAIXAS.indexOf(b.situacao) || data(a).localeCompare(data(b)))
