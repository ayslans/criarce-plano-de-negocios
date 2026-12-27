"use client"

import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { LinhaMentor } from "@/features/administracao/components/LinhaMentor"
import { LinhaStartup } from "@/features/administracao/components/LinhaStartup"
import type { AcoesAdministracao, DadosAdministracao } from "@/features/administracao/tipos"
import { FormularioConvite, ListaConvites, useConcluidas } from "@/features/convite/components/ConvitesEnviados"

type Props = { dados: DadosAdministracao; acoes: AcoesAdministracao }

const PAINEL = "grid gap-4 rounded-card border border-borda bg-superficie p-5"

export function TelaAdministracao({ dados: { convites, emailConfigurado, mentores, startups }, acoes }: Props) {
  const comuns = { emailConfigurado, ...useConcluidas() }
  const comAcesso = mentores.filter(({ ativo }) => ativo)

  return (
    <>
      <BarraJornada variante="criarce" atual="administracao" />
      <main className={CORPO_TELA}>
        <div className="flex flex-col gap-2">
          <TituloTela>Administração</TituloTela>
          <p className="text-sm text-texto-suave">Convide mentores e defina quem acompanha cada startup.</p>
        </div>
        <section className={PAINEL}>
          <h2 className="text-lg font-semibold">Mentores</h2>
          <FormularioConvite id="mentor" rotulo="E-mail do mentor" botao="Convidar mentor" convidar={acoes.convidar} {...comuns} />
          {mentores.length > 0 && (
            <>
              <h3 className="font-semibold">Contas de mentor</h3>
              <ul>
                {mentores.map((mentor) => (
                  <LinhaMentor key={mentor.id} mentor={mentor} encerrarAcesso={acoes.encerrarAcesso} aoConcluir={comuns.aoConcluir} />
                ))}
              </ul>
            </>
          )}
          {convites.length > 0 && (
            <>
              <h3 className="font-semibold">Convites</h3>
              <ListaConvites convites={convites} acoes={acoes} {...comuns} />
            </>
          )}
        </section>
        <section className={PAINEL}>
          <h2 className="text-lg font-semibold">Startups</h2>
          <p className="text-sm text-texto-suave">Uma startup aparece aqui depois de criar a equipe.</p>
          {startups.length > 0 && (
            <ul>
              {startups.map((startup) => (
                <LinhaStartup key={startup.id} startup={startup} mentores={comAcesso} acoes={acoes} />
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  )
}
