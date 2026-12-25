"""`rotas-email.test.ts` portado: código por e-mail e senha."""

import asyncio
import json
import re
import threading
import time
import unicodedata
from datetime import datetime
from typing import Any

import httpx
import pytest

from criarce.banco import Pool
from criarce.login import senhas_hash
from criarce.login.cripto import hash_token
from criarce.login.sessoes import acesso_da_sessao

from .conftest import EMAIL, ENV, FORA_DO_AR, ORIGEM, SENHA, Con, Externo, Subir, registros, valor_de

ROTAS = ["/auth/email", "/auth/email/verificar", "/auth/senha"]


async def post(cliente: httpx.AsyncClient, rota: str, corpo: Any, origem: str = ORIGEM) -> httpx.Response:
    return await cliente.post(rota, json=corpo, headers={"origin": origem})


async def verificar(cliente: httpx.AsyncClient, codigo: str, email: str = EMAIL, **extra: Any) -> httpx.Response:
    return await post(cliente, "/auth/email/verificar", {"email": email, "codigo": codigo, **extra})


async def entrar(cliente: httpx.AsyncClient, senha: str, email: str = EMAIL) -> httpx.Response:
    return await post(cliente, "/auth/senha", {"email": email, "senha": senha})


async def receber_codigo(cliente: httpx.AsyncClient, externo: Externo, email: str = EMAIL) -> str:
    assert (await post(cliente, "/auth/email", {"email": email})).status_code == 204
    achado = re.search(r"\d{6}", externo.email["text"])
    assert achado
    return achado[0]


async def definir(cliente: httpx.AsyncClient, externo: Externo, senha: str = SENHA) -> str:
    r = await verificar(cliente, await receber_codigo(cliente, externo), senha=senha)
    assert r.status_code == 204
    return valor_de(r.headers["set-cookie"])


def outro(codigo: str) -> str:
    return f"{(int(codigo) + 1) % 1_000_000:06d}"


async def passar(con: Con, intervalo: str) -> None:
    colunas = ", ".join(f"{c} = {c} - interval '{intervalo}'" for c in ("enviado_em", "expira_em", "janela_em"))
    await con.execute(f"update codigos_login set {colunas}")


# POST /auth/email


