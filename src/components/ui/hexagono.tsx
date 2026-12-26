import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

const TONS = { grafite: "bg-grafite text-white", azul: "bg-azul-logo text-grafite" }

/** Só visual: quem usa diz em texto o que ele representa. */
export function Hexagono({ tom = "grafite", children }: { tom?: keyof typeof TONS; children: ReactNode }) {
  return (
    <span aria-hidden className="shrink-0 [filter:drop-shadow(-2px_1px_0_var(--azul-logo))_drop-shadow(2px_-1px_0_var(--vermelho-logo))]">
      <span
        className={cn(
          "grid h-12 w-11 place-items-center font-extrabold tabular-nums [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]",
          TONS[tom],
        )}
      >
        {children}
      </span>
    </span>
  )
}
