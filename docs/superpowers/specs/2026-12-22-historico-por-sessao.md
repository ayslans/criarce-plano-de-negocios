# Alterações dos planos associadas à sessão

**Pedido do usuário:** "as chaves não podem depender do .env, então a cada login, o banco salva o usuário do google como uuid e com um hash único. cada alteração dentro do ambiente 'Plano de negócios' fica associada ao hash. O banco fornece um hash por sessão, mas a persistência desse hash consulta o uuid do usuário, permite a recuperação de dados anteriores e associa um novo hash a continuidade do acesso."

Substitui a proposta anterior de selar o vínculo com HMAC e chave no `.env`.

## Requisitos

1. A pessoa que entra com o Google tem um UUID fixo (`users.id`), o mesmo em todos os logins.
2. Cada login cria um hash único de sessão, guardado no banco e ligado ao UUID. Nenhuma variável nova no `.env`.
3. Criar um plano ou salvar qualquer parte dele grava, na mesma transação, uma linha com o plano, a parte alterada, o hash da sessão e o horário.
4. O hash continua no banco depois de sair ou de a sessão expirar, mas deixa de dar acesso.
5. Um novo login recebe um hash novo, chega aos planos anteriores pelo UUID e registra as alterações seguintes com o hash novo.

## Leitura adotada

- **"Recuperação de dados anteriores"** é reencontrar, em um novo login, os planos das sessões passadas. O histórico registra quem, quando e qual parte mudou, não o conteúdo antigo: não dá para desfazer uma alteração por ele.
- O hash é o SHA-256 de um código aleatório de 256 bits que só existe no cookie da pessoa. O hash sozinho não permite entrar. É o app que o calcula, e o banco o guarda.

## Limites

- Sem chave fora do banco, o app não detecta uma troca de dono feita direto nele. O histórico ajuda a investigar, mas quem escreve no banco também pode alterá-lo.
- As chaves que já estão no `.env` (credencial do Google, `TOKEN_ENCRYPTION_KEY` e `SESSION_SECRET`) continuam lá. Guardá-las no banco que elas protegem anularia a proteção.
- Alterações feitas antes desta versão não têm registro.
