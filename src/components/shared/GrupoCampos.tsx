import { CampoFormulario, type CampoDef } from "@/components/shared/CampoFormulario"

type Props = { campos: readonly CampoDef[]; prefixo?: string }

/** Renderiza uma lista declarativa de campos; `prefixo` aponta para o objeto aninhado no formulário. */
export function GrupoCampos({ campos, prefixo }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {campos.map((campo) => (
        <CampoFormulario key={campo.nome} {...campo} nome={prefixo ? `${prefixo}.${campo.nome}` : campo.nome} />
      ))}
    </div>
  )
}
