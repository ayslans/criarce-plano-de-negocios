O mentor monta a Lista de Compras de uma startup, em `/mentor/[startup]/lista`. Proposta para a entrega 4, no app com servidor e no protótipo navegável. Os exemplos são fictícios.

- Chega-se a ela pela TelaStartupsMentor, em "Montar lista" ou "Atualizar lista". A barra mantém "Startups" como página atual.
- Cada item tem "Item", "Quantidade", "Especificações" e "Link ou modelo". Os dois últimos são opcionais. A lista tem de 1 a 50 itens.
- A lista é salva quando a pessoa sai do campo. A situação do salvamento fica à vista, e uma falha mantém o que foi digitado.
- "Enviar lista" é a ação principal. A confirmação diz o nome da startup, quantos itens seguem e quantos estão sem preços.
- O Ivo não aparece na área do mentor.
- As faixas da prévia separam as situações e não fazem parte da tela.

**Pesquisa de preços**

- "Pesquisar preços com IA" percorre os itens que ainda não têm ofertas, um por vez. Durante a pesquisa, a ação passa a "Parar". Cada item também pode ser pesquisado sozinho.
- Cada item mostra até três ofertas, da mais barata à mais cara, com loja, produto anunciado, preço e link que abre em outra aba.
- O link leva à página do produto na loja, com o texto "Ver em" e o endereço. Quando essa página não é encontrada, leva à do produto no Google, e o texto é "Ver em google.com".
- O preço não inclui o frete, e o aviso junto das ofertas diz isso.
- Loja, produto e preço são só para leitura. A ação disponível é "Retirar".
- Mudar o item, as especificações ou o link retira as ofertas dele, com o aviso "As ofertas saíram porque o item mudou. Pesquise de novo quando quiser." Mudar a quantidade não afeta os preços.
- Antes da primeira pesquisa, a tela pede a autorização e diz o que é enviado. "Retirar autorização" fica no fim da tela depois do aceite.
- A pesquisa só aparece quando está configurada no servidor. No protótipo, as ofertas são fixas, com o aviso "Exemplo de pesquisa de preços".

| Situação | Texto |
|---|---|
| Em andamento | "Pesquisando preços deste item. Isso pode levar até um minuto." |
| Sem resultado | "Não encontramos preços para este item. Acrescente especificações ou um modelo e pesquise de novo." |
| Falha | "Não foi possível pesquisar agora. A lista não foi alterada." |
| Limite da hora | "Você chegou ao limite de pesquisas desta hora. Tente novamente mais tarde." |
| Item mudou durante a pesquisa | "O item mudou durante a pesquisa. Pesquise de novo." |
| Lista mudou em outra janela | "Esta lista mudou em outra janela. O seu texto está na tela e ainda não foi salvo.", com "Ver o texto salvo" e "Manter o meu" |

**Histórico de alterações**

- "Ver histórico" abre a relação, da mais nova à mais antiga, com o que mudou, o valor anterior, o novo, a autoria, a data e a hora.
- Inclui a mudança de preço entre duas pesquisas, as ofertas retiradas e os envios.
- É só para consulta: não há ação para voltar a uma versão.
