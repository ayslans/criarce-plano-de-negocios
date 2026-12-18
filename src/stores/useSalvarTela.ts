import { create } from "zustand"

/** Retorna `false` quando a tela tem erros de validação e a navegação deve parar. */
export type AoSalvarTela = () => Promise<boolean> | boolean

type SalvarTelaState = {
  aoSalvar: AoSalvarTela | null
  registrar: (aoSalvar: AoSalvarTela | null) => void
}

/** Ponte entre o formulário da tela e o "Salvar e continuar" do shell. */
export const useSalvarTela = create<SalvarTelaState>()((set) => ({
  aoSalvar: null,
  registrar: (aoSalvar) => set({ aoSalvar }),
}))
