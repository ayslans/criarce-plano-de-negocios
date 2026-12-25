"use client"

import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { CartaoParecer, Historico } from "@/features/documentos/components/CartaoParecer"
import { primeiroNome } from "@/features/jornada/tipos"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { TelaGuiada } from "@/features/prototipo/components/TelaGuiada"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { editavel, nomesDocumento, planoDaStartup, type TipoDocumento } from "@/features/prototipo/tipos"

export function TelaParecer({ tipo }: { tipo: TipoDocumento }) {
  const { id, jornada } = useStartupAtual()
  const { situacao, pareceres } = jornada.documentos[tipo]
  const ultimo = pareceres.at(-1)
  const nome = primeiroNome(jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome)
  const aceito = ultimo?.resultado === "aceito"
  const ajustar = !aceito && editavel(situacao)
  const planoBase = `/planos/${planoDaStartup[id]}`
  const documento = tipo === "plano" ? `${planoBase}/${editavel(situacao) ? "capa" : "relatorio"}` : `/documentos/${tipo}`
  const contorno = buttonVariants({ variant: "outline", className: "min-h-11" })

  if (!ultimo)
    return (
      <TelaGuiada tipo={tipo} titulo="Parecer da mentoria" pose="frente" fala="Ainda não há parecer para este documento.">
        <Link href="/planos" className={contorno}>
          Ver meus documentos
        </Link>
      </TelaGuiada>
    )

  function fala() {
    if (aceito) return `Parabéns, ${nome}! Seu ${nomesDocumento[tipo]} foi aceito. É uma conquista de toda a equipe.`
    if (ajustar) return `${nome}, a mentoria deixou orientações para fortalecer o documento. Leia com calma e faça os ajustes até a data indicada.`
    return `${nome}, o documento voltou para a mentoria. Assim que houver um parecer novo, ele aparece aqui.`
  }

  return (
    <TelaGuiada tipo={tipo} titulo="Parecer da mentoria" pose={aceito ? "aprovando" : "pensando"} fala={fala()}>
      <CartaoParecer parecer={ultimo} vigente={situacao === "ajustes"} />
      <div className="flex flex-wrap gap-3">
        {aceito && (
          <Link href="/jornada" className={buttonVariants({ className: "min-h-11" })}>
            Voltar à jornada
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
        {ajustar && (
          <Link href={documento} className={buttonVariants({ className: "min-h-11" })}>
            Fazer ajustes
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
        {!ajustar && (
          <Link href={documento} className={contorno}>
            Ver documento
          </Link>
        )}
      </div>
      {pareceres.length > 1 && <Historico titulo="Pareceres anteriores" pareceres={pareceres.slice(0, -1).toReversed()} />}
    </TelaGuiada>
  )
}
