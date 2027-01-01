# Jornada Hard

A Jornada Hard acompanha startups de hardware do CriarCE, da ideia ao DemoDay. Este design system dá prioridade às cores do logo do CriarCE, grafite, azul, vermelho e branco, e acrescenta os componentes das telas novas: boas-vindas, escolha da trilha e mapa das fases.

**Situação dos componentes**

| Componente | Situação |
|---|---|
| BarraSuperior, Botao, Campo | No app com servidor e no protótipo navegável, com a paleta da marca. A barra tem versões para a startup, o mentor e o CriarCE. |
| Etiqueta, Passos, Personagem, CartaoEscolha, CartaoFase | No protótipo navegável e no app com servidor, desde a primeira entrega. O CartaoFase ganhou situação na entrega 3. |
| Selo | No protótipo navegável e no app com servidor, desde a entrega 3. |
| Telas com o Ivo Criativo | No protótipo navegável, com dados fictícios. No app com servidor, boas-vindas, trilha e mapa chegaram na entrega 1, e documentos, envio e parecer, na entrega 3. A TelaPreenchimento chegou na entrega 4, com o Documento de Requisitos e o Levantamento Técnico. A TelaEquipe chegou aos dois na entrega 2, com o Ivo só antes de criar a equipe. |
| CartaoDocumento | No protótipo navegável e no app com servidor, com os quatro documentos desde a entrega 4. |
| Parecer, FormularioParecer | No protótipo navegável e no app com servidor, desde a entrega 3. |
| UsuariosTeste, TelaAvaliacoes | No protótipo navegável, com quatro usuários de teste. No app com servidor, a TelaAvaliacoes recebe os envios desde a entrega 3. |
| TelaMontarLista, TelaListaCompras, RelatorioDocumento | No app com servidor e no protótipo navegável, desde a entrega 4. |
| TelaEquipe, TelaStartupsMentor, TelaAdministracao | No app com servidor e no protótipo navegável, desde a entrega 2. |
| AcessoMentor | No app com servidor, desde a entrega 2. No protótipo, os usuários de teste ocupam o lugar da entrada e do convite. |
| PainelOrientacao e as partes de TelaPreenchimento para o plano: cabeçalho da tela, menu de etapas, menu do celular, "Voltar" e "Salvar e continuar", aviso de salvamento | Desenhados para a entrega 6. Existem na página do design system e ainda não são usados pelas telas, que seguem com o desenho anterior. |
| Abas, Tabela, Grafico, CartaoIndicador | Desenhados para a entrega 6. O app ainda usa o desenho anterior, até as telas do plano passarem para este. |
| TelaMarketing, TelaCustos | Telas de prova da entrega 6, só com componentes do design system. Aprovadas em 31/12/2026. |

## Documentos

| Documento | Quem preenche |
|---|---|
| Plano de Negócios | Empreendedor, com ajuda da IA |
| Documento de Requisitos | Empreendedor, com ajuda da IA |
| Levantamento Técnico | Empreendedor, com ajuda da IA |
| Lista de Compras | Mentor, que a envia ao empreendedor |

A IA sugere, e a pessoa revisa antes de aplicar. Na Lista de Compras, a IA pesquisa preços, e o mentor confere antes de enviar. Para o empreendedor, a lista é de leitura.

O mentor tem acesso próprio, avalia todos os documentos que a startup preenche e responde com um parecer. O caminho é sempre o mesmo:

1. **Em preenchimento:** a startup escreve e revisa.
2. **Em avaliação:** a startup enviou o documento ao mentor, e a edição fica pausada.
3. **Ajustes solicitados:** o parecer explica o que mudar e até quando, e a edição volta a ficar aberta.
4. **Aceito:** o documento está concluído. O mentor pode reabri-lo com um novo parecer de ajustes.

Cada um dos três documentos da startup é único e não tem versões à vista. A Lista de Compras é a exceção: cada envio fica disponível para a startup, e o mentor consulta o histórico de alterações.

**Papéis na entrega 2**
- A startup trabalha em equipe. Todos editam, e uma pessoa representante convida, encerra participações e, na entrega 3, envia.
- Cada startup tem um mentor por vez, vinculado pelo CriarCE.
- Cada conta tem um só tipo: startup, mentor ou CriarCE. A tela usada para entrar nunca o define.
- Ações que encerram algo pedem confirmação e dizem o efeito.

