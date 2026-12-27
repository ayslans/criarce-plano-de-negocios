Recebe um dado, com rótulo sempre visível. Representação estática de `src/components/shared/CampoFormulario.tsx`; telefone e confirmação são tipos novos.

- O rótulo fica acima do campo. O texto de exemplo nunca substitui o rótulo.
- A ajuda fica entre o rótulo e o campo, e o erro logo abaixo, dizendo como resolver.
- O campo só para leitura perde o fundo e ganha contorno tracejado. O texto continua na cor plena, para ser lido e copiado. Caixas e opções marcadas mostram "✓" no mesmo contorno.
- Uma falha ao salvar nunca apaga o que a pessoa digitou.
- Valores em reais e percentuais, com `inputmode="decimal"`, ficam alinhados à direita e com `tabular-nums`, como em `src/components/shared/CampoNumerico.tsx`. A prévia de TelaCustos mostra o caso.
