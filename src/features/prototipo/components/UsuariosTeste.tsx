"use client"

import { ArrowRight } from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { DESTINOS } from "@/features/conta/cliente-conta"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { entrarComo } from "@/features/prototipo/store"
import type { Usuario } from "@/features/prototipo/tipos"

export function UsuariosTeste() {
  const router = useRouter()
  const queryClient = useQueryClient()

  function entrar({ id, papel }: Usuario) {
    // Planos em cache são de quem entrou antes.
    queryClient.clear()
    entrarComo(id)
    router.push(DESTINOS[papel])
  }

  return (
    <section aria-labelledby="usuarios-teste" className="flex flex-col gap-4">
      <div>
        <h2 id="usuarios-teste" className="text-2xl leading-tight font-bold">
          Escolha um usuário de teste
        </h2>
        <p className="text-texto-suave">Pessoas e startups fictícias. O que você preencher fica só neste navegador. Use apenas dados fictícios.</p>
      </div>
      <ul className="grid gap-4">
        {USUARIOS.map((usuario) => (
          <li key={usuario.id} className="flex flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5 text-texto">
            <div>
              <h3 className="text-lg font-semibold">{usuario.nome}</h3>
              <p className="text-texto-suave">{usuario.descricaoPapel}</p>
            </div>
            <Etiqueta>{usuario.etiqueta}</Etiqueta>
            <p>{usuario.texto}</p>
            <Button variant="outline" className="min-h-11" aria-label={`Entrar como ${usuario.nome}`} onClick={() => entrar(usuario)}>
              Entrar
              <ArrowRight size={16} aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
