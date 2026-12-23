"""Startups da tela de entrada e se há login por e-mail."""

from collections.abc import Sequence
from dataclasses import dataclass

import asyncpg
from fastapi import APIRouter, Request

from criarce.banco import Conexao, Pool, conexao

rotas = APIRouter()


@dataclass(frozen=True)
class Startup:
    nome: str
    segmento: str
    descricao: str
    arquivo: str


@dataclass(frozen=True)
class Entrada:
    comEmail: bool
    startups: Sequence[Startup]


# Semente da tabela e resposta enquanto ela está vazia. A demonstração usa a mesma lista, em `startups-portfolio.ts`.
PORTFOLIO_PADRAO = (
    Startup(
        "Vale Tech",
        "EDTECH",
        "Soluções tecnológicas para educação, com robótica, impressão 3D e laboratórios maker.",
        "vale-tech.webp",
    ),
    Startup(
        "AuriCheeks",
        "ASSISTIVE TECH",
        "Dispositivo vestível que controla o computador com movimentos da cabeça.",
        "auricheeks.webp",
    ),
    Startup(
        "InsuTemp", "HEALTHTECH", "Conservação segura da insulina no armazenamento e no transporte.", "insutemp.webp"
    ),
    Startup("Safenest", "HEALTHTECH", "Mais segurança no transporte de recém-nascidos prematuros.", "safenest.webp"),
    Startup(
        "GlaucoMask", "HEALTHTECH", "Máscara ocular termorreguladora para o controle do glaucoma.", "glaucomask.webp"
    ),
    Startup("Mobilis Fetal", "HEALTHTECH", "Cinto vestível que monitora a vitalidade fetal.", "mobilis-fetal.webp"),
    Startup("Prognos", "HEALTHTECH", "Teleassistência médica com robótica e inteligência clínica.", "prognos.webp"),
    Startup("Sincro", "AGTECH E IOT", "Agricultura de precisão com IoT e inteligência artificial.", "sincro.webp"),
    Startup(
        "Codasense", "ASSISTIVE TECH", "Sensores que avisam pais e mães surdos quando o bebê chora.", "codasense.webp"
    ),
    Startup(
        "AlertAlergo",
        "HEALTHTECH",
        "Mais segurança para pacientes alérgicos em ambientes de saúde.",
        "alertalergo.webp",
    ),
    Startup(
        "BSID", "TI E MARKETING", "Identificação por áudio inaudível que conecta o físico ao digital.", "bsid.webp"
    ),
    Startup(
        "Clube do Hardware",
        "ENERGIAS RENOVÁVEIS E ROBÓTICA",
        "Coleta autônoma de dados ambientais em ambientes aquáticos.",
        "clube-do-hardware.webp",
    ),
    Startup("Sintesy", "COMUNICAÇÃO B2B", "Áudios e vídeos transformados em inteligência de dados.", "sintesy.webp"),
    Startup("EPPO", "HEALTHTECH", "Preservação e recuperação de fígados para transplante.", "eppo.webp"),
    Startup(
        "EdukaBraille",
        "ASSISTIVE TECH",
        "Dispositivo eletromecânico para alfabetização em Braille.",
        "edukabraille.webp",
    ),
    Startup("NBEX", "HEALTHTECH", "Diagnóstico mais preciso da leishmaniose.", "nbex.webp"),
    Startup(
        "S-MAP", "TELEMETRIA E IOT", "Monitoramento inteligente de sistemas de abastecimento de água.", "s-map.webp"
    ),
    Startup(
        "Conexão",
        "SEGURANÇA DO TRABALHO",
        "Comunicação por voz para quem trabalha em ambientes confinados.",
        "conexao.webp",
    ),
    Startup(
        "Orango Inovação", "ASSISTIVE TECH", "Segurança de crianças neurodivergentes em deslocamentos.", "orango.webp"
    ),
)


async def listar_portfolio(pool: Pool) -> list[Startup]:
    async with conexao(pool) as con:
        linhas = await con.fetch("select nome, segmento, descricao, arquivo from startups_portfolio order by ordem")
    return [Startup(*linha) for linha in linhas]


async def semear_portfolio(
    con: "asyncpg.Connection[asyncpg.Record] | Conexao", startups: Sequence[Startup] = PORTFOLIO_PADRAO
) -> int:
    """Grava a lista na ordem dada; rodar de novo atualiza os textos sem duplicar."""
    await con.executemany(
        """
        insert into startups_portfolio (nome, segmento, descricao, arquivo, ordem) values ($1, $2, $3, $4, $5)
        on conflict (arquivo) do update set nome = excluded.nome, segmento = excluded.segmento,
          descricao = excluded.descricao, ordem = excluded.ordem, atualizado_em = now()
        """,
        [(s.nome, s.segmento, s.descricao, s.arquivo, ordem) for ordem, s in enumerate(startups)],
    )
    return len(startups)


@rotas.get("/api/entrada")
async def entrada(request: Request) -> Entrada:
    login = request.app.state.config.login
    startups = await listar_portfolio(request.app.state.pool) or PORTFOLIO_PADRAO
    return Entrada(comEmail=bool(login and login.resend_api_key), startups=startups)
