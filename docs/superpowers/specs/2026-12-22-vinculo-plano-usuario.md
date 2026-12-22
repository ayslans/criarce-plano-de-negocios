# Vínculo selado entre plano e usuário

**Pedido:** os planos de negócios devem ficar vinculados aos usuários por UUID único e hash.

**Papel do hash, escolhido pelo usuário:** selar o vínculo. O UUID do dono continua no plano e ganha um HMAC de plano + usuário, com chave secreta do servidor. Se alguém trocar o dono direto no banco, o app percebe e recusa o acesso.

## Requisitos

1. Cada plano tem id UUID próprio e guarda o UUID do dono (`planos.id` e `planos.usuario_id`, já existentes).
2. Cada plano com dono guarda `vinculo_hash = HMAC-SHA256(chave, "plano-usuario:v1:<plano>:<usuário>")`, em hexadecimal.
3. O app só lista, abre e altera um plano quando o dono é quem está na sessão e o hash confere. Hash ausente ou errado equivale a plano inexistente para quem pede, e fica registrado no log do servidor.
4. A chave é própria (`PLANO_VINCULO_KEY`), obrigatória com o login ativo, e nunca vai para o banco, o log ou o repositório.
5. Atribuir, selar de novo ou transferir um plano é feito por comando, não por SQL. Trocar o dono de um plano exige confirmação explícita no comando.
6. Planos com dono e sem hash (anteriores a esta mudança) não são selados automaticamente: selar às cegas validaria uma troca indevida. O comando os lista para conferência.

## O que o selo não cobre

- Quem escreve no banco ainda pode criar uma sessão em nome de outra pessoa ou alterar `oauth_accounts`. O selo protege a posse do plano, não o login.
- O conteúdo do plano não é assinado.
- Um par antigo e válido (dono e hash), copiado antes de uma transferência, volta a valer se for regravado.
- Trocar a `PLANO_VINCULO_KEY` invalida todos os selos, e cada plano precisa passar pelo comando.
