import { useLeitura } from "@/features/conta/leitura"
import { lerJornada } from "@/features/jornada/cliente-jornada"

/** Só para o Ivo chamar a pessoa: se a leitura falhar, a tela segue sem o nome. */
export function useNome() {
  const { data, isPending } = useLeitura(["jornada"], lerJornada)
  return { nome: data?.jornada?.perfil?.nome ?? data?.nomeSugerido ?? null, lendo: isPending }
}
