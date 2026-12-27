<a id="readme-top"></a>

[![Contribuidores][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Estrelas][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![CI][ci-shield]][ci-url]

<br />
<div align="center">
  <a href="https://github.com/ayslans/criarce-plano-de-negocios">
    <img src="public/logo-criarce.webp" alt="Logo do CriarCE" width="96" />
  </a>

<h3 align="center">CriarCE · Jornada Hard</h3>

  <p align="center">
    A jornada guiada das startups de hardware incubadas no CriarCE, da ideia ao DemoDay. O CriarCE é um programa da Secitece (Secretaria da Ciência, Tecnologia e Educação Superior do Ceará).
    <br />
    <a href="#documentação"><strong>Explorar a documentação »</strong></a>
    <br />
    <br />
    <a href="https://ayslans.github.io/criarce-plano-de-negocios/">Abrir o protótipo</a>
    &middot;
    <a href="https://github.com/ayslans/criarce-plano-de-negocios/issues/new?labels=bug">Relatar problema</a>
    &middot;
    <a href="https://github.com/ayslans/criarce-plano-de-negocios/issues/new?labels=enhancement">Sugerir melhoria</a>
  </p>
</div>

<details>
  <summary>Sumário</summary>
  <ol>
    <li>
      <a href="#sobre-o-projeto">Sobre o projeto</a>
      <ul>
        <li><a href="#protótipo-navegável">Protótipo navegável</a></li>
        <li><a href="#funcionalidades">Funcionalidades</a></li>
        <li><a href="#tecnologias">Tecnologias</a></li>
      </ul>
    </li>
    <li><a href="#design-system">Design system</a></li>
    <li>
      <a href="#arquitetura">Arquitetura</a>
      <ul>
        <li><a href="#api">API</a></li>
      </ul>
    </li>
    <li>
      <a href="#primeiros-passos">Primeiros passos</a>
      <ul>
        <li><a href="#requisitos">Requisitos</a></li>
        <li><a href="#instalação">Instalação</a></li>
        <li><a href="#stack-em-containers">Stack em containers</a></li>
      </ul>
    </li>
    <li><a href="#como-usar">Como usar</a></li>
    <li><a href="#preenchimento-assistido-por-ia">Preenchimento assistido por IA</a></li>
    <li>
      <a href="#roteiro">Roteiro</a>
      <ul>
        <li><a href="#limitações-conhecidas">Limitações conhecidas</a></li>
      </ul>
    </li>
    <li><a href="#documentação">Documentação</a></li>
    <li><a href="#contribuição">Contribuição</a></li>
    <li><a href="#licença">Licença</a></li>
    <li><a href="#contato">Contato</a></li>
    <li><a href="#agradecimentos">Agradecimentos</a></li>
  </ol>
</details>

## Sobre o projeto

<a href="https://ayslans.github.io/criarce-plano-de-negocios/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/imagens/prototipo/04-mapa.webp" />
    <img src="docs/imagens/prototipo/carrossel.webp" alt="Carrossel com nove telas do protótipo: entrada, boas-vindas, trilha, mapa das fases, documentos, preenchimento, indicadores, parecer e avaliação" />
  </picture>
</a>

<sub>Quem reduz as animações no sistema vê uma imagem parada e pode <a href="docs/imagens/prototipo/carrossel.webp">abrir o carrossel</a>.</sub>

O aplicativo transforma a planilha SEBRAE de plano de negócios (48 abas) em uma experiência web guiada, em seis etapas: **Identificação, Mercado, Marketing, Operacional, Financeiro e Relatório**. Cada tela salva sozinha, os cálculos são refeitos a cada edição e o relatório fica pronto para imprimir ou salvar em PDF.

O motor financeiro reproduz a planilha **ao centavo**, validado contra valores recalculados pelo próprio Excel. As diferenças intencionais, como a tabela do Simples por ano, estão documentadas em [`docs/calculos.md`](docs/calculos.md).

### Protótipo navegável

O app evolui para a **Jornada Hard**, que acompanha a startup da ideia ao DemoDay com o guia Ivo Criativo. O [protótipo](https://ayslans.github.io/criarce-plano-de-negocios/) antecipa esse percurso no GitHub Pages, sem servidor. A entrada oferece quatro usuários de teste, sem e-mail nem senha:

| Usuário de teste | Papel | O que mostra |
| --- | --- | --- |
| Marina Lopes, da Horta Viva | Empreendedora | Primeiro acesso: boas-vindas, trilha, mapa e primeiro documento |
| Caio Torres, da Maré Clara | Empreendedor | Jornada em andamento, com parecer, prazo e novo envio, e equipe formada com Bruna Reis |
| Helena Prado | Mentora | Leitura dos documentos enviados, registro do parecer, startups que acompanha e Lista de Compras |
| Rafael Nunes | Equipe do CriarCE | Administração: convites de mentores e vínculos com as startups |

Pessoas e startups são fictícias, e o que se preenche fica só no navegador de quem visita. Use apenas dados fictícios. A ação "Recomeçar" restaura os dados iniciais. O site é atualizado a cada mudança na `main`.

<details>
  <summary>Ver as telas uma a uma</summary>
  <br />
  <table>
    <tr>
      <td align="center" width="50%"><img src="docs/imagens/prototipo/01-entrada.webp" alt="Entrada com os usuários de teste e as startups do portfólio" /><br />Entrada</td>
      <td align="center" width="50%"><img src="docs/imagens/prototipo/02-boas-vindas.webp" alt="Ivo Criativo acenando ao lado do formulário de boas-vindas" /><br />Boas-vindas</td>
    </tr>
    <tr>
      <td align="center"><img src="docs/imagens/prototipo/03-trilha.webp" alt="Escolha entre as trilhas Ideação e Desenvolvimento e Operação e Tração" /><br />Escolha da trilha</td>
      <td align="center"><img src="docs/imagens/prototipo/04-mapa.webp" alt="Mapa com as fases da jornada em cartões numerados" /><br />Mapa das fases</td>
    </tr>
    <tr>
      <td align="center"><img src="docs/imagens/prototipo/05-documentos.webp" alt="Lista de documentos da startup, cada um com a sua situação" /><br />Meus documentos</td>
      <td align="center"><img src="docs/imagens/prototipo/06-preenchimento.webp" alt="Seção de documento com um exemplo de sugestão da IA para revisar e aplicar" /><br />Preenchimento com sugestão da IA</td>
    </tr>
    <tr>
      <td align="center"><img src="docs/imagens/prototipo/07-indicadores.webp" alt="Demonstrativo de resultados e indicadores de viabilidade do Plano de Negócios" /><br />Indicadores do Plano de Negócios</td>
      <td align="center"><img src="docs/imagens/prototipo/08-parecer.webp" alt="Parecer da mentoria com orientação e prazo para os ajustes" /><br />Parecer da mentoria</td>
    </tr>
    <tr>
      <td align="center"><img src="docs/imagens/prototipo/09-avaliacao.webp" alt="Documento da startup ao lado do formulário de avaliação da mentora" /><br />Avaliação da mentora</td>
      <td align="center"><img src="docs/imagens/entrada.png" alt="Entrada do app com servidor, com o login e as startups do portfólio" /><br />Login do app com servidor</td>
    </tr>
  </table>
</details>

### Funcionalidades

As funcionalidades abaixo são as do app com servidor.

| Área | O que oferece |
| --- | --- |
| Entrada | Login com Google, com e-mail e senha ou com código por e-mail, ao lado das startups do portfólio [criarce.info](https://criarce.info) |
| Jornada | Boas-vindas com o Ivo Criativo, escolha da trilha, mapa das 11 fases, com o próximo passo e os selos conquistados, e Meus documentos, com o Plano de Negócios, o Documento de Requisitos, o Levantamento Técnico e a Lista de Compras |
| Equipe | Convite de colegas por e-mail, edição dos mesmos documentos ao mesmo tempo e escolha da pessoa quando dois textos disputam uma seção |
| Mentoria | Entrada própria do mentor, com as startups que ele acompanha e a situação dos documentos de cada uma, e o parecer sobre a versão enviada |
| Lista de Compras | Itens informados pelo mentor, com até três ofertas pesquisadas por IA no Google Shopping (opcional), histórico de cada alteração e envio à startup |
| Administração | Convites de mentores, acessos e vínculos com as startups, para a equipe do CriarCE |
| Bloco estratégico | Sumário, mercado, clientes, fornecedores, concorrentes, matriz FOFA, marketing e operação |
| Bloco financeiro | Investimentos, faturamento, mão de obra, custos, tributos (MEI, Simples, Presumido e Real), financiamento e projeção de 5 anos |
| Indicadores | DRE expansível, ponto de equilíbrio, payback, TIR, VPL, cenários e parâmetros editáveis |
| Assistente de IA | Sugestões de texto por seção, com autorização, revisão e aceite de quem escreve (opcional) |
| Envio e parecer | Envio dos três documentos ao mentor, com a edição pausada durante a avaliação, parecer com orientação e prazo, e reabertura de um documento aceito |
| Relatório | Versão para impressão, com a lista do que falta preencher |
| Experiência | Salvamento automático, orientação (i) em cada seção, tema claro e escuro, layout para celular, tablet e computador |
| Privacidade | Documentos, lista, perfil e trilha cifrados no banco, com cada pessoa vendo só os seus e os da sua equipe. O mentor vinculado lê só a versão enviada para avaliação |

### Tecnologias

<table>
  <tr><th align="left" colspan="4">Interface</th></tr>
  <tr>
    <td align="center" width="400"><a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js" /></a></td>
    <td align="center" width="400"><a href="https://react.dev/"><img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&amp;logo=react&amp;logoColor=61DAFB" alt="React" /></a></td>
    <td align="center" width="400"><a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" /></a></td>
    <td align="center" width="400"><a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS_4-0B1120?style=for-the-badge&amp;logo=tailwindcss&amp;logoColor=06B6D4" alt="Tailwind CSS" /></a></td>
  </tr>
  <tr><th align="left" colspan="4">API e dados</th></tr>
  <tr>
    <td align="center" width="400"><a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&amp;logo=fastapi&amp;logoColor=white" alt="FastAPI" /></a></td>
    <td align="center" width="400"><a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python_3.12-3776AB?style=for-the-badge&amp;logo=python&amp;logoColor=white" alt="Python" /></a></td>
    <td align="center" width="400"><a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic_2-E92063?style=for-the-badge&amp;logo=pydantic&amp;logoColor=white" alt="Pydantic" /></a></td>
    <td align="center" width="400"><a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL_17-4169E1?style=for-the-badge&amp;logo=postgresql&amp;logoColor=white" alt="PostgreSQL" /></a></td>
  </tr>
  <tr><th align="left" colspan="4">Infraestrutura e testes</th></tr>
  <tr>
    <td align="center" width="400"><a href="https://www.docker.com/"><img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&amp;logo=docker&amp;logoColor=white" alt="Docker" /></a></td>
    <td align="center" width="400"><a href="https://nginx.org/"><img src="https://img.shields.io/badge/Nginx-009639?style=for-the-badge&amp;logo=nginx&amp;logoColor=white" alt="Nginx" /></a></td>
    <td align="center" width="400"><a href="https://vitest.dev/"><img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&amp;logo=vitest&amp;logoColor=white" alt="Vitest" /></a></td>
    <td align="center" width="400"><a href="https://docs.pytest.org/"><img src="https://img.shields.io/badge/Pytest-0A9EDC?style=for-the-badge&amp;logo=pytest&amp;logoColor=white" alt="Pytest" /></a></td>
  </tr>
</table>

A interface usa ainda shadcn/ui sobre Base UI, Zustand, TanStack Query, React Hook Form, Zod e Recharts. A API acessa o banco com asyncpg.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Design system

O design system da Jornada Hard é a proposta aprovada do produto. Toda decisão de desenvolvimento parte dele, e uma funcionalidade nova entra primeiro nestes documentos e depois no código.

| Documento | O que responde |
| --- | --- |
| [Guia](docs/design-system/README.md) | Voz, cores, situações dos documentos, regras do Ivo Criativo e acessibilidade |
| [Blueprint](docs/design-system/01-blueprint.md) | O percurso da startup, do mentor e do CriarCE, etapa por etapa, e quando cada parte chega |
| [Histórias de usuário](docs/design-system/02-historias-de-usuario.md) | 22 histórias, com critérios de aceitação numerados e decisões em aberto |
| [Levantamento de requisitos](docs/design-system/03-levantamento-de-requisitos.md) | 18 funcionalidades, 102 requisitos funcionais e 15 não funcionais, ligados às histórias |
| [Componentes](docs/design-system/components/) | 25 componentes e telas, com regras de uso e prévia em HTML |
| [Tokens](docs/design-system/tokens.json) | Cores, tipografia, espaços, raios e movimento, também em [CSS](docs/design-system/tokens.css) |
| [Especificação](docs/superpowers/specs/2026-12-24-jornada-hard-design.md) | Escopo das entregas, abordagens consideradas e limites do protótipo |

As prévias abrem no navegador depois de clonar o repositório, sem instalar nada.

**Onde a proposta está hoje.** O app com servidor traz as quatro primeiras entregas: boas-vindas, trilha, mapa das fases e Meus documentos, com o Plano de Negócios; depois equipes, acesso do mentor e administração do CriarCE; o envio, o parecer da mentoria e o avanço pelas fases, com selos; e agora o Documento de Requisitos, o Levantamento Técnico, a Lista de Compras e a dica do Ivo no preenchimento. As páginas da [fase 10](docs/fases/fase-10-jornada-hard.md), da [fase 11](docs/fases/fase-11-equipes-e-mentores.md), da [fase 12](docs/fases/fase-12-envio-parecer-e-avanco.md) e da [fase 13](docs/fases/fase-13-documentos-e-lista-de-compras.md) registram o que foi verificado. As perguntas por trilha e o plano no novo desenho chegam nas próximas entregas, na ordem descrita no [blueprint](docs/design-system/01-blueprint.md#quando-cada-parte-chega).

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Arquitetura

São dois processos: a interface em Next.js, organizada por funcionalidade, e a API em FastAPI, a única com acesso ao banco, ao login e às chaves. O motor de cálculo é TypeScript puro, roda no navegador e é a única fonte dos números exibidos.

```mermaid
flowchart LR
  subgraph Navegador
    UI["Telas"] <--> Store["Plano em edição"]
    Store <--> Motor["Motor de cálculo<br/>src/engine"]
  end
  Navegador --> Nginx["Nginx<br/>balanceamento"]
  Nginx -->|"demais endereços"| Web["Next.js<br/>2 réplicas"]
  Nginx -->|"/api e /auth"| API["FastAPI<br/>3 réplicas"]
  API --> Banco[("PostgreSQL<br/>planos e jornada cifrados")]
  API <--> Externos["Google e Resend<br/>login e convites"]
  API <-->|"com autorização"| IA["OpenAI<br/>sugestões"]
  API --> Base[("PostgreSQL<br/>materiais do CriarCE")]
  Carga["MinIO e Airflow<br/>carga de documentos"] --> Base
```

- **Preenchimento.** Cada edição atualiza o plano no navegador, refaz os cálculos e grava só a seção alterada.
- **Sessão e Bearer.** A interface troca o cookie de sessão por um Bearer de 10 minutos. As rotas de planos e da jornada aceitam apenas o Bearer, conferido com a sessão a cada pedido: sair vale na hora.
- **Validação nas duas pontas.** O Zod valida os formulários, e o Pydantic, os pedidos à API. No plano de negócios, o CI confere que os dois aceitam e recusam o mesmo.
- **Gravação segura.** Conteúdo, versão, histórico e auditoria são gravados na mesma transação, e reenviar um pedido não duplica nada.
- **Isolamento por conta.** O PostgreSQL só mostra à API as linhas da conta que fez o pedido, a da pessoa ou a da equipe, por RLS.
- **IA à parte dos planos.** Os materiais ficam em outro banco, com papéis que não leem planos nem usuários. A API só envia à OpenAI os campos de uma lista de permissão, com os dados pessoais ocultados.

A organização das pastas está em [Estrutura do código](CONTRIBUTING.md#estrutura-do-código).

### API

Todos os endpoints são da FastAPI, em `backend/src/criarce/`. Na stack Docker, o Nginx os serve em `http://localhost:8080`; com `npm run dev`, o Next.js os encaminha a partir de `http://localhost:3000`.

| Endpoint | Para que serve | Acesso |
| --- | --- | --- |
| `GET /api/health` | Saúde da API e nome da réplica que respondeu | Público |
| `GET /api/entrada` | Startups da vitrine e se o login por e-mail está ativo | Público |
| `GET /api/conta` | Saber o tipo da conta, o nome e se o acesso está ativo | Bearer |
| `POST /api/convites/consultar` | Saber o que o aceite de um convite faz, com `{ "token": "..." }`. O de equipe traz a startup, os documentos que passam a ser dela e os tipos que ela já tem, cujo documento fica guardado na conta da pessoa | Bearer |
| `POST /api/convites/aceitar` | Aceitar o convite, com `{ "token": "...", "nome": "..." }`. O nome é obrigatório para mentor | Bearer, com o e-mail convidado |
| `GET /api/administracao/convites` | Listar os convites de mentor e saber se o envio de e-mails está configurado | Bearer da equipe do CriarCE |
| `POST /api/administracao/convites` | Convidar um mentor, com `{ "email": "..." }` | Bearer da equipe do CriarCE |
| `POST /api/administracao/convites/{convite_id}/reenviar` | Enviar um link novo, que invalida o anterior | Bearer da equipe do CriarCE |
| `POST /api/administracao/convites/{convite_id}/cancelar` | Cancelar o convite | Bearer da equipe do CriarCE |
| `GET /api/administracao/mentores` | Listar os mentores, com e sem acesso, e quantas startups cada um acompanha | Bearer da equipe do CriarCE |
| `POST /api/administracao/mentores/{mentor_id}/encerrar` | Encerrar o acesso: as sessões, os vínculos e o convite em aberto terminam juntos | Bearer da equipe do CriarCE |
| `GET /api/administracao/startups` | Listar as startups com equipe, o número de pessoas, o mentor atual e as fases que o CriarCE registra | Bearer da equipe do CriarCE |
| `POST /api/administracao/startups/{startup_id}/fases/{fase}/concluir` | Registrar a conclusão de uma fase sem documento. Repetir não muda nada | Bearer da equipe do CriarCE |
| `POST /api/administracao/startups/{startup_id}/fases/{fase}/desfazer` | Desfazer a conclusão. O registro anterior permanece | Bearer da equipe do CriarCE |
| `POST /api/administracao/vinculos` | Vincular um mentor a uma startup, com `{ "mentorId": "...", "equipeId": "..." }`. Repetir devolve o mesmo vínculo | Bearer da equipe do CriarCE |
| `POST /api/administracao/vinculos/{vinculo_id}/encerrar` | Encerrar o vínculo | Bearer da equipe do CriarCE |
| `GET /api/mentor/startups` | Listar as startups que o mentor acompanha, com a situação dos três documentos, a data do envio e o prazo de cada um, sem título nem conteúdo, e a data do último envio da lista de compras | Bearer de mentor |
| `GET /api/mentor/startups/{startup_id}` | Ler uma dessas startups. Sem vínculo ativo, a resposta é 403, exista ou não a startup | Bearer de mentor com vínculo ativo |
| `GET /api/mentor/startups/{startup_id}/documentos/{tipo}` | Ler os pareceres e, em avaliação ou aceito, a versão enviada: o plano, ou `{ "secoes", "atualizadoEm" }` nos outros dois | Bearer de mentor com vínculo ativo |
| `POST /api/mentor/startups/{startup_id}/documentos/{tipo}/pareceres` | Registrar o parecer, com `{ "resultado": "aceito" ou "ajustes", "orientacao": "...", "prazo": "AAAA-MM-DD", "envioId": "...", "parecerVisto": "..." }`. O prazo vale só para os ajustes | Bearer de mentor com vínculo ativo e `Idempotency-Key` |
| `GET /api/mentor/startups/{startup_id}/lista` | Ler a versão atual da lista de compras da startup, com as ofertas de cada item e a data do último envio | Bearer de mentor com vínculo ativo |
| `PUT /api/mentor/startups/{startup_id}/lista` | Gravar os itens, com `{ "versao": 3, "itens": [{ "id", "item", "quantidade", "especificacoes", "referencia", "retiradas" }] }`. `versao` é a lida, ou nula na primeira gravação, e `retiradas` traz os links das ofertas a retirar. Ofertas e preços enviados pela tela são recusados | Bearer de mentor com vínculo ativo e `Idempotency-Key` |
| `POST /api/mentor/startups/{startup_id}/lista/envios` | Enviar à startup a versão lida, com `{ "versao": 3 }` | Bearer de mentor com vínculo ativo e `Idempotency-Key` |
| `POST /api/mentor/startups/{startup_id}/lista/itens/{item_id}/precos` | Pesquisar os preços de um item, em até 55 segundos, e ler a lista com as ofertas. Só existe com as chaves da OpenAI e do Serper, e vale para até 60 itens por hora | Bearer de mentor com vínculo ativo, autorização e `Idempotency-Key` |
| `GET /api/mentor/startups/{startup_id}/lista/historico` | Ler as alterações, da mais nova à mais antiga, em páginas de 20. A próxima vem com `?antes=`, o valor de `proxima` | Bearer de mentor com vínculo ativo |
| `GET /api/plans` | Listar os planos da conta | Bearer |
| `POST /api/plans` | Criar um plano, com `{ "nome": "..." }`. Devolve `Plano-Versao` | Bearer e `Idempotency-Key` |
| `GET /api/plans/{plano_id}` | Abrir um plano. Devolve `Plano-Versao` | Bearer |
| `PATCH /api/plans/{plano_id}/sections/{secao}` | Gravar uma seção do plano, a partir da versão em `Plano-Base`. Devolve `Plano-Versao` | Bearer e `Idempotency-Key` |
| `GET /api/documentos` | Saber a situação de cada documento que a startup escreve, o prazo, quem acompanha a startup, o que falta para o envio, a situação da lista de compras e se há aviso por e-mail | Bearer |
| `GET /api/documentos/lista` | Ler as listas de compras que o mentor enviou, da mais nova à mais antiga | Bearer |
| `GET /api/documentos/{tipo}` | Ler as seções e a versão do Documento de Requisitos (`requisitos`) ou do Levantamento Técnico (`levantamento`) | Bearer |
| `PATCH /api/documentos/{tipo}/secoes/{secao}` | Gravar uma seção, com `{ "texto": "...", "base": "..." }`. `base` é a versão lida, ou nula se o documento ainda não existia | Bearer e `Idempotency-Key` |
| `POST /api/documentos/{tipo}/envio` | Enviar um dos três documentos ao mentor, com `{ "versao": "..." }`, a versão lida. O plano leva também `planoId`, e a sua versão vem em `Plano-Versao`. A edição fica pausada até o parecer | Bearer da representante e `Idempotency-Key` |
| `GET /api/documentos/{tipo}/pareceres` | Ler os pareceres do mentor, do mais novo ao mais antigo | Bearer |
| `GET /api/jornada` | Ler o perfil e a trilha da conta, com o nome sugerido pela conta Google e, para quem está em uma equipe, a startup, a cidade e a trilha dela | Bearer |
| `GET /api/jornada/avanco` | Ler as 11 fases, com a data e o selo das concluídas, e o próximo passo: `{ "tipo", "fase", "documento", "prazo" }`. `fase` é nula no Levantamento Técnico | Bearer |
| `PUT /api/jornada` | Gravar o perfil e a trilha, substituindo os anteriores | Bearer |
| `GET /api/equipe` | Ler a equipe, as pessoas e os documentos dela. Para quem não tem equipe, os documentos que iriam para uma | Bearer |
| `POST /api/equipe` | Criar a equipe e levar os documentos da pessoa para ela. Quem já tem equipe recebe a mesma | Bearer |
| `POST /api/equipe/convites` | Convidar um colega, com `{ "email": "..." }`, até dez convites pendentes e vinte envios por hora em cada equipe | Bearer da representante |
| `POST /api/equipe/convites/{convite_id}/reenviar` | Enviar um link novo, que invalida o anterior e conta nos vinte envios por hora | Bearer da representante |
| `POST /api/equipe/convites/{convite_id}/cancelar` | Cancelar o convite | Bearer da representante |
| `POST /api/equipe/pessoas/{participacao_id}/encerrar` | Encerrar a participação de um colega, que volta aos documentos que trouxe | Bearer da representante |
| `POST /api/equipe/pessoas/{participacao_id}/representar` | Passar a representação a um colega | Bearer da representante |
| `POST /api/equipe/sair` | Sair da equipe, com `{ "equipe": "..." }`, e voltar aos próprios documentos. Se não for a equipe atual, nada muda | Bearer de integrante |
| `POST /api/equipe/desfazer` | Encerrar a equipe, com `{ "equipe": "..." }`, e receber os documentos no estado mais recente. Se não for a equipe atual, nada muda | Bearer da representante sem colegas |
| `GET /api/assistente` | Saber se o assistente de IA, que para o mentor é a pesquisa de preços, está disponível e autorizado pela pessoa | Bearer |
| `POST /api/assistente` | Autorizar o uso da IA, com `{ "versao": 2 }`, a versão do texto de consentimento | Bearer |
| `DELETE /api/assistente` | Retirar a autorização | Bearer |
| `POST /api/plans/{plano_id}/sugestoes` | Pedir sugestões de texto para uma seção do plano, até 20 por hora, somadas às dos documentos | Bearer e autorização |
| `POST /api/documentos/{tipo}/sugestoes` | Pedir uma sugestão para uma seção do Documento de Requisitos ou do Levantamento Técnico, com `{ "secao": "...", "texto": "..." }` | Bearer e autorização |
| `GET /auth/google` | Iniciar o login com Google | Público |
| `GET /auth/google/callback` | Receber o retorno do Google e abrir a sessão | Só o Google |
| `POST /auth/email` | Enviar o código de login por e-mail | `Origin` do app |
| `POST /auth/email/verificar` | Conferir o código, abrir a sessão e, se enviada, gravar a senha | `Origin` do app |
| `POST /auth/senha` | Entrar com e-mail e senha | `Origin` do app |
| `POST /auth/token` | Trocar o cookie de sessão por um Bearer de 10 minutos | Cookie de sessão e `Origin` do app |
| `POST /auth/logout` | Encerrar a sessão | Cookie de sessão e `Origin` do app |

As três rotas de login por e-mail respondem 404 sem `RESEND_API_KEY`, e as de enviar convite, 409. A `Idempotency-Key` tem de 16 a 128 caracteres, e reenviar a mesma chave com o mesmo conteúdo não duplica a gravação.

**Edição simultânea.** Colegas de equipe editam o mesmo plano, e cada gravação de seção informa em que versão o texto se baseou:

| Cabeçalho | Onde | Valor |
| --- | --- | --- |
| `Plano-Versao` | Resposta ao criar, abrir e gravar | Identificador do documento e número da versão do texto devolvido, separados por ponto |
| `Plano-Base` | Pedido de gravação de seção | A `Plano-Versao` em que o texto daquela seção se baseou. Sem ele, a gravação recebe `secao_alterada`, ou `fora_da_equipe`, se a pessoa já saiu de uma equipe |
| `Plano-Pendentes` | Pedido de gravação de seção, opcional | Até 20 `Idempotency-Key`, separadas por vírgula, das gravações dessa seção ainda sem resposta |

Um cabeçalho malformado recebe 400. Cinco recusas respondem 409 com `motivo`, sem gravar nada e sem ocupar a `Idempotency-Key`:

- `secao_alterada`: a seção mudou depois daquela versão. Mudanças em outras seções não impedem a gravação.
- `documento_em_avaliacao` e `documento_aceito`: o plano está com o mentor ou já foi aceito, e a edição fica pausada para toda a equipe.
- `outro_documento`: a versão não é deste plano, nem do original que a pessoa trouxe para a equipe. A recusa vale mesmo com o texto igual.
- `fora_da_equipe`: a pessoa não participa mais da equipe em que o texto foi aberto, ou já saiu de uma equipe e não enviou `Plano-Base`. Uma chave usada naquela equipe tem a mesma resposta, também em `Plano-Pendentes`.

**Documentação interativa.** Com `npm run dev:api`, o Swagger abre em `http://127.0.0.1:8000/docs`, e o esquema OpenAPI, em `/openapi.json`. Os dois ficam desligados nos containers. O "Try it out" grava no banco definido em `DATABASE_URL`.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Primeiros passos

Há duas formas de rodar o projeto: em desenvolvimento, com a interface e a API em terminais separados, ou com a stack completa em containers.

### Requisitos

- Node 26 e npm 12
- [uv](https://docs.astral.sh/uv/), que instala o Python 3.12 sozinho
- Docker com Compose, para o PostgreSQL 17 com pgvector e para a stack em containers

### Instalação

O app tem dois processos: a interface (Next.js) e a API (FastAPI, em `backend/`). **O `npm run dev` sozinho não basta:** sem a API, a tela de entrada abre, mas o login e os planos não respondem.

Prepare uma vez:

```powershell
npm install
docker compose up -d postgres
$env:DATABASE_URL = "postgres://criarce:criarce@localhost:5432/criarce"
npm run db:migrar
Add-Content .env.local "`nAUTH_DESATIVADA=1`nDATABASE_URL=postgres://criarce_app@localhost:5432/criarce"
```

Se o Windows recusar o ambiente Python por causa do caminho longo da pasta, veja [como usar um caminho curto](docs/operacao.md#banco-de-dados), no guia de operação. Com o Docker só no WSL, rode a linha do `docker` nele. Se a stack de containers já rodou nesta máquina, [copie antes as chaves dela](docs/operacao.md#containers): o banco é o mesmo.

Depois, em dois terminais novos, para que a `DATABASE_URL` do superusuário não valha neles:

```powershell
npm run dev:api
```

```powershell
npm run dev
```

O app abre em `http://localhost:3000`, na tela de entrada, e o Next.js encaminha `/api` e `/auth` para a API, em `http://127.0.0.1:8000`. Com `AUTH_DESATIVADA=1`, o botão "Entrar com Google" leva direto à jornada, sem conta. Sem essa linha, a API só inicia com as variáveis do [login](docs/operacao.md#login-com-google) definidas. Ela vale só para desenvolvimento: em produção (`npm run start` e containers) a API e o Next.js se recusam a iniciar com ela.

**Onde ficam os dados.** No PostgreSQL, com os planos, o perfil e a trilha cifrados. Os arquivos JSON de `data/plans`, usados por versões anteriores sem banco, entram nele com o comando de [importação](docs/operacao.md#banco-de-dados).

### Stack em containers

No Linux ou no WSL, crie o `.env` a partir do modelo:

```bash
cp -n .env.example .env
```

Preencha nele `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `SESSION_SECRET` ([como obter](docs/operacao.md#login-com-google)). Depois suba a stack e confira se ela responde:

```bash
docker compose up -d --build --wait
bash scripts/smoke-stack.sh
```

O app abre em `http://localhost:8080`, e o pgAdmin, em `http://localhost:5050`. Antes de atualizar uma stack com dados, faça o backup do banco e das chaves: **sem a chave mestra, os planos, o perfil e a trilha ficam ilegíveis**. O passo a passo está em [Containers](docs/operacao.md#containers).

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Como usar

1. Entre com a conta Google, com e-mail e senha ou com o código recebido por e-mail.
2. No primeiro acesso, preencha as boas-vindas e escolha a trilha. O mapa mostra as 11 fases e o que preencher no plano em cada uma.
3. Em "Meus documentos", crie um plano e preencha as seis etapas, na ordem que preferir. O botão (i) de cada seção explica a finalidade e como responder.
4. Se quiser um ponto de partida, use "Sugerir com IA" nas seções de texto, revise e aplique o que servir.
5. Acompanhe os indicadores do bloco financeiro, que mudam a cada edição.
6. Abra o relatório, veja o que falta preencher e imprima ou salve em PDF.

As boas-vindas podem ficar para depois: o link "Ver meus documentos" leva direto aos planos.

**Em equipe.** No mapa, abra "Equipe", crie a equipe e convide os colegas por e-mail. Quem aceita passa a ver e editar a mesma jornada e os mesmos documentos. Mentores entram pelo convite do CriarCE, e quem administra é definido [por comando](docs/operacao.md#administrador-do-criarce).

**Plano de exemplo.** Com os dois processos de desenvolvimento rodando, este comando cria um plano fictício completo:

```powershell
node scripts/criar-plano-exemplo.mjs
```

Com o login ativo, defina antes `CRIARCE_SESSAO` com o valor do cookie `criarce_sessao` do navegador, e o plano fica na sua conta.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Preenchimento assistido por IA

O botão "Sugerir com IA" aparece em 16 seções do Plano de Negócios, de sumário, mercado, FOFA, marketing e operação, e em todas as seções do Documento de Requisitos e do Levantamento Técnico. Ele propõe um texto para cada campo, a partir do que a pessoa já escreveu e dos materiais do CriarCE. Capa, preço, fornecedores, concorrentes e financeiro continuam manuais. Os três documentos partem do Resumo do negócio, escrito no plano.

1. **Autorização.** No primeiro uso, a pessoa lê o que será enviado e decide. Sem o aceite, nada é enviado à OpenAI, e ele pode ser retirado a qualquer momento.
2. **Revisão.** Cada proposta pode ser editada. Campo já preenchido vem desmarcado, com o texto atual à vista.
3. **Aplicação.** Só o que estiver marcado vai para o documento. Na FOFA, os itens são acrescentados à lista.

| | O que acontece com os dados |
| --- | --- |
| Enviado à OpenAI | Resumo do negócio, setor e textos dos campos atendidos da seção |
| Ocultado antes do envio | E-mails, telefones, CPF, CNPJ e valores em reais |
| Não enviado | Capa, com o nome da empresa e os empreendedores, valores financeiros, e-mail da conta, perfil, trilha, as demais seções e os outros documentos |
| Registrado pelo app | Conta, seção e horário de cada pedido, sem o conteúdo |

**Como ativar.** O recurso é opcional: sem `OPENAI_API_KEY`, o botão não aparece, e o restante do app funciona igual. As variáveis, a base de materiais e a carga de documentos estão em [Sugestões de IA](docs/operacao.md#sugestões-de-ia).

**Pesquisa de preços.** Na Lista de Compras, o mentor autoriza a pesquisa, e a IA prepara a busca e escolhe as ofertas entre os resultados do Google Shopping, trazidos pelo [Serper](https://serper.dev). O item, as especificações e o modelo ou link vão à OpenAI, com os mesmos dados ocultados. O Serper recebe só as frases de busca e, de cada oferta escolhida, o nome do produto e da loja. Nome da startup, do mentor, quantidade e preços não são enviados, e loja, preço e link são sempre os da fonte. As chaves, o custo e o teste estão em [Sugestões de IA](docs/operacao.md#sugestões-de-ia).

**Custo.** Cada pedido é cobrado na conta da OpenAI. No teste com o modelo padrão, `gpt-4o-mini`, uma seção usou em média cerca de 830 tokens de entrada e 310 de saída. Cada conta faz até 20 pedidos por hora.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Roteiro

- [x] Fundação, design system e modelagem do domínio
- [x] Telas do bloco estratégico, telas financeiras e indicadores
- [x] Relatório para impressão, com a lista do que falta preencher
- [x] Login com Google e com e-mail, com planos cifrados por conta
- [x] API em FastAPI com Bearer e stack em containers
- [x] Preenchimento assistido por IA, com materiais do CriarCE, autorização e revisão
- [x] Design system da Jornada Hard e protótipo navegável, com usuários de teste
- [x] Primeira entrega da Jornada Hard no app com servidor: boas-vindas, trilha, mapa e Meus documentos ([fase 10](docs/fases/fase-10-jornada-hard.md))
- [x] Segunda entrega da Jornada Hard: equipes, acesso do mentor e administração do CriarCE ([fase 11](docs/fases/fase-11-equipes-e-mentores.md))
- [x] Terceira entrega da Jornada Hard: envio, parecer da mentoria, avanço e selos ([fase 12](docs/fases/fase-12-envio-parecer-e-avanco.md))
- [x] Quarta entrega da Jornada Hard: Documento de Requisitos, Levantamento Técnico, Lista de Compras e dica do Ivo ([fase 13](docs/fases/fase-13-documentos-e-lista-de-compras.md))
- [ ] Demais [entregas](docs/design-system/01-blueprint.md#quando-cada-parte-chega) da Jornada Hard: perguntas por trilha e plano no novo desenho
- [ ] Retenção de versões e troca da chave mestra ([#46](https://github.com/ayslans/criarce-plano-de-negocios/issues/46), [#47](https://github.com/ayslans/criarce-plano-de-negocios/issues/47), [#48](https://github.com/ayslans/criarce-plano-de-negocios/issues/48), [#49](https://github.com/ayslans/criarce-plano-de-negocios/issues/49))
- [ ] Refinamento do Simples Nacional e do Fator R ([#78](https://github.com/ayslans/criarce-plano-de-negocios/issues/78), [#79](https://github.com/ayslans/criarce-plano-de-negocios/issues/79), [#80](https://github.com/ayslans/criarce-plano-de-negocios/issues/80), [#81](https://github.com/ayslans/criarce-plano-de-negocios/issues/81))
- [ ] Revisão de acessibilidade, responsividade e desempenho ([#41](https://github.com/ayslans/criarce-plano-de-negocios/issues/41))

A lista completa está nas [issues abertas][issues-url].

### Limitações conhecidas

- **Aviso ao mentor:** ele encontra os documentos recebidos em Avaliações, e ainda não há e-mail que o avise. A equipe da startup recebe um e-mail por parecer e por lista enviada, com o [envio configurado](docs/operacao.md#login-com-e-mail).
- **Volta à mesma equipe:** quem sai e entra de novo leva outra vez o plano que tinha guardado, e a equipe vê dois planos com o mesmo nome.
- **Versões sem prazo de retenção:** no banco, cada salvamento automático grava uma versão completa e cifrada do plano, e nenhuma é apagada. O banco cresce com o uso.
- **Chave mestra sem troca:** ainda não há comando para substituí-la. Proteja o arquivo e o backup dele.
- **Senha do `criarce_app` em extensões:** o `db:migrar` a mantém fora do log do PostgreSQL, mas `pg_stat_statements` ou `pgaudit`, se ativadas, podem registrá-la.
- **Sugestões de IA podem errar:** algarismos que a pessoa não informou viram `[complete aqui]`, mas a IA ainda pode escrever números por extenso ou afirmar algo que a empresa não tem ou não fez. A tela pede a conferência antes de aplicar.
- **Nomes em texto livre:** o app não reconhece nomes de pessoas ou da empresa para ocultá-los da OpenAI. O aviso de autorização pede que nomes de pessoas não sejam escritos nesses campos.
- **Legislação da planilha:** regras tributárias desatualizadas são mantidas por fidelidade e listadas em `docs/calculos.md`.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [`docs/operacao.md`](docs/operacao.md) | Login, banco de dados, containers, sugestões de IA, backup e restauração |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Comandos, estrutura do código, motor de cálculo, design system e boas práticas |
| [`docs/fases/`](docs/fases/README.md) | Especificação de cada fase, com escopo e critérios de conclusão |
| [`docs/calculos.md`](docs/calculos.md) | Cada fórmula do motor, com id e célula de origem |
| [`docs/troca-backend.md`](docs/troca-backend.md) | Roteiro de troca do backend para a FastAPI e de volta |
| [`docs/design-system/`](docs/design-system/README.md) | Proposta do produto, detalhada em [Design system](#design-system) |
| [`docs/tokens.json`](docs/tokens.json) | Tokens de cor, tipografia e movimento do app com servidor |
| [`docs/guia-desenvolvimento.md`](docs/guia-desenvolvimento.md) | Guia que orientou a construção do app |
| [`docs/superpowers/specs/`](docs/superpowers/specs/) e [`plans/`](docs/superpowers/plans/) | Documentos de design e planos de implementação |

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Contribuição

1. Crie uma branch a partir da `main` (`git checkout -b feat/minha-melhoria`).
2. Faça commits pequenos e descritivos, em português.
3. Rode os testes, o lint, a verificação de tipos e o build.
4. Envie a branch (`git push origin feat/minha-melhoria`).
5. Abra um pull request com o que mudou, por quê e como foi verificado.

A `main` é protegida, e o merge exige liberar a proteção. Os comandos e padrões estão em [Como contribuir](CONTRIBUTING.md).

O PR-Agent comenta a revisão de cada pull request, inclusive a cada novo commit, quando o secret `OPENAI_KEY` está cadastrado. Quem tem acesso ao repositório pode pedir outra com o comentário `/review`.

### Contribuidores

- [Ayslan Regino](https://github.com/ayslans)
- [Bryan S. Sousa](https://github.com/bryandefender)
- [Lucas-Leite](https://github.com/Lucas-Leite)

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Licença

O repositório é público e ainda não define uma licença. Para reutilizar o código em outro projeto, consulte antes os mantenedores.

As fotos e os nomes das startups do portfólio e as imagens do Ivo Criativo são usados com autorização.

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Contato

Dúvidas e sugestões: [issues do projeto][issues-url]

Projeto: [github.com/ayslans/criarce-plano-de-negocios](https://github.com/ayslans/criarce-plano-de-negocios)

Portfólio do programa: [criarce.info](https://criarce.info)

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

## Agradecimentos

- Governo do Ceará, Secitece e CriarCE
- Startups do portfólio, pelas fotos e histórias
- SEBRAE, pela planilha de plano de negócios que deu origem ao app
- [Best-README-Template](https://github.com/othneildrew/Best-README-Template), modelo deste documento

<p align="right">(<a href="#readme-top">voltar ao topo</a>)</p>

[contributors-shield]: https://img.shields.io/github/contributors/ayslans/criarce-plano-de-negocios.svg?style=for-the-badge&label=contribuidores
[contributors-url]: https://github.com/ayslans/criarce-plano-de-negocios/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/ayslans/criarce-plano-de-negocios.svg?style=for-the-badge
[forks-url]: https://github.com/ayslans/criarce-plano-de-negocios/network/members
[stars-shield]: https://img.shields.io/github/stars/ayslans/criarce-plano-de-negocios.svg?style=for-the-badge&label=estrelas
[stars-url]: https://github.com/ayslans/criarce-plano-de-negocios/stargazers
[issues-shield]: https://img.shields.io/github/issues/ayslans/criarce-plano-de-negocios.svg?style=for-the-badge
[issues-url]: https://github.com/ayslans/criarce-plano-de-negocios/issues
[ci-shield]: https://img.shields.io/github/actions/workflow/status/ayslans/criarce-plano-de-negocios/ci.yml?branch=main&style=for-the-badge&label=CI
[ci-url]: https://github.com/ayslans/criarce-plano-de-negocios/actions/workflows/ci.yml
