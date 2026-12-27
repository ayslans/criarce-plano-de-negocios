Uma seção de documento com a dica do Ivo. Proposta de evolução das telas atuais do plano, com perguntas de exemplo.

- O Ivo aparece no tamanho mini, dentro da seção, e a dica vem da orientação "(i)" que o app já tem.
- Ele indica o botão "Sugerir com IA". A sugestão continua identificada como da IA e só entra no texto depois da revisão.
- Uma dica por tela, na seção em que a pessoa está.
- No Plano de Negócios, a dica chega na entrega 4, e as telas passam para este desenho na entrega 6. As telas só de leitura, como DRE e relatório, não têm dica.
- Na entrega 3, as telas do plano ganham uma faixa com a situação. Em avaliação: "Este documento está em avaliação. A edição volta quando o parecer chegar." Aceito: "Este documento foi aceito e fica só para leitura." Em ajustes: o prazo e o link "Ver parecer".
- Durante a pausa, os campos ficam só para leitura, com o texto ainda selecionável, e "Sugerir com IA" não aparece.
- Se um colega enviou o documento enquanto a pessoa escrevia, o trecho fica à vista em "O que você escreveu e não entrou no envio", com a ação "Copiar texto". Ele nunca é gravado sozinho depois. Os campos passam a mostrar o texto enviado, e o aviso traz o trecho por seção. Fechar a aba com o aviso à vista pede confirmação.
- A faixa da prévia separa as situações e não faz parte da tela.
- No protótipo, a dica fica no fim da primeira seção sem resposta, para o campo não se mover durante a digitação.
- Na entrega 4, a mesma regra vale no app com servidor e nas 13 telas de preenchimento do plano. A dica muda de seção só quando a pessoa sai do campo.
- O texto da dica é a finalidade da orientação "(i)" da seção, seguida de "Se preferir, peça uma sugestão da IA e revise antes de aplicar." Sem a IA na seção, o final é "O ícone (i) traz um exemplo."
- Com tudo respondido, durante a pausa e na impressão, não há dica.
- No Documento de Requisitos e no Levantamento Técnico, a tela traz as seis seções, cada uma com um texto de até 10.000 caracteres, "(i)" e "Sugerir com IA". As ações finais são "Gerar PDF" e "Enviar ao mentor".
- Antes da primeira sugestão, a pessoa lê e decide: "Para sugerir textos, o CriarCE envia à OpenAI, empresa que processa dados fora do Brasil, o resumo do negócio, o setor e o que você já escreveu na seção em que pedir a sugestão, no Plano de Negócios, no Documento de Requisitos ou no Levantamento Técnico. Dados dos empreendedores, valores financeiros e as demais seções não são enviados. E-mails, telefones, documentos e valores em reais são ocultados antes do envio. Evite escrever nomes de pessoas nesses campos. Você pode retirar o consentimento quando quiser." Quem aceitou o texto anterior, que tratava só do plano, decide de novo.
- Em "Tarefas" e "Aprovação", o diálogo da sugestão acrescenta: "Prefira funções a nomes de pessoas."
- "Gerar PDF" aparece a partir do primeiro texto salvo do Documento de Requisitos ou do Levantamento Técnico.

## Telas de prova do Plano de Negócios

Na entrega 6, duas telas completas validam o conjunto: TelaMarketing e TelaCustos. Elas usam só componentes do design system: esta tela, PainelOrientacao, Personagem, Campo, Botao e Tabela. Abas, Grafico e CartaoIndicador ficam fora delas, porque o app não os usa nessas telas. As demais telas do plano seguem o mesmo molde.

## Navegação entre etapas do Plano de Negócios

Desenho da entrega 6. Evolui `src/components/layout/Sidebar.tsx`, `MenuMovel.tsx`, `WizardNavigation.tsx` e `src/components/shared/SaveStatus.tsx`, montados em `AppShell.tsx`. O inventário completo do que as telas do plano usam hoje está no README de Abas. A orientação "(i)" de cada seção está no componente PainelOrientacao.

