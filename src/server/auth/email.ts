import { Resend } from "resend"
import { VALIDADE_CODIGO_MIN } from "./codigos"

const TEMPO_LIMITE_MS = 8000

type Remetente = { resendApiKey: string; resendFrom: string }

// Devolve se o Resend aceitou o envio. A mensagem de erro dele pode citar e-mails: só nome e status vão para o log.
export async function enviarCodigo({ resendApiKey, resendFrom }: Remetente, email: string, codigo: string): Promise<boolean> {
  const aviso = `Ele vale por ${VALIDADE_CODIGO_MIN} minutos. Não o compartilhe. Se você não pediu este código, ignore este e-mail.`
  try {
    const { error } = await new Resend(resendApiKey).emails.send(
      {
        from: resendFrom,
        to: email,
        subject: "Seu código de acesso ao CriarCE",
        text: `Seu código de acesso ao CriarCE é ${codigo}.\n\n${aviso}`,
        html: `<p>Seu código de acesso ao CriarCE é:</p><p style="font-size:28px;letter-spacing:6px"><strong>${codigo}</strong></p><p>${aviso}</p>`,
      },
      { signal: AbortSignal.timeout(TEMPO_LIMITE_MS) },
    )
    if (error) console.error("O Resend recusou o envio do código", { name: error.name, status: error.statusCode })
    return !error
  } catch (erro) {
    console.error("Falha ao falar com o Resend", { name: (erro as Error).name })
    return false
  }
}
