# Preenchimento do plano assistido por IA: especificação

## 1. Objetivo

O empreendedor recebe, em cada seção de texto do plano, propostas escritas por IA a partir do próprio negócio e dos materiais de referência do CriarCE. Ele revisa, edita e escolhe o que entra. Nada é gravado sem o aceite.

A base técnica é o projeto `vtx-rag-agents-airflow`, copiado hoje em `app/repo` na pasta do Desktop.

## 2. Decisões do responsável pelo produto (22/12/2026)

| Tema | Decisão |
| --- | --- |
| Escopo da primeira entrega | API de IA, busca no pgvector, Airflow e MinIO |
| Interação | Sugestão por seção, com revisão e aceite |
| Privacidade | Só a seção atual e o resumo do negócio vão ao provedor, com consentimento. Dados dos empresários e valores financeiros não vão |
| Base de conhecimento | Única, mantida pela equipe do CriarCE e comum a todos |

## 3. Decisões técnicas propostas

1. **A IA é um módulo da API FastAPI (`backend/src/criarce/ia/`), e a ingestão fica em `ingestao/airflow/`.** Depende da migração descrita em `2026-12-22-backend-fastapi.md`. A origem é o commit `00d7daaa1ba731267da0894f1da24651e1cad243` de `ayslans/vtx-rag-agents-airflow`. A pasta do Desktop difere dele só no README e em `pr-agent.yml`.
2. **Só entra o que a entrega usa.** Ficam de fora o agente de conversa (LangGraph e memória), a curadoria, a limpeza de memória, o dbt, o Jenkins e o disparo do Airflow pela API. Eles seguem disponíveis no repositório de origem.
3. **Banco separado, no mesmo PostgreSQL 17.** `criarce_ia` guarda documentos e vetores. Os papéis da IA não têm privilégio algum nas tabelas dos planos.
4. **O navegador fala com a FastAPI por Bearer, e nunca com a OpenAI.** A API decide o que é enviado: o navegador informa a seção e os textos da tela, e o restante vem do plano gravado e de uma lista fixa de campos permitidos.
5. **Dois perfis no Docker Compose.** `ia` prepara o banco da base de conhecimento. `ia-ingestao` sobe Airflow e MinIO, necessários apenas ao carregar documentos. A máquina atual tem cerca de 3,3 GB livres no WSL.
6. **A IA é opcional.** Sem configuração, o app funciona como hoje e o botão não aparece. O mesmo vale para a demonstração do GitHub Pages e para `AUTH_DESATIVADA=1`.

## 4. Seções atendidas

| Bloco | Campos |
| --- | --- |
| `sumario` | `resumoNegocio`, `setor` |
| `forcas`, `fraquezas`, `oportunidades`, `ameacas` | listas da FOFA |
| `produto` | descrição dos 8 aspectos |
| `promocao`, `comunicacao` | todos |
| `distribuicao` | todos os de texto, menos `contratoLocacao` |
| `forcaVendas` | todos, menos `remuneracao` |
| `processo` | todos, menos `funcoes` |
| `layout` | todos |
| `necessidades` | `necessidadesClientes`, `descricaoProdutoServico` |
| `segmentacao` | todos |
| `consumidoresPf` | todos, menos `precosPraticados` e `gastoMedio` |
| `consumidoresPj` | todos, menos `situacaoFinanceira` e `sazonalidadeGastoMedio` |

Não recebem sugestão: capa, preço, fornecedores, concorrentes, todo o financeiro e o parecer do consultor. Seleções, como posição frente à concorrência, continuam manuais.

## 5. Privacidade

- **Enviado:** título e orientações da seção, resumo do negócio, setor e textos já escritos nos campos atendidos da seção.
- **Nunca enviado:** nome da empresa, dados dos empreendedores, forma jurídica, fontes de recursos, campos excluídos na seção 4, financeiro, e-mail e identificador da conta.
- **Mascarado antes do envio:** e-mail, CPF, CNPJ, telefone e valores em reais, trocados por `[e-mail]`, `[documento]`, `[telefone]` e `[valor]`.
- **Limite conhecido:** nomes de pessoas em texto livre não são detectados. O texto do consentimento avisa.
- **Consentimento:** por conta, versionado, conferido no servidor a cada pedido e revogável. Texto novo exige novo aceite.
- **Registro de uso:** conta, bloco e horário. O conteúdo enviado e recebido não é gravado nem vai para log.

Texto do consentimento, versão 1:

> Para sugerir textos, o CriarCE envia à OpenAI, empresa que processa dados fora do Brasil, o resumo do negócio, o setor e o que você já escreveu nesta seção. Dados dos empreendedores, valores financeiros e as demais seções não são enviados. E-mails, telefones, documentos e valores em reais são ocultados antes do envio. Evite escrever nomes de pessoas nesses campos. Você pode retirar o consentimento quando quiser.

## 6. Comportamento

- O botão "Sugerir com IA" fica no cartão de cada seção atendida.
- Sem resumo do negócio, o pedido não é enviado, e a pessoa é orientada a escrevê-lo.
- Campo vazio vem marcado para uso. Campo já preenchido vem desmarcado e mostra o texto atual. Na FOFA, os itens escolhidos são acrescentados à lista.
- Cada proposta pode ser editada antes de aplicar.
- Os arquivos consultados aparecem ao fim, com a página.
- Sem documentos na base, a sugestão usa só o negócio e as orientações.
- Limite de 20 pedidos por conta a cada hora, contados antes da chamada.
- Falha do provedor não altera o plano. A pessoa vê uma mensagem e pode tentar de novo.

## 7. Base de conhecimento

- A equipe envia PDF, TXT ou MD pelo console do MinIO, em `raw-documents/criarce/`, e inicia a DAG no Airflow.
- Arquivo sem mudança não é processado de novo.
- Arquivo removido do MinIO sai da base na carga seguinte. Bucket vazio não apaga a base.

## 8. Fora do escopo

Conversa guiada, envio de documentos pelo empreendedor, curadoria por IA, métricas dbt, Jenkins e modelos locais.
