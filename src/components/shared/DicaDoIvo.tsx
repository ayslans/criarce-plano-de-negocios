import { Personagem } from "@/components/ui/personagem"

/** No fim da primeira seção sem resposta, uma por tela. A finalidade é a da orientação "(i)" da seção. */
export const DicaDoIvo = ({ finalidade, comIa }: { finalidade: string; comIa: boolean }) => (
  <div className="print:hidden">
    <Personagem pose="pensando" tamanho="mini">
      {finalidade} {comIa ? "Se preferir, peça uma sugestão da IA e revise antes de aplicar." : "O ícone (i) traz um exemplo."}
    </Personagem>
  </div>
)
