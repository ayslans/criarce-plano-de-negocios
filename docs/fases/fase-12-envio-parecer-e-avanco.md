# Fase 12: Envio, parecer e avanço

## Objetivo

Levar o Plano de Negócios da startup ao mentor, devolver o parecer à equipe e mostrar no mapa o que cada etapa concluída representa.

## Escopo

- Envio do plano pela representante, com a edição pausada para toda a equipe durante a avaliação.
- Leitura da versão enviada pelo mentor e parecer com resultado, orientação, prazo, autoria e data.
- Situação do plano em "Meus documentos", tela do parecer com histórico e aviso por e-mail, sem o conteúdo.
- Próximo passo, fases concluídas e selos no mapa. O aceite do plano conclui a fase 2, e o CriarCE registra as fases sem documento.
- Etapa 6 com o nome "Relatório", sem a edição da avaliação do consultor. O que já estava escrito continua no relatório.
- As mesmas regras no protótipo.

## Pronto quando

Os 15 critérios da [especificação](../superpowers/specs/2026-12-24-envio-parecer-e-avanco.md#11-critérios-de-aceite) são atendidos. A tabela liga cada um ao que o comprova. Os testes ficam em `backend/tests` e em `src/features`, e "percurso" é a conferência descrita em [Validação](#validação).

| | Critério | Como foi comprovado |
| --- | --- | --- |
| 1 | A representante envia o plano completo, e a situação passa a "Em avaliação" | `test_documentos.py`: `test_o_envio_completo_muda_a_situacao_para_toda_a_equipe`. `envio.test.tsx`: "envia a versão lida e mostra o documento enviado". Smoke, etapa 8. Percurso |
| 2 | Sem condição de envio, a tela diz o motivo e o próximo passo | `test_documentos.py`: `test_sem_equipe_sem_colega_ou_sem_mentor_o_envio_diz_o_motivo`, `test_so_a_representante_envia` e `test_plano_incompleto_ou_mudado_por_um_colega_nao_e_enviado`. `envio.test.tsx`: os motivos, um a um. Percurso |
| 3 | Com 20 gravações e um envio simultâneos, o texto avaliado é o confirmado e não muda depois | `test_documentos.py`: `test_vinte_gravacoes_e_um_envio`. Percurso |
| 4 | O colega que digitava vê a pausa e mantém o próprio texto na tela | `pausa.test.tsx`: "mostra o texto enviado e guarda o trecho à vista, que pode ser copiado" e "quando a edição volta, a pessoa escolhe, e nada é gravado antes" |
| 5 | O mentor lê a versão enviada, e só ela | `test_documentos.py`: `test_papel_do_mentor_so_le_a_versao_enviada`. `test_isolamento.py`: `test_app_mentor_ro_so_consulta_as_colunas_da_avaliacao`. Smoke, etapa 8. Percurso |
| 6 | Sem orientação, ou sem prazo nos ajustes, o campo é indicado | `test_documentos.py`: `test_cada_campo_invalido_do_parecer_tem_a_sua_mensagem`. `avaliar.test.tsx`: "os erros ficam nos campos, sem pedido ao servidor". Percurso |
| 7 | O parecer traz autoria e data do servidor, e a correção cria outro | `test_documentos.py`: `test_percurso_do_parecer_com_a_mesma_situacao_nos_dois_lados` e `test_dois_pareceres_ao_mesmo_tempo`. No banco, um gatilho recusa a mudança. Percurso |
| 8 | Reabrir retira a fase 2 e o selo, e aceitar de novo os devolve | `test_avanco.py`: `test_o_aceite_conclui_so_a_fase_2_e_a_reabertura_a_retira`. Smoke, etapa 8. Percurso |
| 9 | Com o fim do vínculo, o mentor perde a leitura, e o próximo recebe o documento | `test_documentos.py`: `test_sem_vinculo_o_mentor_nao_le_nem_avalia` e `test_novo_mentor_recebe_o_historico`. Percurso, com o vínculo encerrado durante a avaliação |
| 10 | Um aviso por pessoa e por parecer, e a falha do Resend não desfaz o parecer | `test_avisos.py`: `test_cada_pessoa_da_equipe_recebe_um_aviso_sem_o_conteudo`, `test_duas_replicas_ao_mesmo_tempo_enviam_uma_vez` e `test_a_falha_de_uma_pessoa_repete_as_mesmas_chaves`. Percurso, com três réplicas e o serviço de e-mail recusando a primeira tentativa |
| 11 | O mapa mostra a fase 2 pelo aceite, as demais pelo CriarCE, o prazo e os selos | `test_avanco.py`: `test_proximo_passo`, `test_a_administracao_lista_as_fases_que_ela_conclui` e `test_recusas_do_registro`. `mapa.test.tsx` e `administracao.test.tsx`. Smoke, etapa 9. Percurso |
| 12 | A falha ao carregar nunca aparece como ausência | `parecer.test.tsx`: "a falha de leitura não aparece como falta de parecer, e a nova tentativa funciona". `mapa.test.tsx`: "se só o avanço falhar, as fases continuam, sem etiqueta de avanço, e a nova tentativa recupera, com o foco no próximo passo" |
| 13 | As telas funcionam por teclado, nos dois temas e nas quatro larguras, e o protótipo mantém V1.1 a V1.8 | Conferência no navegador. O repositório não tem um teste automático que cubra o critério inteiro |
| 14 | Nenhum trecho aparece em registros, auditoria, fila ou e-mail | `test_avisos.py`: `test_nada_vaza`, que procura em todas as tabelas. `test_documentos.py`: `test_a_orientacao_fica_cifrada_e_fora_dos_registros`. Percurso |
| 15 | Um segundo tipo de documento percorre o ciclo, sem mudar as transições | `test_documentos.py`: `test_segundo_tipo_percorre_o_ciclo` |

## Validação

Feita em 25/12/2026, com pessoas e dados fictícios, em uma stack de teste separada (projeto `criarce-teste-e3`), com três réplicas da API e duas do app.

**O que foi simulado.** A stack rodou em uma rede sem saída para a internet. No lugar do Resend, um serviço local recebeu os e-mails e guardou a chave de cada pedido. O código do app foi o mesmo da entrega, exceto as correções descritas abaixo, feitas depois e cobertas por testes. Isso comprova o pedido de envio, e não a chegada do e-mail à caixa da pessoa.

**Verificado**

- **Percurso.** Duas pessoas, dois mentores e o CriarCE: motivos que impedem o envio, pausa, leitura do mentor, ajustes, novo envio, aceite, reabertura, novo aceite e fases registradas e desfeitas. Nas 20 gravações simultâneas, todas na mesma seção, uma foi confirmada e as demais receberam a recusa de edição simultânea. O mentor recebeu o texto confirmado.
- **E-mail fora do ar.** Com o serviço recusando a primeira tentativa, o parecer foi registrado, e o aviso esperou na fila. Na volta, cada pessoa recebeu um aviso, com a mesma chave da tentativa recusada. A espera de dois minutos foi adiantada no banco.
- **Banco fora do ar.** O envio feito durante a queda recebeu 503 e nada registrou. Repetido duas vezes com a mesma chave, depois da volta, criou um só envio.
- **Vínculo encerrado durante a avaliação.** A mentora recebeu 403 no pedido seguinte. O plano continuou em avaliação, e o próximo mentor leu a mesma versão, com o parecer anterior.
- **Smoke.** Passou com e sem o envio de e-mails configurado, com a etapa da base de IA. As 35 tabelas dos dois bancos terminaram iguais ao início.
- **Registros.** Depois do percurso, a busca por trechos do plano e do parecer, nomes e e-mails não encontrou nada nos registros da API, do Nginx, do app, da migração e do PostgreSQL, na auditoria, na fila, nas chaves de reenvio nem nas tabelas de envios e pareceres. Uma linha de controle colocada no registro do Nginx foi encontrada pela mesma busca.
- **Telas com o servidor.** Mapa, "Meus documentos", envio, parecer, relatório, "Avaliações", "Startups", avaliação e administração com a lista de fases aberta: largura sem rolagem horizontal, um só título principal e alvos de 44 px, nos dois temas, em 360, 768, 1024 e 1440 px. O contraste foi medido em todas, menos na administração. O plano aceito aparece só para leitura, a etapa 6 se chama "Relatório", e o endereço antigo do parecer leva a ela.
- **Protótipo.** Os oito critérios de V1, com as mesmas medidas, mais a página do design system. O envio, o parecer e o registro de uma fase foram feitos só com o teclado, com foco visível, Esc e volta do foco ao botão.

**Corrigido na validação e na revisão independente**

- Depois das 21 h, "Atualizado em" mostrava o dia seguinte no relatório e nos rascunhos, porque a data vinha em outro fuso. Agora mostra o dia de quem lê.
- O smoke registrava pareceres mesmo com o envio de e-mails configurado, e um aviso chegou ao serviço simulado. Agora ele pula os pareceres nessa condição e avisa.
- O parecer que o mentor ainda não enviou se perdia ao trocar de tela, recarregar ou sair. Agora ele continua ao trocar de tela, e fechar a página ou sair da conta pede confirmação (M3.8). As cinco conferências ficam em `avaliar.test.tsx` e `shell.test.tsx`.
- Com o remetente de teste do Resend, a tela de envio prometia um e-mail que só chegaria ao dono da conta. Agora esse remetente não conta como envio configurado.

**Não verificado**

- Entrega de e-mail pelo Resend, que depende do domínio de envio.
- Leitura com um leitor de tela real, outros navegadores e aparelhos físicos.
- Smoke no CI do GitHub, que roda no pull request.
- Protótipo publicado e app em uso, que só recebem estas mudanças depois do merge na `main`.

**Em aberto**

- Em "Meus documentos", o botão "Ver documento" do plano aceito abre primeiro o parecer, como no protótipo aprovado. O documento está a um passo dali.
- Nas telas do plano, a partir de 1024 px, o botão do tema tem 40 px. A medida é anterior a esta fase, e essas telas recebem o novo desenho na entrega 6.
- Se uma réplica da API parar por mais de dois minutos no meio de um aviso, a situação dele na fila pode voltar a "pendente". A chave do Resend impede que alguém receba o e-mail duas vezes.
- O mentor encontra os documentos recebidos em "Avaliações" e não recebe e-mail a cada envio.

## Fora do escopo

Documento de Requisitos, Levantamento e Lista de Compras (entrega 4), perguntas por trilha, plano no novo desenho, retenção de versões e aviso ao mentor.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/12)
- **Issues:** [#131](https://github.com/ayslans/criarce-plano-de-negocios/issues/131), [#132](https://github.com/ayslans/criarce-plano-de-negocios/issues/132), [#133](https://github.com/ayslans/criarce-plano-de-negocios/issues/133), [#134](https://github.com/ayslans/criarce-plano-de-negocios/issues/134), [#135](https://github.com/ayslans/criarce-plano-de-negocios/issues/135), [#136](https://github.com/ayslans/criarce-plano-de-negocios/issues/136), [#137](https://github.com/ayslans/criarce-plano-de-negocios/issues/137), [#138](https://github.com/ayslans/criarce-plano-de-negocios/issues/138), [#139](https://github.com/ayslans/criarce-plano-de-negocios/issues/139), [#140](https://github.com/ayslans/criarce-plano-de-negocios/issues/140), [#141](https://github.com/ayslans/criarce-plano-de-negocios/issues/141), [#142](https://github.com/ayslans/criarce-plano-de-negocios/issues/142), [#143](https://github.com/ayslans/criarce-plano-de-negocios/issues/143)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-24-envio-parecer-e-avanco.md)
- [Plano](../superpowers/plans/2026-12-25-envio-parecer-e-avanco.md)
- [Design system](../design-system/README.md)
- [Guia de operação](../operacao.md#mentores-e-vínculos)