**Avaliação e avanço na entrega 3**
- O parecer do mentor é a única avaliação. Os campos "Avaliação do consultor" e "Parecer do consultor" deixam as telas do plano, e o que já foi preenchido continua no relatório.
- Cada startup envia um só plano. A escolha acontece no primeiro envio e é definitiva.
- Prazo vencido é informação. A startup continua a ajustar e a enviar.
- O aceite do Plano de Negócios conclui a fase 2. A fase 5 espera o Documento de Requisitos, e a equipe do CriarCE registra as demais.
- Cada fase concluída rende um Selo, com o texto da conquista. Se a conclusão deixa de valer, o selo também sai.
- O próximo passo é um só e vem dos documentos e dos prazos. Nenhuma fase fica bloqueada.
- A tela só promete o aviso por e-mail quando o envio está configurado.

**Novos documentos e Lista de Compras na entrega 4**
- O Documento de Requisitos e o Levantamento Técnico têm seis seções de texto cada um e seguem o mesmo caminho do Plano de Negócios.
- O aceite do Documento de Requisitos conclui a fase 5. O do Levantamento Técnico não conclui fase.
- A equipe tem um só documento de cada um desses tipos. Quem chega com um repetido é avisado antes, e o seu fica guardado.
- O mentor informa item, quantidade, especificações e link. A IA prepara a busca e escolhe até três ofertas entre os resultados do Serper.
- Loja, produto, preço e link são sempre os da fonte. A IA e a tela nunca os alteram, e o mentor pode retirar uma oferta.
- O link leva à página do produto na loja, encontrada por outra busca no Serper. Sem ela, leva à página do produto no Google. O endereço fica à vista nos dois casos.
- Todo preço traz a data da pesquisa e o pedido de conferir no site.
- Toda alteração da lista fica no histórico, com autoria, data, valor anterior e novo.

| Situação | Cor |
|---|---|
| Não iniciado | Contorno neutro, `borda` |
| Em preenchimento | Contorno azul, `link` |
| Em avaliação | Fundo `azul-logo` com texto `grafite` |
| Ajustes solicitados | Contorno e texto em vermelho, `negativo` |
| Aceito | Fundo cheio na cor de `texto`, com sinal de confirmação |
| Aguardando o mentor, na lista | Contorno neutro, `borda` |
| Recebida, na lista | A mesma de "Aceito" |

| Situação da fase | Cor |
|---|---|
| Próximo passo | A mesma de "Em avaliação" |
| Concluída | A mesma de "Aceito" |
| Em aberto | Sem etiqueta |

## Voz

- Português do Brasil, formal e acolhedor, com frases curtas e afirmativas. Sem travessão.
- O Ivo fala com a pessoa pelo nome: "Prazer, Marina! Agora me conte um pouco sobre a sua startup."
- Diga o próximo passo com um verbo: "Continuar", "Seguir em Ideação", "Ver meus documentos".
- O parecer orienta e nunca pune: diz o que está bom, o que ajustar e até quando. Prefira "Ajustes solicitados" a "Reprovado".
- Prazos aparecem por extenso: "Faça os ajustes até 15 de janeiro de 2027." Depois da data: "O prazo era 15 de janeiro de 2027. Você ainda pode ajustar e enviar."
- A autoria do parecer usa o nome e a palavra "mentoria", sem supor o gênero.
- Use "IA", e não "AI". Moeda no formato R$ 1.234,56.
- Prometa só o que o app já faz.

## Fundamentos visuais

- **Cor:** as quatro cores do logo vêm primeiro. `grafite` é a base, `branco` escreve sobre ela, `azul-logo` realça a ação e as escolhas, e `vermelho-logo` marca onde a pessoa está.
- **Assinatura:** azul à esquerda e vermelho à direita, como nas bordas do logo. Aparece no fio da barra superior, nos hexágonos e no `halo` da opção escolhida.
- **Situações:** usam só os matizes do logo, azul e vermelho, mais os neutros. O preenchimento distingue uma da outra, além do texto.
- **Vermelho com cuidado:** `vermelho-logo` puro só em formas. Em textos, o mesmo matiz aparece como `negativo`, com leitura garantida.
- **Verde:** `verde-ceara` fica na assinatura do Governo do Ceará, na palavra "Ceará" da frase de abertura da entrada e na capa do relatório.
- **Gráfico anual:** receita em `serie-receita`, lucro em `positivo` e prejuízo em `negativo`, sempre com legenda em texto.
- **Temas:** claro por padrão, com escuro opcional. A barra superior é `grafite` nos dois.
- **Tipografia:** fonte do sistema, a mesma do portfólio do CriarCE. Títulos de página em maiúsculas, com peso 800. Números com `tabular-nums`.
- **Forma:** cartões com `raio-card`, campos com `raio-campo` e botões com `raio-pilula`. Profundidade por contorno. A única sombra é o `halo`.
- **Espaço:** `space-5` dentro dos cartões, `space-4` entre eles e `space-6` entre blocos.
- **Movimento:** curva `cubic-bezier(.4,0,.2,1)`, com 150 ms para cor, 300 ms para cartão, 500 ms para entrada de conteúdo e 700 ms para troca de tela. Tudo desligado com movimento reduzido.

