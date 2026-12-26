import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { buttonVariants } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { nomesDocumento } from "@/features/documentos/tipos"
import { antesDoEnvio } from "@/features/mentor/avaliacoes"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { AcaoAvaliacao } from "@/features/mentor/components/AcaoAvaliacao"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { formatarDataExtenso } from "@/lib/formatters"

/** Não depende da situação dos documentos. */
function ListaDeCompras({ id, nome, enviadaEm }: { id: string; nome: string; enviadaEm: string | null }) {
  const acao = enviadaEm ? "Atualizar lista" : "Montar lista"
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span>Lista de Compras</span>
        <Etiqueta>{enviadaEm ? `Enviada em ${formatarDataExtenso(enviadaEm)}` : "Não enviada"}</Etiqueta>
      </div>
      <Link href={`/mentor/${id}/lista`} aria-label={`${acao}: Lista de Compras, ${nome}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
        {acao}
        <ArrowRight size={16} aria-hidden />
      </Link>
    </div>
  )
}

export function TelaStartupsMentor({ startups }: { startups: StartupDoMentor[] }) {
  return (
    <>
      <BarraJornada variante="mentor" atual="startups" />
      <main className={CORPO_TELA}>
        <div className="flex flex-col gap-2">
          <TituloTela>Startups</TituloTela>
          <p className="text-sm text-texto-suave">As startups que você acompanha e a situação de cada documento.</p>
        </div>
        {startups.length === 0 ? (
          <p>Os vínculos são criados pela equipe do CriarCE.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-4">
            {startups.map(({ id, nome, documentos, listaEnviadaEm }) => (
              <li key={id} className="flex min-w-0 flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5">
                <h2 className="max-w-full text-lg font-semibold wrap-anywhere">{nome}</h2>
                {documentos.map((documento) => (
                  <div key={documento.tipo} className="flex w-full flex-col items-start gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{nomesDocumento[documento.tipo]}</span>
                      <EtiquetaSituacao situacao={documento.situacao} />
                    </div>
                    {!antesDoEnvio(documento.situacao) && <AcaoAvaliacao avaliacao={{ ...documento, startup: id, nome }} />}
                  </div>
                ))}
                {documentos.some(({ situacao }) => antesDoEnvio(situacao)) && (
                  <p className="text-sm text-texto-suave">O conteúdo aparece aqui quando a startup enviar cada documento.</p>
                )}
                <ListaDeCompras id={id} nome={nome} enviadaEm={listaEnviadaEm} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
