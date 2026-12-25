import { EntrarComEmail } from "@/features/entrada/components/EntrarComEmail"
import { EntrarComGoogle, type Destino } from "@/features/entrada/components/EntrarComGoogle"

export function OpcoesEntrada({ erro, comEmail, destino }: { erro?: string; comEmail?: boolean; destino?: Destino }) {
  return (
    <div>
      <EntrarComGoogle erro={erro} destino={destino} />
      {comEmail && (
        <>
          <p className="my-4 text-center text-sm text-white/60">ou</p>
          <EntrarComEmail destino={destino} />
        </>
      )}
    </div>
  )
}
