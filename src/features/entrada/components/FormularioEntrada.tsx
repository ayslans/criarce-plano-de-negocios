"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { SignIn } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type Erros = { email?: string; senha?: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validarEntrada(email: string, senha: string): Erros {
  const erros: Erros = {}
  if (!EMAIL.test(email.trim())) erros.email = "Informe um e-mail válido."
  if (senha.length === 0) erros.senha = "Informe a senha."
  return erros
}

// A entrada é sempre preta (estilo do portfólio). TelaEntrada força os tokens do tema escuro com a classe "dark".
const estiloCampo = cn(
  "min-h-11 w-full rounded-xl border border-white/20 bg-black px-4 py-2.5 text-base text-white",
  "transition-colors duration-150 ease-padrao hover:border-white/40",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque",
  "aria-invalid:border-negativo",
)
const estiloRotulo = "text-sm font-semibold text-white"
const estiloErro = "text-sm text-negativo"

/** Tela de demonstração: valida o formato e segue para os planos, sem contas reais. */
export function FormularioEntrada() {
  const router = useRouter()
  const [erros, setErros] = useState<Erros>({})

  function entrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const dados = new FormData(evento.currentTarget)
    const encontrados = validarEntrada(String(dados.get("email") ?? ""), String(dados.get("senha") ?? ""))
    setErros(encontrados)
    if (Object.keys(encontrados).length > 0) return
    router.push("/planos")
  }

  return (
    <form onSubmit={entrar} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className={estiloRotulo}>
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          className={estiloCampo}
          aria-invalid={Boolean(erros.email)}
          aria-describedby={erros.email ? "email-erro" : undefined}
        />
        {erros.email && (
          <p id="email-erro" role="alert" className={estiloErro}>
            {erros.email}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="senha" className={estiloRotulo}>
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          className={estiloCampo}
          aria-invalid={Boolean(erros.senha)}
          aria-describedby={erros.senha ? "senha-erro" : undefined}
        />
        {erros.senha && (
          <p id="senha-erro" role="alert" className={estiloErro}>
            {erros.senha}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" variant="outline" className="mt-2 min-h-12 w-full border-white/70 text-white hover:border-acao-hover hover:bg-acao-hover hover:text-black">
        <SignIn weight="bold" aria-hidden="true" />
        Entrar
      </Button>
      <p className="text-xs leading-relaxed text-white/60">
        Versão de demonstração. O acesso individual de startups e consultores chega em uma próxima etapa.
      </p>
    </form>
  )
}
