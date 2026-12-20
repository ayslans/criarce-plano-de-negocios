"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { ListaDinamica } from "@/components/shared/ListaDinamica"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"
import { CAMPOS_CONCORRENTE } from "@/features/mercado/campos-mercado"

export function SecaoConcorrentes() {
  return (
    <CartaoSecao titulo="Concorrentes" orientacao={ORIENTACOES_MERCADO.concorrentes} descricao="Conheça quem disputa os mesmos clientes. Até 10 concorrentes.">
      <ListaDinamica
        nome="concorrentes"
        max={10}
        novoItem={() => ({ nome: "", tipo: "DIRETO", produtosServicos: "", pontosFortes: "", pontosFracos: "" })}
        rotuloAdicionar="Adicionar concorrente"
        rotuloRemover={(i) => `Remover concorrente ${i + 1}`}
        textoVazio="Nenhum concorrente adicionado."
        renderItem={(i) => (
          <div className="flex flex-col gap-3 rounded-xl border border-borda p-4">
            <CampoFormulario nome={`concorrentes.${i}.nome`} rotulo={`Nome do concorrente ${i + 1}`} />
            <GrupoCampos campos={CAMPOS_CONCORRENTE} prefixo={`concorrentes.${i}`} />
          </div>
        )}
      />
    </CartaoSecao>
  )
}
