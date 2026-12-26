import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { nomesDocumento } from "@/features/documentos/tipos"
import { antesDoEnvio } from "@/features/mentor/avaliacoes"
import type { StartupDoMentor } from "@/features/mentor/cliente-mentor"
import { AcaoAvaliacao } from "@/features/mentor/components/AcaoAvaliacao"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"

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
            {startups.map(({ id, nome, documentos }) => (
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
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
