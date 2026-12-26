"""O teste da pesquisa de preços com as chaves reais, antes de a tela existir."""

import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from criarce.config import ler_ia
from criarce.erros import ErroOperacional
from criarce.ia.sugestoes import criar_cliente
from criarce.lista.pedido import Informado
from criarce.lista.pesquisa import pesquisar, preparar
from criarce.lista.serper import FalhaDaPesquisa

_PASTA = Path("data/teste-precos")
# Componentes comuns: nome, especificações e modelo.
_ITENS = (
    ("Sensor de umidade do solo", "Capacitivo, saída analógica, 3,3 V a 5 V", "v1.2"),
    ("Placa de desenvolvimento ESP32", "Wi-Fi e Bluetooth, 30 pinos, USB", "ESP32-WROOM-32"),
    ("Sensor de distância ultrassônico", "5 V, alcance de 2 cm a 4 m", "HC-SR04"),
    ("Módulo termopar tipo K", "Interface SPI, 3,3 V", "MAX31855KASA01"),
    ("Registrador de deslocamento", "8 bits, encapsulamento DIP-16", "74HC595N"),
    ("Diodo retificador", "1 A, 1000 V, pacote com 10 unidades", "1N4007"),
    ("Bateria de íon de lítio 18650", "3,7 V, recarregável, 2600 mAh", ""),
    ("Placa Raspberry Pi 4", "4 GB de memória", "Model B"),
    ("Filamento PLA para impressora 3D", "1,75 mm, 1 kg, preto", ""),
    ("Multímetro digital", "Com medição de temperatura", "DT-9205A"),
)


async def testar_precos() -> int:
    """Pesquisa os itens e devolve quantos falharam. As chaves e os cabeçalhos não são mostrados nem gravados."""
    ia = ler_ia(os.environ)
    if not ia or not ia.serper_api_key:
        raise ErroOperacional("Preencha OPENAI_API_KEY e SERPER_API_KEY no .env e repita o comando.")
    _PASTA.mkdir(parents=True, exist_ok=True)
    respostas: list[bytes] = []
    falhas = 0

    async def guardar(resposta: httpx.Response) -> None:
        respostas.append(await resposta.aread())

    async with (
        criar_cliente(ia.openai_api_key) as llm,
        httpx.AsyncClient(event_hooks={"response": [guardar]}) as http,
    ):
        for n, (item, especificacoes, referencia) in enumerate(_ITENS, 1):
            informado = Informado(item=item, quantidade=1, especificacoes=especificacoes, referencia=referencia)
            print(f"\n{n}. {item} {referencia}".rstrip())
            try:
                pedido = await preparar(llm, ia.modelo, f"teste-{n}", informado)
                print(f"   Busca: {' | '.join(pedido.busca.consultas)}")
                resultado = await pesquisar(llm, ia.modelo, http, ia.serper_api_key, pedido, 1)
            except Exception as erro:  # noqa: BLE001
                falhas += 1
                # A mensagem da OpenAI cita parte da chave recusada: dela, só o status.
                motivo = erro if isinstance(erro, FalhaDaPesquisa) else getattr(erro, "status_code", "")
                print(f"   Falha: {type(erro).__name__} {motivo}".rstrip(), file=sys.stderr)
                continue
            for oferta in resultado.ofertas:
                preco = f"{oferta.precoCentavos / 100:_.2f}".replace(".", ",").replace("_", ".")
                print(f"   R$ {preco}  {oferta.loja}  {urlsplit(oferta.link).hostname}  {oferta.produto}")
            if not resultado.ofertas:
                print("   Sem ofertas.")
    for n, corpo in enumerate(respostas, 1):
        (_PASTA / f"resposta-{n:02}.json").write_bytes(corpo)
    print(f"\nConsultas ao Serper: {len(respostas)}. Respostas em {_PASTA.as_posix()}/. Itens com falha: {falhas}.")
    _mostrar_campos(respostas)
    return falhas


def _mostrar_campos(respostas: list[bytes]) -> None:
    """Os nomes dos campos e o custo, para conferir o formato que o app espera."""
    campos: set[str] = set()
    creditos = 0
    for corpo in respostas:
        try:
            lido = json.loads(corpo)
            creditos += lido.get("credits", 0)
            campos.update(*(achado.keys() for achado in lido.get("shopping", [])))
        except (ValueError, AttributeError, TypeError):
            continue
    print(f"Campos de cada resultado: {', '.join(sorted(campos)) or 'nenhum'}. Créditos informados: {creditos}.")
