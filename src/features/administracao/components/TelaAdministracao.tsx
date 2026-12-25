"use client"

import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import type { AcoesAdministracao, DadosAdministracao } from "@/features/administracao/tipos"
import { FormularioConvite, ListaConvites, useConcluidas } from "@/features/convite/components/ConvitesEnviados"

type Props = { dados: DadosAdministracao; acoes: AcoesAdministracao }

export function TelaAdministracao({ dados: { convites, emailConfigurado }, acoes }: Props) {
  const comuns = { emailConfigurado, ...useConcluidas() }

  return (
    <>
      <BarraJornada variante="criarce" atual="administracao" />
      <main className={CORPO_TELA}>
        <div className="flex flex-col gap-2">
          <TituloTela>Administração</TituloTela>
          <p className="text-sm text-texto-suave">Convide mentores e defina quem acompanha cada startup.</p>
        </div>
        <section className="grid gap-4 rounded-card border border-borda bg-superficie p-5">
          <h2 className="text-lg font-semibold">Mentores</h2>
          <FormularioConvite id="mentor" rotulo="E-mail do mentor" botao="Convidar mentor" convidar={acoes.convidar} {...comuns} />
          {convites.length > 0 && (
            <>
              <h3 className="font-semibold">Convites</h3>
              <ListaConvites convites={convites} acoes={acoes} {...comuns} />
            </>
          )}
        </section>
      </main>
    </>
  )
}
