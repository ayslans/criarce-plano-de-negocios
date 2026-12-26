import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Selo } from "@/components/ui/selo"
import { CartaoParecer, Historico } from "@/features/documentos/components/CartaoParecer"
import { editavel, nomesDocumento, type Parecer, type Situacao, type TipoDocumento } from "@/features/documentos/tipos"
import type { FaseDoMapa } from "@/features/jornada/avanco"
import { chamar, primeiroNome } from "@/features/jornada/tipos"
import { TelaGuiada } from "@/features/prototipo/components/TelaGuiada"

type Props = {
  tipo: TipoDocumento
  nome: string | null
  situacao: Situacao
  /** Do mais novo ao mais antigo. */
  pareceres: Parecer[]
  /** Endereços do documento, para ajustar e só para leitura. */
  editar: string
  ler: string
  /** O da fase que o aceite conclui, quando há uma e o avanço pôde ser lido. */
  selo?: FaseDoMapa["selo"]
}

export function TelaParecer({ tipo, nome, situacao, pareceres, editar, ler, selo }: Props) {
  const [ultimo, ...anteriores] = pareceres
  const contorno = buttonVariants({ variant: "outline", className: "min-h-11" })

  if (!ultimo)
    return (
      <TelaGuiada tipo={tipo} titulo="Parecer da mentoria" pose="frente" fala="Ainda não há parecer para este documento.">
        <Link href="/planos" className={contorno}>
          Ver meus documentos
        </Link>
      </TelaGuiada>
    )

  const aceito = ultimo.resultado === "aceito"
  const ajustar = !aceito && editavel(situacao)

  // O Ivo acolhe e indica o próximo passo. O parecer é do mentor: a fala não o resume nem interpreta.
  function fala() {
    if (aceito) return `Parabéns${nome ? `, ${primeiroNome(nome)}` : ""}! Seu ${nomesDocumento[tipo]} foi aceito. É uma conquista de toda a equipe.`
    if (ajustar) return chamar(nome, "a mentoria deixou orientações para fortalecer o documento. Leia com calma e faça os ajustes até a data indicada.")
    return chamar(nome, "o documento voltou para a mentoria. Assim que houver um parecer novo, ele aparece aqui.")
  }

  return (
    <TelaGuiada tipo={tipo} titulo="Parecer da mentoria" pose={aceito ? "aprovando" : "pensando"} fala={fala()}>
      <CartaoParecer parecer={ultimo} vigente={ajustar} />
      {aceito && selo && <Selo {...selo} />}
      <div className="flex flex-wrap gap-3">
        {aceito && (
          <Link href="/jornada" className={buttonVariants({ className: "min-h-11" })}>
            Voltar à jornada
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
        {ajustar && (
          <Link href={editar} className={buttonVariants({ className: "min-h-11" })}>
            Fazer ajustes
            <ArrowRight size={16} aria-hidden />
          </Link>
        )}
        <Link href={ler} className={contorno}>
          {ajustar ? "Gerar PDF" : "Ver documento"}
        </Link>
      </div>
      {anteriores.length > 0 && <Historico titulo="Pareceres anteriores" pareceres={anteriores} />}
    </TelaGuiada>
  )
}
