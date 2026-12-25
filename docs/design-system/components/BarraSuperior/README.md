Identifica o app no topo de todas as telas, com as quatro cores do logo. Evolui `src/components/layout/Topbar.tsx`.

- Fundo `grafite` nos dois temas, texto `branco` e fio de 3 px, metade `azul-logo` e metade `vermelho-logo`.
- A navegação tem duas opções: "Jornada", com o mapa das fases, e "Meus documentos", com tudo o que a startup preenche ou recebe.
- No acesso do mentor, a etiqueta "Mentor" acompanha a marca, e as opções são "Avaliações" e "Startups". "Startups" chega na entrega 2.
- No acesso do CriarCE, a etiqueta é "CriarCE", e a barra tem uma opção, "Administração". Chega na entrega 2.
- O logo fica à esquerda, com 64 px (a imagem tem margem transparente), seguido de "Jornada Hard".
- Nas boas-vindas e na trilha, o passo atual ocupa o lugar da navegação.
- No celular, a navegação e o passo atual passam para uma segunda linha. Quando há etiqueta, "Mentor" ou "CriarCE", o nome "Jornada Hard" aparece só para leitores de tela, para a barra caber em duas linhas.
- O controle de tema e "Sair" ficam à direita em todas as telas da jornada, inclusive nas boas-vindas e na trilha, para que a pessoa possa encerrar a sessão a qualquer momento.
- Nas telas do plano, a barra traz o logo, "Jornada Hard", a trilha de navegação e "Sair". O controle de tema fica no menu de etapas. No celular, o nome aparece só para leitores de tela, e o logo identifica o app.
- A página atual é indicada por sublinhado e peso, e não só por cor.
- Se "Sair" não conseguir salvar, a mensagem diz em qual plano: "Não foi possível salvar suas alterações em Plano da Marina. Você continua conectado."