## Ivo Criativo

O Ivo Criativo é o guia da Jornada Hard. Ele acompanha a startup das boas-vindas ao aceite dos documentos, sempre com uma fala curta e um próximo passo.

| Momento | Tela | Pose |
|---|---|---|
| Primeiro acesso | TelaBoasVindas | acenando |
| Escolha da trilha | TelaTrilha | apontando |
| Mapa das fases | TelaMapa | frente |
| Startup ainda sem equipe | TelaEquipe | frente |
| Lista de documentos | TelaDocumentos | apontando |
| Dúvida em uma seção | TelaPreenchimento | pensando |
| Envio ao mentor | TelaEnvio | frente |
| Ajustes solicitados | TelaAjustes | pensando |
| Documento aceito | TelaAceito | aprovando |

- **Presença:** um Ivo por tela. Ele fica sobre um hexágono `azul-logo`, que destaca a roupa escura nos dois temas.
- **Aparência:** use as cinco poses como estão, sem recolorir, espelhar ou trocar a roupa. Novas poses seguem a mesma ilustração.
- **Papel:** ele orienta e celebra. Quem avalia é o mentor, e as sugestões de texto são sempre identificadas como da IA. O Ivo não é um chat.
- **Onde não aparece:** equipe já criada, convite, área do mentor, administração, relatórios em PDF e mensagens de erro.
- **Nome:** "Ivo Criativo" na apresentação e acima da fala. No texto corrido, "Ivo".

## Protótipo navegável

O protótipo é o próprio app, publicado no GitHub Pages para que a equipe percorra a proposta antes das entregas. Não há servidor: tudo fica no navegador de quem visita.

- **Entrada:** a pessoa escolhe um dos usuários de teste, sem digitar e-mail ou senha.
- **Identificação:** toda tela traz a faixa "Protótipo com dados fictícios" e a ação "Recomeçar".
- **Exemplos:** a sugestão da IA é um texto fixo, com o aviso "Exemplo de sugestão da IA", no Documento de Requisitos e no Levantamento Técnico. No Plano de Negócios, a tela avisa onde experimentar. Na Lista de Compras, as ofertas são fixas, com o aviso "Exemplo de pesquisa de preços". Nenhum e-mail é enviado, e a tela diz isso.
- **Separação:** os usuários de teste existem só no protótipo. O app com servidor continua exigindo conta.

## Iconografia

Ícones Phosphor, em 20 px nos cartões e 16 px nos botões. Traço regular nas ações e `duotone` nos destaques. Emojis não são usados como ícones.

## Acessibilidade

- Texto com contraste de 4,5:1, e contornos de componentes com 3:1.
- Foco sempre visível com `foco`, e alvos com `alvo-toque`.
- Cor nunca é o único sinal: toda situação tem texto.
- A fala do Ivo é texto real, e a tela funciona sem a ilustração.

## Pontos em aberto

- Nomes dos selos: propostos no guia do componente Selo, e o CriarCE pode revê-los.
- Entrega 6: o responsável pelo projeto aprovou as prévias em 31/12/2026. Vale para Abas, PainelOrientacao, Tabela, Grafico, CartaoIndicador, a navegação entre etapas e o aviso de salvamento em TelaPreenchimento, e as telas de prova TelaMarketing e TelaCustos. Os textos marcados "A aprovar" nos guias desses componentes foram aprovados juntos. O trabalho está no quadro [CriarCE: desenho do Plano de Negócios](https://github.com/users/ayslans/projects/6).
- Entrega 6: o artefato "Jornada Hard" não abre nesta conta. A mudança foi feita em `docs/design-system/` e precisa ser sincronizada com o artefato pela outra conta, sem rodar `scripts/copiar-design-system.mjs` antes disso. Arquivos alterados no ramo `docs/entrega-6-desenho`: `README.md`, `01-blueprint.md`, `02-historias-de-usuario.md`, `components/bundle.css`, `components/Campo/README.md`, `components/TelaPreenchimento/README.md` e `preview.html`, e as pastas novas `components/Abas/`, `components/PainelOrientacao/`, `components/Tabela/`, `components/Grafico/`, `components/CartaoIndicador/`, `components/TelaMarketing/` e `components/TelaCustos/`, cada uma com `README.md` e `preview.html`.
