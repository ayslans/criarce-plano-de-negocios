"""Oculta e-mail, CPF, CNPJ, telefone e valores em reais antes do envio à OpenAI."""

import re

# Repetições limitadas ou possessivas (`++`): o tempo cresce de forma linear mesmo em textos maliciosos.
_QUANTIA = (
    r"(?<![\d.,])\d++(?:[.,]\d++)*+"
    r"(?:\s{0,3}(?:mil|milhão|milhões|milhao|milhoes|bilhão|bilhões|bilhao|bilhoes|mi|bi|k)\b){0,2}"
)
_FAIXA = r"\s{0,3}(?:a|até|-|–)\s{0,3}"
_POR_EXTENSO = (
    "uma?|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|"
    "dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|"
    "cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|"
    "mil|milhão|milhões|milhao|milhoes|meio|meia"
)

_EMAIL = re.compile(r"[\w.+%-]{1,64}@(?:[\w-]{1,63}\.){1,8}\w{2,63}")
_VALOR = re.compile(
    rf"(?:\b(?:R|US|U))?\$\s{{0,3}}{_QUANTIA}(?:{_FAIXA}{_QUANTIA})?(?:\s{{1,3}}(?:de\s{{1,3}})?reais\b)?"
    rf"|(?:{_QUANTIA}{_FAIXA})?{_QUANTIA}\s{{0,3}}(?:de\s{{1,3}})?(?:reais|real|centavos)\b"
    rf"|\b(?:(?:{_POR_EXTENSO})(?:\s{{1,3}}e)?\s{{1,3}}){{1,12}}(?:de\s{{1,3}})?(?:reais|centavos)\b",
    re.IGNORECASE,
)
# O CNPJ novo aceita letras nas doze primeiras posições.
_DOCUMENTO = re.compile(
    r"(?<!\w)[0-9A-Za-z]{2}\.[0-9A-Za-z]{3}\.[0-9A-Za-z]{3}/[0-9A-Za-z]{4}-?\d{2}(?!\w)"
    r"|(?<!\w)(?=[A-Z]{0,11}\d)[0-9A-Z]{12}\d{2}(?!\w)"
    r"|(?<!\d)\d{2}[. ]?\d{3}[. ]?\d{3}[/ ]?\d{4}[- ]?\d{2}(?!\d)"
    r"|(?<!\d)\d{3}[. ]?\d{3}[. ]?\d{3}[-./ ]?\d{2}(?!\d)"
)
_TELEFONE = re.compile(
    r"(?<!\d)(?:"
    r"0[38]00[\s.-]?\d{3}[\s.-]?\d{4}"
    r"|(?:\+?55[\s.-]?)?(?:\(0?\d{2}\)|0?[1-9]\d)[\s.-]{0,3}(?:9[\s.]?\d{4}|[2-9]\d{3})[\s.-]?\d{4}"
    r"|9[\s.]?\d{4}[\s.-]?\d{4}"
    # Sem DDD, "2024-2025" é um período, e não um telefone fixo.
    r"|(?!(?:19|20)\d{2}-(?:19|20)\d{2})[2-5]\d{3}-\d{4}"
    r")(?!\d)"
)
_REGRAS = ((_EMAIL, "[e-mail]"), (_VALOR, "[valor]"), (_DOCUMENTO, "[documento]"), (_TELEFONE, "[telefone]"))


def mascarar(texto: str, codigos: bool = False) -> str:
    """Com `codigos`, o modelo de um componente que só se parece com um CNPJ, como MAX31855KASA01, fica como está."""
    for padrao, marca in _REGRAS:
        texto = padrao.sub(_poupar_codigo if codigos and padrao is _DOCUMENTO else marca, texto)
    return texto


def _poupar_codigo(achado: re.Match[str]) -> str:
    return achado[0] if _codigo_de_componente(achado[0]) else "[documento]"


def _codigo_de_componente(trecho: str) -> bool:
    """Catorze letras e números sem pontuação, com dígitos verificadores que não são os de um CNPJ."""
    if not re.fullmatch(r"[0-9A-Z]{12}[0-9]{2}", trecho) or trecho.isdigit():
        return False
    valores = [ord(c) - ord("0") for c in trecho]
    # Os pesos vão de 2 a 9, da direita para a esquerda, e recomeçam.
    somas = [sum(v * (2 + n % 8) for n, v in enumerate(reversed(valores[:fim]))) for fim in (12, 13)]
    return valores[12:] != [0 if soma % 11 < 2 else 11 - soma % 11 for soma in somas]
