import { cn } from "@/lib/utils"

/** O texto é a informação; as barras são apoio visual. De 2 a 5 passos. */
export function Passos({ atual, total }: { atual: number; total: number }) {
  return (
    <div className="flex w-28 flex-col gap-1.5">
      <p className="text-sm font-semibold">{`Passo ${atual} de ${total}`}</p>
      <ol aria-hidden className="flex gap-2">
        {Array.from({ length: total }, (_, i) => i + 1).map((passo) => (
          <li
            key={passo}
            className={cn("h-1.5 flex-1 rounded-full border border-borda", passo < atual && "border-acao bg-acao", passo === atual && "border-vermelho-logo bg-vermelho-logo")}
          />
        ))}
      </ol>
    </div>
  )
}
