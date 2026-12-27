"""Forma canônica de um pedido. Os hashes já gravados dependem dela byte a byte."""

import hmac
import json
import math
import re
import unicodedata
from collections.abc import Mapping
from decimal import ROUND_HALF_UP, Context, Decimal

# Metadados de envio mudam a cada tentativa e não fazem parte do pedido.
IGNORADOS = ("trace_id", "sent_at", "attempt_number", "user_agent")
# O `\s` e o `trim` do JavaScript: `str.split` do Python trata outros caracteres como espaço.
ESPACOS_JS = (
    "\t\n\v\f\r \u00a0\u1680" + "".join(map(chr, range(0x2000, 0x200B))) + "\u2028\u2029\u202f\u205f\u3000\ufeff"
)
_VARIOS_ESPACOS = re.compile(f"[{ESPACOS_JS}]+")
_DEZ_CASAS = Decimal("1e-10")
# Abaixo de 1e21 há até 31 dígitos, mais que a precisão padrão do Decimal.
_PRECISAO = Context(prec=40)


def json_js(valor: object) -> str:
    """O mesmo texto de `JSON.stringify` só para textos, booleanos e nulo.

    Números saem diferentes (`1.0`, e não `1`): não use em hash que os contenha. Para hash, há `canonicalizar`.
    """
    texto = json.dumps(valor, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    # Só um surrogate solto não cabe em UTF-8, e o escape gerado é o mesmo do JavaScript.
    return texto.encode("utf-8", "backslashreplace").decode()


def _numero(valor: float) -> str:
    """`Number.prototype.toFixed(10)`."""
    try:
        numero = float(valor)
    except OverflowError:
        numero = math.inf if valor > 0 else -math.inf
    if math.isnan(numero):
        return "NaN"
    if math.isinf(numero):
        return "Infinity" if numero > 0 else "-Infinity"
    if abs(numero) >= 1e21:
        return repr(numero)
    # `-0.0` perde o sinal; um negativo que arredonda para zero o mantém, como no JavaScript.
    exato = Decimal(numero or 0.0)
    return f"{exato.quantize(_DEZ_CASAS, ROUND_HALF_UP, _PRECISAO):f}"


def _escrever(valor: object, ignorados: tuple[str, ...] = ()) -> str:
    if isinstance(valor, str):
        return json_js(_VARIOS_ESPACOS.sub(" ", unicodedata.normalize("NFC", valor).strip(ESPACOS_JS)))
    if valor is None or isinstance(valor, bool):
        return json_js(valor)
    if isinstance(valor, int | float):
        return _numero(valor)
    if isinstance(valor, list | tuple):
        return f"[{','.join(_escrever(item) for item in valor)}]"
    if not isinstance(valor, Mapping):
        raise TypeError(f"Tipo sem forma canônica: {type(valor).__name__}")
    # O JavaScript ordena por unidades UTF-16, não por código de caractere.
    nomes = sorted((n for n in valor if n not in ignorados), key=lambda n: n.encode("utf-16-be", "surrogatepass"))
    return f"{{{','.join(f'{json_js(nome)}:{_escrever(valor[nome])}' for nome in nomes)}}}"


def canonicalizar(valor: object) -> str:
    """Campo ausente fica fora do dict: `None` é escrito como `null`."""
    return _escrever(valor, IGNORADOS)


# Com a chave da conta: um hash simples de conteúdo previsível, como o nome do plano, seria confirmado por dicionário.
def _assinar(chave: bytes, entrada: str) -> str:
    return hmac.digest(chave, entrada.encode(), "sha256").hex()


def hash_requisicao(chave: bytes, operacao: str, conteudo: object) -> str:
    return _assinar(chave, f"v1|{operacao}|{canonicalizar(conteudo)}")


def hash_entidade(chave: bytes, tipo: str, conteudo: object) -> str:
    return _assinar(chave, f"v1|entidade|{tipo}|{canonicalizar(conteudo)}")