**Menu de etapas**
- A partir de 1024 px, o menu fica à esquerda, com 256 px, fundo `superficie` e contorno `borda` à direita. Abaixo disso, ele sai, e o botão "Abrir menu" aparece no início da barra superior.
- As seis etapas aparecem numeradas: "1. Identificação" a "6. Relatório". Cada uma é um link para a primeira tela da etapa, com pelo menos `alvo-toque` de altura.
- Etapa atual: fundo `superficie-elevada`, peso 600 e fio de 4 px em `vermelho-logo` à esquerda, com `aria-current="step"`. O fio e o peso marcam a etapa, além da cor.
- Progresso: barra com contorno `borda` e preenchimento `acao`, seguida do percentual em texto, como "50%". A barra tem `role="progressbar"` e o nome "Progresso da etapa Marketing". O percentual visível fica oculto do leitor de tela, que já ouve o valor da barra.
- O Relatório não tem barra, porque não tem campos.
- O controle de tema fica no fim do menu, como na barra superior das telas do plano.
- Com movimento reduzido, as barras aparecem já preenchidas.

**Menu do celular**
- O botão "Abrir menu" mede `alvo-toque` e abre uma gaveta à esquerda, com até 320 px e 85% da largura, sobre o fundo da página escurecido com `grafite` a 60%.
- A gaveta traz o título "Etapas do plano", o botão "Fechar menu", a mesma lista e o controle de tema.
- É um diálogo modal: o foco vai para dentro, Tab circula só nela, e Esc, "Fechar menu", um toque no fundo ou a escolha de uma etapa fecham. Ao fechar sem navegar, o foco volta para "Abrir menu".
- Na prévia, a gaveta ocupa a moldura. No app, ela se prende à tela e respeita a área segura do aparelho.

**"Voltar" e "Salvar e continuar"**
- A partir de 1024 px, "Voltar" fica à esquerda, em contorno, e a ação principal à direita. No app atual, as duas ficam à direita; o desenho novo segue o restante da Jornada Hard.
- Abaixo de 1024 px, as duas ficam fixas no rodapé, sobre `fundo`, com contorno `borda` acima. "Voltar" ocupa um terço, e a ação principal, dois terços. Se o rótulo não couber, ele quebra em duas linhas dentro do botão, sem cortar texto.
- "Voltar" é um link para a tela anterior e não salva. Na primeira tela, Capa, ele não aparece.
- A ação principal salva e segue: "Salvar e continuar". Na última tela, é "Salvar".
- Com o documento em avaliação ou aceito, nada é salvo: "Continuar" e, na última tela, "Concluir leitura".
- Se a tela tem erro, a ação principal não avança, e a mensagem fica junto do campo, como no componente Campo.

**Aviso de salvamento**
- Fica no alto, à direita, entre a barra superior e o título, em todas as telas do plano.
- Cinco situações, cada uma com ícone e texto próprios:

| Situação | Texto | Cor |
|---|---|---|
| Salvo | "Salvo há 2 min" | `positivo` |
| Salvando | "Salvando" | `texto-suave` |
| Pendente | "Alterações pendentes" | `texto-suave` |
| Erro | "Não salvo" | `negativo`, peso 600 |
| Conflito | "Não salvo, escolha o texto" | `negativo`, peso 600 |

- O texto diz a situação, e a cor só reforça. Erro e conflito usam o ícone de alerta, e as demais, a nuvem.
- A tela tem uma só região `role="status"`, cujo texto muda com a situação. A prévia repete o papel em cada exemplo só para mostrar as cinco situações lado a lado.
- Só a situação fica na região. O tempo decorrido fica fora dela e muda a cada minuto: "há menos de 1 min" no primeiro minuto, depois "há 2 min", "há 1 h". Hoje o app mostra segundos e atualiza o texto a cada segundo dentro da região, e o leitor de tela pode repetir o aviso.
- A aprovar: o texto "há menos de 1 min", que substitui os segundos do app, como "Salvo há 45s", em `src/components/shared/SaveStatus.tsx`.
- A aprovar: o fim da contagem de segundos. O tempo passa a mudar a cada minuto, e não a cada segundo.
- "Salvo", "Salvando", "Alterações pendentes", "Não salvo", "Não salvo, escolha o texto", "há 2 min" e "há 1 h" são os textos atuais do app.
- A aprovar: anunciar Erro e Conflito de forma assertiva, com `aria-live="assertive"` na mesma região enquanto durar a falha, porque a pessoa precisa saber logo que o texto não foi salvo.
- Uma falha ao salvar nunca apaga o que a pessoa digitou.

**Prévia**
- As molduras de 360 px usam container query: o `.jh-plano` muda de layout pela própria largura, e não pela da tela. Assim, a moldura mostra o celular dentro de uma prévia larga. No app, valem os pontos de quebra `lg` do Tailwind, equivalentes a 1024 px de tela.