async def test_envia_o_codigo_pelo_resend_e_guarda_so_o_hmac(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    codigo = await receber_codigo(cliente, externo, "  Ana@Exemplo.com ")
    (pedido,) = externo.pedidos
    assert (pedido.method, str(pedido.url)) == ("POST", "https://api.resend.com/emails")
    assert pedido.headers["authorization"] == f"Bearer {ENV['RESEND_API_KEY']}"
    assert set(pedido.extensions["timeout"].values()) == {8}
    aviso = "Ele vale por 10 minutos. Não o compartilhe. Se você não pediu este código, ignore este e-mail."
    assert externo.email == {
        "from": "CriarCE <onboarding@resend.dev>",
        "to": EMAIL,
        "subject": "Seu código de acesso ao CriarCE",
        "text": f"Seu código de acesso ao CriarCE é {codigo}.\n\n{aviso}",
        "html": "<p>Seu código de acesso ao CriarCE é:</p>"
        f'<p style="font-size:28px;letter-spacing:6px"><strong>{codigo}</strong></p><p>{aviso}</p>',
    }
    (linha,) = await con.fetch("select * from codigos_login")
    assert linha["email"] == EMAIL
    assert codigo not in (linha["codigo_hash"], linha["email"]) and len(linha["codigo_hash"]) == 64
    # Sem o hash e as datas: os dígitos deles poderiam repetir o código por acaso.
    outras = [str(v) for c, v in linha.items() if c != "codigo_hash" and not isinstance(v, datetime)]
    assert linha["codigo_hash"] != codigo and not any(codigo in v for v in outras)
    assert await con.fetchval("select count(*) from users") == 0


@pytest.mark.parametrize(
    "corpo",
    [{"email": "ana"}, {"email": f"{'a' * 250}@exemplo.com"}, {}, None, [], {"email": 1}, {"email": f"{EMAIL}\nx"}],
)
async def test_recusa_email_invalido_sem_enviar(corpo: Any, cliente: httpx.AsyncClient, externo: Externo) -> None:
    r = await post(cliente, "/auth/email", corpo)
    assert (r.status_code, r.json()) == (400, {"erro": "Informe um e-mail válido."})
    assert externo.pedidos == []


async def test_so_envia_de_novo_depois_de_um_minuto_e_o_codigo_novo_invalida_o_anterior(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    primeiro = await receber_codigo(cliente, externo)
    r = await post(cliente, "/auth/email", {"email": EMAIL})
    erro = "Já enviamos um código há pouco. Aguarde alguns minutos antes de pedir outro."
    assert (r.status_code, r.json()) == (429, {"erro": erro})
    assert len(externo.pedidos) == 1
    await passar(con, "61 seconds")
    segundo = await receber_codigo(cliente, externo)
    if primeiro != segundo:
        assert (await verificar(cliente, primeiro)).status_code == 400
    assert (await verificar(cliente, segundo)).status_code == 204


async def test_para_em_cinco_envios_por_hora_e_volta_a_enviar_na_hora_seguinte(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    for _ in range(5):
        await receber_codigo(cliente, externo)
        await passar(con, "2 minutes")
    assert (await post(cliente, "/auth/email", {"email": EMAIL})).status_code == 429
    await passar(con, "1 hour")
    await receber_codigo(cliente, externo)


async def test_pedidos_simultaneos_enviam_um_codigo_so(cliente: httpx.AsyncClient, externo: Externo) -> None:
    respostas = await asyncio.gather(*(post(cliente, "/auth/email", {"email": EMAIL}) for _ in range(4)))
    assert sorted(r.status_code for r in respostas) == [204, 429, 429, 429]
    assert len(externo.pedidos) == 1


async def test_apaga_os_codigos_vencidos_de_outras_pessoas(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    await receber_codigo(cliente, externo, "bia@exemplo.com")
    await passar(con, "2 hours")
    await receber_codigo(cliente, externo)
    assert [c["email"] for c in await con.fetch("select email from codigos_login")] == [EMAIL]


@pytest.mark.parametrize(
    ("falha", "motivo"),
    [
        (
            httpx.Response(403, json={"name": "validation_error", "statusCode": 403, "message": f"só para {EMAIL}"}),
            "O Resend recusou o envio do e-mail {'name': 'validation_error', 'status': 403}",
        ),
        (
            httpx.Response(500, json={"name": f"para {EMAIL}"}),
            "O Resend recusou o envio do e-mail {'name': None, 'status': 500}",
        ),
        (httpx.Response(502, text=EMAIL), "O Resend recusou o envio do e-mail {'name': None, 'status': 502}"),
        (httpx.ConnectError(f"falhou {EMAIL}"), "Falha ao falar com o Resend {'name': 'ConnectError'}"),
        (httpx.ReadTimeout("tempo"), "Falha ao falar com o Resend {'name': 'ReadTimeout'}"),
    ],
    ids=["recusa do Resend", "nome inesperado", "não é JSON", "falha de rede", "tempo esgotado"],
)
async def test_falha_no_envio_responde_500_registra_o_motivo_e_deixa_tentar_de_novo(
    falha: httpx.Response | Exception,
    motivo: str,
    cliente: httpx.AsyncClient,
    externo: Externo,
    caplog: pytest.LogCaptureFixture,
) -> None:
    externo.respostas = [falha]
    r = await post(cliente, "/auth/email", {"email": EMAIL})
    assert (r.status_code, r.json()) == (
        500,
        {"erro": "Não foi possível enviar o código. Tente novamente em instantes."},
    )
    assert registros(caplog) == [motivo]
    await receber_codigo(cliente, externo)


# POST /auth/email/verificar


async def test_cria_o_usuario_e_a_sessao_e_o_codigo_nao_vale_de_novo(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, pool: Pool
) -> None:
    codigo = await receber_codigo(cliente, externo)
    r = await verificar(cliente, f" {codigo[:3]} {codigo[3:]}", "ANA@exemplo.com")
    assert (r.status_code, r.headers["cache-control"]) == (204, "no-store")
    cookie = r.headers["set-cookie"]
    assert re.fullmatch(r"criarce_sessao=[\w-]+; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax", cookie)
    (usuario,) = await con.fetch("select id, email, email_verified from users")
    assert (usuario["email"], usuario["email_verified"]) == (EMAIL, True)
    acesso = await acesso_da_sessao(pool, hash_token(valor_de(cookie)))
    assert acesso and acesso.usuario_id == usuario["id"]
    r = await verificar(cliente, codigo)
    erro = "Código incorreto ou expirado. Confira os números ou peça um novo código."
    assert (r.status_code, r.json()) == (400, {"erro": erro})


async def test_quem_ja_entrou_com_o_google_continua_na_mesma_conta_com_o_nome(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    id_ = await con.fetchval(
        "insert into users (email, email_verified, name) values ($1, true, 'Ana') returning id", EMAIL
    )
    await verificar(cliente, await receber_codigo(cliente, externo))
    assert [tuple(u) for u in await con.fetch("select id, name from users")] == [(id_, "Ana")]
    assert [s["user_id"] for s in await con.fetch("select user_id from sessoes")] == [id_]


async def test_depois_de_cinco_erros_nem_o_codigo_certo_entra(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    codigo = await receber_codigo(cliente, externo)
    # Em paralelo: a tentativa conta antes da comparação.
    erros = await asyncio.gather(*(verificar(cliente, outro(codigo)) for _ in range(5)))
    assert [r.status_code for r in erros] == [400] * 5
    r = await verificar(cliente, codigo)
    assert r.status_code == 400 and "set-cookie" not in r.headers
    assert await con.fetchval("select count(*) from users") == 0


async def test_codigo_vencido_ou_enviado_a_outro_email_nao_entra(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    codigo = await receber_codigo(cliente, externo)
    assert (await verificar(cliente, codigo, "bia@exemplo.com")).status_code == 400
    await passar(con, "11 minutes")
    assert (await verificar(cliente, codigo)).status_code == 400


async def test_o_mesmo_codigo_enviado_duas_vezes_ao_mesmo_tempo_abre_uma_sessao_so(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    codigo = await receber_codigo(cliente, externo)
    respostas = await asyncio.gather(*(verificar(cliente, codigo) for _ in range(2)))
    assert sorted(r.status_code for r in respostas) == [204, 400]
    assert await con.fetchval("select count(*) from sessoes") == 1


@pytest.mark.parametrize("codigo", ["12345", "1234567", "abcdef", "", "١٢٣٤٥٦", 123456])
async def test_recusa_o_formato_do_codigo_sem_contar_tentativa(
    codigo: Any, cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    await receber_codigo(cliente, externo)
    r = await verificar(cliente, codigo)
    formato = "Informe os 6 números do código e, se for criar uma senha, use de 8 a 128 caracteres."
    assert (r.status_code, r.json()) == (400, {"erro": formato})
    assert await con.fetchval("select tentativas from codigos_login") == 0


# POST /auth/senha


async def test_entra_com_a_senha_criada_na_mesma_conta_e_o_banco_guarda_so_o_hash(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, pool: Pool
) -> None:
    await definir(cliente, externo)
    r = await entrar(cliente, unicodedata.normalize("NFD", SENHA), " ANA@exemplo.com")
    assert r.status_code == 204
    (usuario,) = await con.fetch("select id from users")
    acesso = await acesso_da_sessao(pool, hash_token(valor_de(r.headers["set-cookie"])))
    assert acesso and acesso.usuario_id == usuario["id"]
    (linha,) = await con.fetch("select * from senhas_login")
    assert (linha["user_id"], linha["tentativas"]) == (usuario["id"], 0)
    assert linha["senha_hash"].startswith("scrypt-15-8-3:") and SENHA not in linha["senha_hash"]


async def test_trocar_a_senha_invalida_a_anterior_e_encerra_as_sessoes_abertas(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, pool: Pool
) -> None:
    antiga = await definir(cliente, externo)
    await passar(con, "2 minutes")
    nova = await definir(cliente, externo, "outra-senha-1")
    assert await acesso_da_sessao(pool, hash_token(antiga)) is None
    assert await acesso_da_sessao(pool, hash_token(nova))
    assert (await entrar(cliente, SENHA)).status_code == 401
    assert (await entrar(cliente, "outra-senha-1")).status_code == 204


async def test_senha_errada_conta_inexistente_sem_senha_e_bloqueada_recebem_a_mesma_resposta_com_o_mesmo_trabalho(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, monkeypatch: pytest.MonkeyPatch
) -> None:
    await definir(cliente, externo)
    await con.execute("insert into users (email, email_verified) values ('bia@exemplo.com', true)")
    calculos: list[int] = []
    original = senhas_hash._scrypt
    monkeypatch.setattr(senhas_hash, "_scrypt", lambda *args: (calculos.append(1), original(*args))[1])
    respostas = [
        await entrar(cliente, "errada"),
        await entrar(cliente, SENHA, "caio@exemplo.com"),
        await entrar(cliente, SENHA, "bia@exemplo.com"),
    ]
    await con.execute("update senhas_login set tentativas = 10")
    respostas.append(await entrar(cliente, SENHA))
    assert len(calculos) == 4
    erro = "E-mail ou senha incorretos. Depois de 10 tentativas, aguarde 15 minutos ou entre com um código."
    for r in respostas:
        assert (r.status_code, r.json()) == (401, {"erro": erro})
    assert len({tuple(r.headers.items()) for r in respostas}) == 1


async def test_depois_de_dez_erros_simultaneos_nem_a_senha_certa_entra_ate_passarem_15_minutos(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    await definir(cliente, externo)
    await asyncio.gather(*(entrar(cliente, "errada") for _ in range(10)))
    assert (await entrar(cliente, SENHA)).status_code == 401
    await con.execute("update senhas_login set janela_em = janela_em - interval '16 minutes'")
    assert (await entrar(cliente, SENHA)).status_code == 204


# Cada 🔑 conta 1, como no zod.
@pytest.mark.parametrize("senha", ["1234567", "a" * 129, "🔑" * 7, "🔑" * 129, "", None, "\ud800" * 8])
async def test_senha_nova_invalida_e_recusada_sem_gastar_o_codigo(
    senha: Any, cliente: httpx.AsyncClient, externo: Externo
) -> None:
    codigo = await receber_codigo(cliente, externo)
    corpo = senhas_json({"email": EMAIL, "codigo": codigo, "senha": senha})
    r = await cliente.post("/auth/email/verificar", content=corpo, headers={"origin": ORIGEM})
    assert r.status_code == 400
    assert (await verificar(cliente, codigo, senha="🔑" * 8)).status_code == 204


def senhas_json(corpo: Any) -> bytes:
    # Com escapes, como o navegador manda um surrogate solto.
    return json.dumps(corpo).encode()


async def test_codigo_errado_nao_grava_senha(cliente: httpx.AsyncClient, externo: Externo, con: Con) -> None:
    codigo = await receber_codigo(cliente, externo)
    assert (await verificar(cliente, outro(codigo), senha=SENHA)).status_code == 400
    assert await con.fetchval("select count(*) from senhas_login") == 0


# As três rotas

CORPO = {"email": EMAIL, "codigo": "123456", "senha": SENHA}
FORMATOS = {
    "/auth/email": "Informe um e-mail válido.",
    "/auth/email/verificar": "Informe os 6 números do código e, se for criar uma senha, use de 8 a 128 caracteres.",
    "/auth/senha": "Informe um e-mail válido e a senha.",
}


@pytest.mark.parametrize("rota", ROTAS)
async def test_recusa_outra_origem(rota: str, cliente: httpx.AsyncClient, externo: Externo) -> None:
    assert (await post(cliente, rota, CORPO, "https://sub.exemplo.com")).status_code == 403
    assert (await cliente.post(rota, json=CORPO)).status_code == 403
    assert externo.pedidos == []


@pytest.mark.parametrize("rota", ROTAS)
@pytest.mark.parametrize("env", [{"RESEND_API_KEY": ""}, {"AUTH_DESATIVADA": "1"}], ids=["sem chave", "desativada"])
async def test_sem_entrada_por_email_responde_404(rota: str, env: dict[str, str], subir: Subir) -> None:
    r = await post(await subir(**env), rota, CORPO)
    assert (r.status_code, r.content) == (404, b"")


@pytest.mark.parametrize("rota", ROTAS)
async def test_com_o_banco_fora_do_ar_responde_503(rota: str, subir: Subir) -> None:
    r = await post(await subir(DATABASE_URL=FORA_DO_AR), rota, CORPO)
    assert (r.status_code, r.headers["cache-control"]) == (503, "no-store")


@pytest.mark.parametrize("rota", ROTAS)
@pytest.mark.parametrize(
    "corpo",
    [
        b"",
        b"{",
        b"[" * 100_000,
        rb'{"email": "ana@exemplo.com", "codigo": "\ud800", "senha": "\ud800"}',
        rb'{"email": "\ud800@exemplo.com", "codigo": "123456", "senha": "senha-longa"}',
    ],
    ids=["vazio", "truncado", "aninhado", "surrogate solto", "surrogate no e-mail"],
)
async def test_corpo_ilegivel_responde_400_com_a_mensagem_da_rota(
    rota: str, corpo: bytes, cliente: httpx.AsyncClient, externo: Externo
) -> None:
    if rota == "/auth/email" and b"codigo" in corpo:
        corpo = rb'{"email": "ana\ud800@exemplo.com"}'
    r = await cliente.post(rota, content=corpo, headers={"origin": ORIGEM})
    assert (r.status_code, r.json()) == (400, {"erro": FORMATOS[rota]})
    assert externo.pedidos == []


# scrypt


async def test_scrypt_usa_no_maximo_4_threads_proprias(monkeypatch: pytest.MonkeyPatch) -> None:
    trava, ativos, pico, nomes = threading.Lock(), 0, 0, set()

    def lento(*_: object) -> bytes:
        nonlocal ativos, pico
        with trava:
            ativos += 1
            pico = max(pico, ativos)
            nomes.add(threading.current_thread().name.rpartition("_")[0])
        time.sleep(0.05)
        with trava:
            ativos -= 1
        return b"x" * 32

    monkeypatch.setattr(senhas_hash, "_scrypt", lento)
    await asyncio.gather(*(senhas_hash.hash_senha("senha") for _ in range(12)))
    assert (pico, nomes) == (4, {"scrypt"})
