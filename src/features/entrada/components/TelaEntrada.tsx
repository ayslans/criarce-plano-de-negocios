import Link from "next/link"
import { estiloCartao, estiloLink, estiloTitulo } from "@/features/entrada/components/estilos"
import { MolduraEntrada } from "@/features/entrada/components/MolduraEntrada"
import { OpcoesEntrada } from "@/features/entrada/components/OpcoesEntrada"
import type { StartupPortfolio } from "@/features/entrada/startups-portfolio"
import { modoDemo } from "@/features/plano/cliente-planos"
import { UsuariosTeste } from "@/features/prototipo/components/UsuariosTeste"

type Props = { startups?: readonly StartupPortfolio[]; erro?: string; comEmail?: boolean; perfil?: "startup" | "mentor" }

/** T0.01 e a entrada do mentor. O perfil muda só os textos: o tipo da conta vem do servidor. */
export function TelaEntrada({ startups, erro, comEmail, perfil = "startup" }: Props) {
  if (perfil === "mentor" && !modoDemo)
    return (
      <MolduraEntrada startups={startups}>
        <div className={`${estiloCartao} flex flex-col gap-4`}>
          <div>
            <h1 id="entrada-titulo" className={estiloTitulo}>
              Acesso do mentor
            </h1>
            <p className="text-sm text-white/75">Para mentores convidados pelo CriarCE.</p>
          </div>
          <OpcoesEntrada erro={erro} comEmail={comEmail} destino="mentor" />
          <Link href="/entrar" className={estiloLink}>
            Sou de uma startup
          </Link>
        </div>
      </MolduraEntrada>
    )

  return (
    <MolduraEntrada startups={startups}>
      <h1
        id="entrada-titulo"
        className="entrar-cascata text-4xl leading-[1.05] font-extrabold uppercase sm:text-5xl lg:text-[clamp(2.25rem,6.5dvh,3rem)]"
        style={{ animationDelay: "0ms" }}
      >
        Seu plano que impulsiona o <span className="text-verde-ceara">Ceará</span>
      </h1>
      {modoDemo ? (
        <div className="entrar-cascata" style={{ animationDelay: "80ms" }}>
          <UsuariosTeste />
        </div>
      ) : (
        <>
          <p className="entrar-cascata max-w-md text-base text-white/75" style={{ animationDelay: "80ms" }}>
            Acesse o plano de negócios da sua startup e acompanhe cada etapa com a equipe do CriarCE.
          </p>
          <div className={`${estiloCartao} flex flex-col gap-4`} style={{ animationDelay: "160ms" }}>
            <OpcoesEntrada erro={erro} comEmail={comEmail} />
            <Link href="/entrar/mentor" className={estiloLink}>
              Sou mentor
            </Link>
          </div>
        </>
      )}
    </MolduraEntrada>
  )
}
