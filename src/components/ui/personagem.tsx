import Image from "next/image"
import type { CSSProperties, ReactNode } from "react"
import { caminhoPublico } from "@/lib/caminho-publico"
import { cn } from "@/lib/utils"

// shortcut: as imagens do Ivo não podem entrar no repositório público; com o uso confirmado, adicionar public/personagem/ e trocar para true.
const IMAGENS_DO_IVO: boolean = false

/** Medidas das prévias: x é o centro da figura, em % da largura da imagem. */
const POSES = {
  acenando: { x: 54, largura: 227, altura: 496 },
  frente: { x: 50, largura: 184, altura: 496 },
  apontando: { x: 36, largura: 248, altura: 499 },
  pensando: { x: 45, largura: 155, altura: 495 },
  aprovando: { x: 50, largura: 230, altura: 500 },
}

const HEXAGONO = "[clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]"

const TAMANHOS = {
  inteiro: {
    caixa: "w-24 aspect-[1/1.155] sm:w-[220px] sm:aspect-auto sm:h-[470px]",
    fundo: "inset-0 sm:top-9 sm:bottom-auto sm:h-[254px]",
    recorte: "",
    imagem: "top-0 h-[173px] sm:h-[460px]",
  },
  padrao: {
    caixa: "w-24 aspect-[1/1.155] sm:w-[150px]",
    fundo: "inset-0",
    recorte: "[clip-path:polygon(-40%_-40%,140%_-40%,140%_75%,100%_75%,50%_100%,0_75%,-40%_75%)]",
    imagem: "top-0 h-[173px] sm:h-[270px]",
  },
  mini: { caixa: "w-16 aspect-[1/1.155]", fundo: "inset-0", recorte: HEXAGONO, imagem: "top-1.5 h-[186px]" },
}

type Props = {
  pose: keyof typeof POSES
  tamanho?: keyof typeof TAMANHOS
  coluna?: boolean
  children: ReactNode
}

export function Personagem({ pose, tamanho = "padrao", coluna = false, children }: Props) {
  const { caixa, fundo, recorte, imagem } = TAMANHOS[tamanho]
  const { x, largura, altura } = POSES[pose]
  // A figura do mini tem outro enquadramento na prévia.
  const centro = tamanho === "mini" && pose === "pensando" ? 39 : x

  return (
    <div className={cn("flex items-center gap-4 sm:gap-7", coluna && "sm:flex-col sm:gap-6")}>
      <div className={cn("relative shrink-0", caixa)}>
        <span aria-hidden className={cn("absolute bg-azul-logo", fundo, HEXAGONO)} />
        {IMAGENS_DO_IVO && (
          <span className={cn("absolute inset-0", recorte)}>
            <Image
              src={caminhoPublico(`/personagem/ivo-${pose}.webp`)}
              alt=""
              width={largura}
              height={altura}
              className={cn("absolute left-1/2 w-auto max-w-none -translate-x-(--centro)", imagem)}
              style={{ "--centro": `${centro}%` } as CSSProperties}
            />
          </span>
        )}
      </div>
      <div className={cn("min-w-0 max-w-[420px] rounded-card border border-borda bg-superficie-elevada p-4 text-texto", coluna && "sm:order-first sm:w-full")}>
        <strong className="mb-1 block text-sm">Ivo Criativo</strong>
        <p aria-live="polite" aria-atomic="true">
          {children}
        </p>
      </div>
    </div>
  )
}
