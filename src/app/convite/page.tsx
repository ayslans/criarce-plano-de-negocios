import { TelaConvite } from "@/features/convite/components/TelaConvite"
import { estiloCartao, estiloTitulo } from "@/features/entrada/components/estilos"
import { MolduraEntrada } from "@/features/entrada/components/MolduraEntrada"
import { dadosDaEntrada } from "@/features/entrada/dados-entrada"
import { embaralharPortfolio } from "@/features/entrada/embaralhar"
import { modoDemo } from "@/features/plano/cliente-planos"

export const metadata = { title: "Convite · Jornada Hard" }

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  // Na demonstração a exportação é estática: ler searchParams quebraria o build.
  const erro = modoDemo ? undefined : (await searchParams).erro
  const { comEmail, startups } = await dadosDaEntrada()
  return (
    <MolduraEntrada startups={embaralharPortfolio(startups)}>
      {modoDemo ? (
        <div className={estiloCartao}>
          <h1 id="entrada-titulo" className={estiloTitulo}>
            Esta tela faz parte do app com servidor.
          </h1>
        </div>
      ) : (
        <TelaConvite erro={erro} comEmail={comEmail} />
      )}
    </MolduraEntrada>
  )
}
