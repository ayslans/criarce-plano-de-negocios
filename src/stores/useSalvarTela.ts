import { create } from "zustand"
import type { SecaoPlano } from "@/lib/etapas"

/** Retorna `false` quando a tela tem erros de validação e a navegação deve parar. */
export type AoSalvarTela = () => Promise<boolean> | boolean

/** O formulário aberto: a seção e uma cópia do que está nele, válido ou não. */
type FormularioAberto = { secao: SecaoPlano; lerValores: () => unknown }

type SalvarTelaState = {
  aoSalvar: AoSalvarTela | null
  formulario: FormularioAberto | null
  registrar: (aoSalvar: AoSalvarTela | null, formulario?: FormularioAberto) => void
}

/** Ponte entre o formulário da tela, o "Salvar e continuar" do shell e o aviso de conflito. */
export const useSalvarTela = create<SalvarTelaState>()((set) => ({
  aoSalvar: null,
  formulario: null,
  registrar: (aoSalvar, formulario) => set({ aoSalvar, formulario: formulario ?? null }),
}))
