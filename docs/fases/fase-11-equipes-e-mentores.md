# Fase 11: Equipes, mentores e administração

## Objetivo

Reunir quem constrói a startup na mesma jornada e nos mesmos documentos, e dar ao mentor e ao CriarCE o acesso que cabe a cada um.

## Escopo

- Três tipos de conta: startup, mentor e CriarCE, conferidos no servidor a cada pedido.
- Equipe da startup, com convite por e-mail, representante, passagem dos documentos e volta.
- Edição simultânea do mesmo plano, com escolha da pessoa quando dois textos disputam a mesma seção.
- Entrada do mentor, aceite do convite, "Startups" com a situação de cada documento e "Avaliações", ainda sem documentos.
- Administração do CriarCE, com convites, acessos e vínculos.
- As mesmas telas no protótipo, com Rafael Nunes, do CriarCE, e a equipe de Caio Torres e Bruna Reis.

## Pronto quando

Os 14 critérios da [especificação](../superpowers/specs/2026-12-24-jornada-hard-equipes-e-mentores.md#11-critérios-de-aceite) são atendidos. A tabela liga cada um ao teste que o comprova. Os testes ficam em `backend/tests` e em `src/features`, e "percurso" é a conferência no navegador descrita em [Validação](#validação).

| | Critério | Como foi comprovado |
| --- | --- | --- |
| 1 | A equipe lê a mesma jornada e os mesmos documentos | `test_rotas_equipe.py`: `test_duas_pessoas_formam_a_equipe_com_os_documentos_das_duas`. `test_rotas_jornada.py`: `test_na_equipe_a_startup_a_cidade_e_a_trilha_sao_as_mesmas_e_o_nome_e_o_papel_de_cada_pessoa`. Smoke, etapa 7. Percurso |
| 2 | Depois da passagem, o conteúdo é o mesmo, nada aparece em dobro, e uma falha não deixa efeito | `test_passagem.py`: `test_a_copia_tem_o_mesmo_conteudo_e_a_mesma_versao_e_nada_aparece_em_dobro`, `test_falha_no_segundo_documento_nao_deixa_efeito` e `test_copia_diferente_do_original_desfaz_tudo`. Ensaio, com a API interrompida no meio |
| 3 | Quem sai volta aos próprios documentos e perde a equipe no pedido seguinte | `test_rotas_equipe.py`: `test_quem_e_encerrado_perde_o_acesso_no_pedido_seguinte_e_volta_ao_que_trouxe`. `test_rotas_planos.py`: `test_aba_de_quem_saiu_recebe_fora_da_equipe`. Smoke, etapa 7. Percurso, com o editor aberto |
| 4 | Desfazer devolve o que foi escrito depois da passagem | `operacao/test_desfazer_equipe.py`: `test_cada_pessoa_recebe_o_texto_escrito_depois_da_passagem`. `test_rotas_equipe.py`: `test_desfazer_so_sem_colegas_devolve_o_mais_recente_e_cancela_os_convites`. Ensaio e percurso |
| 5 | Quem não tem equipe continua como antes | `test_conta.py`: `test_quem_nao_tem_equipe_usa_a_propria_conta`. `test_rotas_jornada.py`: `test_quem_nao_tem_equipe_nao_consulta_equipes`. Ensaio, com uma pessoa sem equipe em todas as etapas |
| 6 | Seções diferentes gravam sem conflito, e na mesma seção a pessoa escolhe | `test_rotas_planos.py`: `test_secoes_diferentes_gravam_da_mesma_base_e_a_mesma_secao_nao`. `plano/__tests__/conflito.test.tsx`. Smoke, etapa 7. Percurso |
| 7 | O mentor aceita o convite, por Google ou e-mail, e chega a "Avaliações" | `login/test_rotas.py`: `test_quem_veio_do_convite_volta_a_ele`, com um Google simulado. `convite/__tests__/convite.test.tsx`: "confirma o nome, aceita, esquece o token e vai à área do mentor". Percurso, por e-mail |
| 8 | Outro e-mail, convite usado ou vencido não criam conta de mentor | `test_convites.py`: `test_outro_email_ou_email_sem_confirmar_nao_aceita_nem_ve_o_endereco_convidado`, `test_convite_vale_uma_vez_e_repetir_pela_mesma_pessoa_da_o_mesmo_resultado` e `test_convite_que_nao_vale_mais_recebe_sempre_a_mesma_resposta`. Percurso, com outro e-mail e com o convite já usado |
| 9 | A startup recebe 403 na área do mentor e na administração | `test_rotas_administracao.py`: `test_so_a_equipe_do_criarce_entra`. `test_rotas_mentor.py`: `test_so_o_mentor_com_acesso_entra`. Smoke, etapa 7, com contas de startup e de mentor |
| 10 | O mentor vê só as startups vinculadas e a situação do plano | `test_rotas_mentor.py`: `test_lista_so_as_vinculadas_por_nome` e `test_resposta_nao_traz_conteudo_titulo_nem_nome_do_plano`. Percurso |
| 11 | O CriarCE cria e encerra vínculos, com um mentor ativo por equipe e efeito no pedido seguinte | `test_rotas_administracao.py`: `test_vincular_encerrar_e_trocar_de_mentor_aparecem_nas_duas_listas` e `test_dois_vinculos_simultaneos_deixam_um_ativo`. `test_rotas_mentor.py`: `test_vinculo_encerrado_ou_equipe_desfeita_vale_no_pedido_seguinte_da_mesma_sessao`. `test_isolamento.py`: `test_um_vinculo_ativo_por_equipe_e_nenhuma_linha_se_apaga_nem_troca_de_mentor`. Percurso. **Parte de C2.2 fica para a entrega 3:** deixar de ver documentos enviados, porque ainda não há envio |
| 12 | Encerrar o acesso do mentor termina sessões e vínculos, sem apagar linhas | `test_rotas_administracao.py`: `test_encerrar_o_acesso_termina_sessoes_vinculos_e_convites_e_so_um_convite_novo_reativa`. Percurso, com a tela do mentor aberta. **Parte de C1.2 fica para a entrega 3:** a permanência dos pareceres enviados, porque ainda não há parecer |
| 13 | As telas novas funcionam por teclado, nos dois temas e nas quatro larguras | Conferência no navegador, em 12 estados de tela e no aviso de edição simultânea. O repositório não tem um teste automático que cubra o critério inteiro |
| 14 | Os registros da API e do Nginx não trazem e-mail, nome, token nem texto | Busca nos registros depois do percurso. `test_convites.py`: `test_auditoria_guarda_so_ids_na_conta_de_quem_age_e_o_log_nao_tem_email_nem_token`. `test_rotas_equipe.py`: `test_falha_na_copia_responde_500_e_o_log_nao_leva_conteudo` e `test_auditoria_fica_na_conta_da_equipe_so_com_ids_e_o_log_nao_leva_dados` |

## Validação

Feita em 25/12/2026, com pessoas e dados fictícios, em uma stack de teste separada (projeto `criarce-teste`) e no Edge.

**O que foi simulado.** A stack de teste rodou em uma rede sem saída para a internet. No lugar do Resend, um serviço local recebeu os e-mails, e os códigos e os links dos convites foram lidos nele. O código do app foi o mesmo da entrega. Isso comprova o pedido de envio, o link e o aceite, mas não a entrega do e-mail na caixa da pessoa. O smoke não envia e-mails: ele grava o convite direto no banco.

**Verificado**

- **Atualização.** Três pessoas criaram quatro planos e a jornada na versão anterior, a da `main` em `968efe2`. Depois do backup e da atualização, com os comandos do [guia de operação](../operacao.md#equipes), a jornada e o conteúdo completo de cada plano ficaram iguais.
- **Interrupção e repetição.** A API foi encerrada com a passagem no meio, depois das cópias e antes do registro. Nenhuma equipe nem cópia ficou no banco. Repetir concluiu a passagem, e repetir de novo não criou outra. A cada passo, os planos ficaram iguais aos de antes.
- **Volta.** Depois de edições na equipe, o `desfazer-equipe` devolveu a cada pessoa o que ela trouxe, com o texto atual, e à representante o plano criado na equipe. A versão anterior abriu tudo e continuou a gravar. A restauração do backup também foi executada, com o bloco do guia.
- **Smoke.** Passou duas vezes seguidas, com a etapa da base de IA, e as 32 tabelas dos dois bancos terminaram iguais ao início. Passou também com a chave do Resend na API, sem enviar e-mail. Interrompido com Ctrl+C, ele limpa o que criou. Depois de uma queda sem aviso, a execução seguinte limpa. Três regressões simuladas nos pedidos do roteiro foram acusadas, e um defeito simulado na limpeza também.
- **Percurso.** Administrador definido por comando, convite e aceite do mentor, equipe de duas pessoas, conflito na mesma seção, vínculo, visão do mentor, fim do vínculo, fim do acesso, fim da participação, passagem da representação, saída e fim da equipe. Nos encerramentos, a tela da outra pessoa estava aberta em outra janela e mostrou a mudança ao voltar a ela ou ao gravar. O texto por salvar de quem saiu continuou na tela.
- **Registros.** Depois do percurso, a busca por 35 e-mails, 21 tokens de convite, 48 códigos de entrada, nomes, lugares e textos usados não encontrou nada nos registros da API, do Nginx e do Next.js. Uma linha de controle, com nome e e-mail, foi colocada no registro do Nginx e encontrada pela mesma busca. A busca tem três limites. O registro do PostgreSQL trouxe 26 linhas com o SQL do próprio smoke, do erro provocado na limpeza. O registro da API no ensaio de atualização se perdeu quando os containers foram recriados. As conferências da edição simultânea vieram depois da busca.
- **Telas novas com o servidor.** Entrada do mentor, convite em quatro estados, equipe em quatro, administração, "Startups" e "Avaliações": teclado, foco visível, movimento reduzido, axe, alvos de 44 px, tema claro e escuro, em 360, 768, 1024 e 1440 px. A confirmação cabe na tela, mantém o Tab dentro dela, e Esc devolve o foco. O aviso de edição simultânea foi conferido nas mesmas larguras e temas, com o texto da pessoa preservado e a escolha feita por teclado.
- **Contraste da barra superior.** O axe deixou este item para conferência à mão, por causa do fio colorido na base da barra. Medido no navegador em equipe, administração, "Startups" e "Avaliações", em 360 e 1280 px: nome e links com 16,1:1, etiqueta do perfil com 6,6:1, "Sair" com 16,1:1 (6,6:1 com o mouse sobre ele), ícone do tema com 17,4:1 e contornos dos botões a partir de 4,8:1. Os valores são iguais nos dois temas, e nenhum texto fica sobre o fio.

**Corrigido na validação**

- No guia de operação, a consulta que lista as equipes ativas abria um paginador e parava à espera de uma tecla. Agora ela termina sozinha.
- O roteiro de atualização não citava a reinicialização do Nginx, necessária porque o limite de tentativas agora vale também para os convites.

**Não verificado**

- Leitura com um leitor de tela real. As conferências usaram teclado e axe, que não substituem um.
- Entrega de e-mail pelo Resend e login com Google de verdade.
- Contraste dos textos sobre as fotos do portfólio, ao lado da entrada e do convite, que o axe não consegue medir.
- Outros navegadores e aparelhos físicos.
- Smoke no CI do GitHub, que roda no pull request. Aqui ele rodou com as mesmas variáveis.
- Telas novas do protótipo por teclado, temas e larguras. Elas passaram por essa conferência na construção ([#129](https://github.com/ayslans/criarce-plano-de-negocios/issues/129)), e aqui só o build e as imagens do README foram refeitos.
- Protótipo publicado e app em uso, que só recebem estas mudanças depois do merge na `main`.

**Em aberto**

- Quem sai e volta à mesma equipe leva de novo o plano que tinha guardado. A cópia da primeira participação continua lá, e a equipe passa a ver dois planos com o mesmo nome, cada um com o seu texto. Nada se perde, e falta decidir se o app deve avisar ou reunir os dois.
- Em 360 px, um campo de uma linha com texto longo aparece cortado quando está só para leitura.

## Fora do escopo

Envio, parecer, prazos e conclusão de fases (entrega 3), novos documentos, perguntas por trilha, limite de pessoas por equipe e troca da representação de quem deixou de usar o app, que hoje depende do comando de desfazer.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/11)
- **Issues:** [#119](https://github.com/ayslans/criarce-plano-de-negocios/issues/119), [#120](https://github.com/ayslans/criarce-plano-de-negocios/issues/120), [#121](https://github.com/ayslans/criarce-plano-de-negocios/issues/121), [#122](https://github.com/ayslans/criarce-plano-de-negocios/issues/122), [#123](https://github.com/ayslans/criarce-plano-de-negocios/issues/123), [#124](https://github.com/ayslans/criarce-plano-de-negocios/issues/124), [#125](https://github.com/ayslans/criarce-plano-de-negocios/issues/125), [#126](https://github.com/ayslans/criarce-plano-de-negocios/issues/126), [#127](https://github.com/ayslans/criarce-plano-de-negocios/issues/127), [#128](https://github.com/ayslans/criarce-plano-de-negocios/issues/128), [#129](https://github.com/ayslans/criarce-plano-de-negocios/issues/129), [#130](https://github.com/ayslans/criarce-plano-de-negocios/issues/130)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-24-jornada-hard-equipes-e-mentores.md)
- [Plano](../superpowers/plans/2026-12-24-jornada-hard-entrega-2.md)
- [Design system](../design-system/README.md)
- [Guia de operação](../operacao.md#equipes)
