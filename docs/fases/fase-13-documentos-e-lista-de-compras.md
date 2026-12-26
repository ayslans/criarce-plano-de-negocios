# Fase 13: Novos documentos e Lista de Compras

## Objetivo

Levar ao app com servidor o Documento de Requisitos e o Levantamento Técnico, com o mesmo caminho do Plano de Negócios, e a Lista de Compras, que o mentor monta com preços pesquisados e envia à startup.

## Escopo

- Os dois documentos, com seis seções de texto cada um, orientação "(i)", salvamento automático, edição em equipe, sugestão da IA, envio, parecer e PDF próprio.
- Um só documento de cada um desses tipos por equipe. Quem chega com um repetido é avisado antes, e o seu fica guardado.
- O aceite do Documento de Requisitos conclui a fase 5. O do Levantamento Técnico não conclui fase.
- Dica do Ivo no preenchimento dos três documentos, uma por tela.
- Lista de Compras montada pelo mentor, com pesquisa de preços em duas camadas de IA, histórico de cada alteração, envio e leitura pela startup.
- As mesmas telas no protótipo, com ofertas de exemplo.

## Pronto quando

Os 21 critérios da [especificação](../superpowers/specs/2026-12-26-documentos-e-lista-de-compras.md#11-critérios-de-aceite) são atendidos. A tabela liga cada um ao que o comprova. Os testes ficam em `backend/tests` e em `src/features`, e "percurso" é a conferência descrita em [Validação](#validação).

| | Critério | Como foi comprovado |
| --- | --- | --- |
| 1 | Os dois documentos são preenchidos, com orientação, salvamento e sugestão revisada | `preenchimento.test.tsx`: "salvamento" e "sugestão da IA". `test_textos.py`. Percurso |
| 2 | Na mesma seção, ninguém perde texto sem escolher | `test_textos.py`: `test_mesma_secao_com_base_antiga` e `test_vinte_gravacoes_de_duas_pessoas_mantem_todas_as_secoes`. `preenchimento.test.tsx`: "texto de um colega". Smoke, etapa 10. Percurso |
| 3 | Quem entra com um documento repetido é avisado, e o dele volta na saída | `test_textos.py`: `test_com_documento_na_equipe_o_da_pessoa_fica_guardado_e_volta`. Percurso |
| 4 | Falha de rede e sessão expirada mantêm o texto | `preenchimento.test.tsx`: "falha de rede mantém o texto, e voltar à aba tenta de novo" e "sessão expirada mantém o texto, avisa e não navega". `montar.test.tsx`: as mesmas situações na lista |
| 5 | Os dois documentos percorrem envio, pausa, ajustes, novo envio, aceite e reabertura | `test_documentos.py`, com cada caso nos três tipos. Percurso |
| 6 | O aceite do Documento de Requisitos conclui a fase 5, e o do Levantamento Técnico não muda o mapa | `test_avanco.py`: `test_requisitos_concluem_a_fase_5_e_o_levantamento_nenhuma`. Percurso |
| 7 | O próximo passo e a fala do Ivo consideram os três documentos | `test_avanco.py`: `test_proximo_passo`. `documentos.test.tsx`: "a fala segue a prioridade entre os três". Percurso |
| 8 | Cada documento gera PDF próprio, sem o Ivo, e o do plano não muda | `relatorio-documento.test.tsx`. PDFs dos três documentos gerados e lidos no navegador |
| 9 | O mentor monta, envia e atualiza a lista, e a startup vê só o que foi enviado | `test_lista.py`: `test_o_percurso_e_o_que_cada_lado_ve`. `montar.test.tsx` e `recebida.test.tsx`. Smoke, etapa 10. Percurso |
| 10 | Até três ofertas, iguais à resposta do Serper, só em reais e com `https` | `test_pesquisa.py`: `test_ofertas_copiadas_do_serper_uma_por_loja_e_as_tres_mais_baratas`. `test_serper.py`: `test_descarta_o_que_nao_e_uma_oferta_a_vista_em_reais_com_link_seguro`. Percurso |
| 11 | O pedido e o resultado ficam no banco, e o que o mentor informou não muda | `test_rota_precos.py`: `test_o_percurso_grava_o_pedido_e_depois_os_precos`. Percurso |
| 12 | A OpenAI e o Serper recebem só o permitido, e a tela não envia ofertas | `test_rota_precos.py`: `test_a_openai_e_o_serper_recebem_so_o_permitido`. `test_lista.py`: `test_recusa_o_que_o_mentor_nao_informa_e_o_que_passa_dos_limites`. Percurso |
| 13 | Cada alteração vira uma versão que não muda, e aparece no histórico | `test_historico.py`. No banco, um gatilho recusa a mudança e a exclusão. Percurso |
| 14 | Gravações simultâneas não perdem alteração, e o mesmo pedido pesquisa uma vez | `test_lista.py`: `test_duas_janelas`. `test_rota_precos.py`: `test_a_mesma_chave_pesquisa_uma_vez`. Percurso |
| 15 | Sem a pesquisa, o mentor recebe a explicação e envia a lista | `test_rota_precos.py`: `test_sem_a_pesquisa_a_lista_segue`. `montar.test.tsx`: "sem a pesquisa no servidor, as ações não existem, e a lista é enviada assim mesmo". Percurso |
| 16 | Nada vai à OpenAI ou ao Serper sem autorização, que pode ser retirada | `test_rotas.py`: `test_consentimento_e_de_cada_pessoa_e_de_versao_anterior_nao_vale`. `test_rota_precos.py`: `test_o_que_impede_a_pesquisa_nao_faz_pedido_externo`. Percurso |
| 17 | Quem não tem acesso não lê, também em consulta direta ao banco | `test_lista.py`: `test_so_o_mentor_da_startup_alcanca_a_lista`. `test_isolamento.py`. Smoke, etapa 10. Percurso, com os dois papéis do banco |
| 18 | Um aviso por pessoa e por envio, sem itens, e a falha do Resend não desfaz o envio | `test_avisos.py`: `test_cada_pessoa_recebe_um_aviso_da_lista_sem_item_mentor_nem_startup`. Percurso |
| 19 | No máximo uma dica em cada uma das 13 telas do plano | `dicas.test.tsx`: "dica do Ivo nas telas do plano". Conferência no navegador, tela a tela |
| 20 | Teclado, dois temas, quatro larguras e protótipo sem pedidos à API | Conferência no navegador. `lista.test.tsx` e `documentos.test.tsx`, do protótipo |
| 21 | Nenhum trecho aparece em registros, auditoria, fila ou e-mail | `test_avisos.py`: `test_nada_vaza` e `test_nada_vaza_dos_documentos_de_texto_nem_da_lista`. Percurso |

## Validação

Feita em 26/12/2026, com pessoas e dados fictícios, em uma stack de teste separada (projeto `criarce-teste-e4`), com três réplicas da API e duas do app.

**O que foi simulado.** A stack rodou em uma rede sem saída para a internet. No lugar da OpenAI, do Serper e do Resend, um serviço local respondeu e guardou cada pedido. Isso comprova o que o app envia e como trata as respostas. A qualidade das ofertas foi medida à parte, com as chaves reais, e está em [Sugestões de IA](../operacao.md#sugestões-de-ia).

**Verificado**

- **Percurso.** Duas pessoas, dois mentores e o CriarCE: documento repetido na entrada da equipe, edição simultânea, sugestão, envio, pausa, ajustes, aceite e reabertura dos dois documentos, lista montada, pesquisada, enviada e atualizada, e saída da equipe.
- **Serviços fora do ar.** Com a OpenAI ou o Serper em falha, a pesquisa foi explicada e a lista não mudou. Com o Resend em falha, a startup recebeu a lista, e cada pessoa recebeu um aviso na volta, com a mesma chave.
- **Banco fora do ar.** A gravação da lista recebeu 503 e nada registrou. Repetida duas vezes com a mesma chave, depois da volta, criou uma só versão.
- **Vínculo encerrado durante a pesquisa.** A mentora recebeu 403, nada foi gravado, e a startup manteve as listas recebidas. O próximo mentor continuou da mesma lista, com o histórico.
- **Smoke.** Passou com e sem o envio de e-mails configurado, com a etapa da base de IA e a etapa nova, dos documentos e da lista. As 37 tabelas dos dois bancos terminaram iguais ao início. Ele não pesquisa preços, porque cada consulta real é paga.
- **Registros.** Depois do percurso, a busca por trechos de seção, item, oferta e resposta de erro, nomes e e-mails não encontrou nada nos registros dos cinco serviços, na auditoria, na fila, nas chaves de reenvio nem nas tabelas de versões. Uma linha de controle colocada no registro do Nginx foi encontrada pela mesma busca.
- **Telas com o servidor.** "Meus documentos", "Startups", a lista em montagem e a recebida, e o preenchimento, o envio e o relatório do Documento de Requisitos: sem rolagem horizontal, com alvos de 44 px e sem apontamento do axe depois das correções, nos dois temas, em 360, 768, 1024 e 1440 px. O contraste do texto sobre a barra em degradê é conferido à mão. Adicionar um item, autorizar, pesquisar, enviar, abrir o histórico e trocar de lista foram feitos só com o teclado, com foco visível, Esc e volta do foco.
- **Protótipo.** "Meus documentos", "Startups", a lista em montagem e a recebida, com as mesmas medidas. Helena montou, pesquisou e enviou só com o teclado, Marina viu a lista no mesmo navegador, e nenhum pedido saiu para a API nem para outro site.

**Corrigido na validação**

- "Pesquisar de novo" e "Ver lista", nas listas anteriores, tinham um nome para o leitor de tela diferente do texto à vista. Agora o nome começa pelo texto do botão.
- O smoke ainda esperava o formato antigo do próximo passo, que passou a dizer o documento. Agora ele confere também o documento.

**Não verificado**

- Entrega de e-mail pelo Resend, que depende do domínio de envio.
- Leitura com um leitor de tela real, outros navegadores e aparelhos físicos.
- Smoke no CI do GitHub, que roda no pull request.
- Protótipo publicado e app em uso, que só recebem estas mudanças depois do merge na `main`.

**Em aberto**

- Os textos "Como" e "Exemplo" das doze seções são propostas e aguardam a revisão do CriarCE.
- Quando a loja não tem uma página encontrada, o link da oferta leva à página do produto no Google. No teste real, isso aconteceu em 10 de 30 ofertas.
- Quem autorizou a IA antes desta entrega decide de novo, porque o texto da autorização mudou.
- O mentor encontra os documentos recebidos em "Avaliações" e não recebe e-mail a cada envio.

## Fora do escopo

Perguntas por trilha (entrega 5), plano no novo desenho (entrega 6), compra pelo app, cálculo de frete, retenção de versões e aviso ao mentor.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/13)
- **Issues:** [#144](https://github.com/ayslans/criarce-plano-de-negocios/issues/144), [#145](https://github.com/ayslans/criarce-plano-de-negocios/issues/145), [#146](https://github.com/ayslans/criarce-plano-de-negocios/issues/146), [#147](https://github.com/ayslans/criarce-plano-de-negocios/issues/147), [#148](https://github.com/ayslans/criarce-plano-de-negocios/issues/148), [#149](https://github.com/ayslans/criarce-plano-de-negocios/issues/149), [#150](https://github.com/ayslans/criarce-plano-de-negocios/issues/150), [#151](https://github.com/ayslans/criarce-plano-de-negocios/issues/151), [#152](https://github.com/ayslans/criarce-plano-de-negocios/issues/152), [#153](https://github.com/ayslans/criarce-plano-de-negocios/issues/153), [#154](https://github.com/ayslans/criarce-plano-de-negocios/issues/154), [#162](https://github.com/ayslans/criarce-plano-de-negocios/issues/162), [#177](https://github.com/ayslans/criarce-plano-de-negocios/issues/177)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-26-documentos-e-lista-de-compras.md)
- [Plano](../superpowers/plans/2026-12-26-documentos-e-lista-de-compras.md)
- [Design system](../design-system/README.md)
- [Guia de operação](../operacao.md#sugestões-de-ia)
