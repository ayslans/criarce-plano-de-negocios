"use client"

import { ArrowRight } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { FormProvider, useForm } from "react-hook-form"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { AcoesEtapa } from "@/components/ui/acoes-etapa"
import { AvisoSalvamento } from "@/components/ui/aviso-salvamento"
import { Button } from "@/components/ui/button"
import { CabecalhoTela } from "@/components/ui/cabecalho-tela"
import { CartaoEscolha } from "@/components/ui/cartao-escolha"
import { CartaoFase } from "@/components/ui/cartao-fase"
import { Etiqueta } from "@/components/ui/etiqueta"
import { GavetaEtapas } from "@/components/ui/gaveta-etapas"
import { MenuEtapas } from "@/components/ui/menu-etapas"
import { PainelOrientacao } from "@/components/ui/painel-orientacao"
import { Passos } from "@/components/ui/passos"
import { Personagem } from "@/components/ui/personagem"
import { Selo } from "@/components/ui/selo"
import { Tabela } from "@/components/ui/tabela"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { ReceitaLucroAnual } from "@/features/financeiro/components/GraficoReceitaLucro"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { FASES, TRILHAS } from "@/features/jornada/fases"
import { SELOS } from "@/features/jornada/selos"
import type { Trilha } from "@/features/jornada/tipos"

const CORES = [
  "grafite", "azul-logo", "vermelho-logo", "fundo", "superficie", "superficie-elevada", "borda", "texto", "texto-suave", "acao", "acao-texto",
  "acao-hover", "acao-hover-texto", "link", "foco", "positivo", "negativo", "alerta", "serie-receita", "verde-ceara", "marinho",
]

const TIPOS = [
  { nome: "text-5xl", estilo: "titulo-destaque text-5xl", exemplo: "Seu plano que impulsiona o Ceará" },
  { nome: "text-3xl", estilo: "titulo-destaque text-3xl", exemplo: "Em qual momento a sua startup está hoje?" },
  { nome: "text-2xl", estilo: "text-2xl font-bold", exemplo: "Boas-vindas à Jornada Hard" },
  { nome: "text-lg", estilo: "text-lg font-semibold", exemplo: "Prova de Conceito" },
  { nome: "text-base", estilo: "text-base", exemplo: "Vou acompanhar você da ideia ao DemoDay." },
  { nome: "text-sm", estilo: "text-sm", exemplo: "Você pode trocar de trilha depois." },
  { nome: "text-xs", estilo: "text-xs font-semibold", exemplo: "Com verificação" },
]

const FALAS = [
  { pose: "acenando", fala: "Boas-vindas à Jornada Hard!" },
  { pose: "frente", fala: "Prazer, Marina! Este é o mapa da sua jornada." },
  { pose: "apontando", fala: "Escolha o caminho que combina com a Horta Viva." },
  { pose: "pensando", fala: "Ficou em dúvida? Comece pelo problema do cliente." },
  { pose: "aprovando", fala: "Documento aceito. Parabéns!" },
] as const

const TONS = { neutro: "Neutro", info: "Info", marca: "Marca", alerta: "Alerta", aceito: "Aceito" }

const ETAPAS_EXEMPLO = [
  { numero: 1, nome: "Identificação", href: "#etapas", progresso: 100 },
  { numero: 2, nome: "Mercado", href: "#etapas", progresso: 100 },
  { numero: 3, nome: "Marketing", href: "#etapas", progresso: 50 },
  { numero: 4, nome: "Operacional", href: "#etapas", progresso: 0 },
  { numero: 5, nome: "Financeiro", href: "#etapas", progresso: 29 },
  { numero: 6, nome: "Relatório", href: "#etapas" },
]

const ACOES = [
  { tela: "Primeira tela", rotulo: "Salvar e continuar" },
  { tela: "Demais telas", rotulo: "Salvar e continuar", hrefVoltar: "#etapas" },
  { tela: "Última tela", rotulo: "Salvar", hrefVoltar: "#etapas", ultima: true },
  { tela: "Em avaliação ou aceito", rotulo: "Continuar", hrefVoltar: "#etapas" },
  { tela: "Última tela, em avaliação ou aceito", rotulo: "Concluir leitura", hrefVoltar: "#etapas", ultima: true },
]

const SITUACOES_SALVAMENTO = ["salvo", "salvando", "pendente", "erro", "conflito"] as const

const TABELA_EXEMPLO = {
  colunas: [{ titulo: "Categoria" }, { titulo: "Valor mensal", numero: true }, { titulo: "Participação", numero: true }],
  linhas: [
    { id: "mercadoria", celulas: ["Mercadoria e serviço", "R$ 6.200,00", "42,76%"] },
    { id: "fixos", celulas: ["Custos fixos", "R$ 8.300,00", "57,24%"] },
  ],
} as const

const GRAFICO_EXEMPLO = [
  { ano: "Ano 1", receita: 180_000, lucro: -42_000 },
  { ano: "Ano 2", receita: 264_000, lucro: 32_000 },
  { ano: "Ano 3", receita: 348_000, lucro: 64_000 },
  { ano: "Ano 4", receita: 420_000, lucro: 98_000 },
  { ano: "Ano 5", receita: 486_000, lucro: 132_000 },
]

const GRADE = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4"

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="titulo-destaque text-2xl">{titulo}</h2>
      {children}
    </section>
  )
}

export function Vitrine() {
  const formulario = useForm({ defaultValues: { telefone: "(88) 99999-0000", maiorDeIdade: true } })

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="titulo-destaque text-2xl sm:text-3xl">Design system</h1>
          <p className="text-sm text-texto-suave">As peças da Jornada Hard, com exemplos fictícios.</p>
        </div>
        <ThemeToggle className="size-11 shrink-0" />
      </header>

      <Secao titulo="Cores">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {CORES.map((cor) => (
            <li key={cor} className="flex flex-col gap-2 text-sm">
              <span aria-hidden className="h-14 rounded-card border border-borda" style={{ background: `var(--${cor})` }} />
              {cor}
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Tipos de texto">
        <ul className="flex flex-col gap-4">
          {TIPOS.map(({ nome, estilo, exemplo }) => (
            <li key={nome} className="flex flex-col gap-1">
              <span className="text-sm text-texto-suave">{nome}</span>
              <span className={estilo}>{exemplo}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Personagem">
        <div className="grid gap-6 lg:grid-cols-2">
          {FALAS.map(({ pose, fala }) => (
            <div key={pose} className="flex flex-col gap-2">
              <span className="text-sm text-texto-suave">{pose}</span>
              <Personagem pose={pose}>{fala}</Personagem>
            </div>
          ))}
        </div>
      </Secao>

      <Secao titulo="Cartão de escolha">
        <div className={GRADE}>
          {(Object.keys(TRILHAS) as Trilha[]).map((trilha) => {
            const { nome, acao, ...escolha } = TRILHAS[trilha]
            return (
              <CartaoEscolha key={trilha} titulo={nome} atual={trilha === "ideacao"} {...escolha}>
                <Button variant="outline" className="min-h-11 w-full">
                  {acao}
                  <ArrowRight size={16} aria-hidden />
                </Button>
              </CartaoEscolha>
            )
          })}
        </div>
      </Secao>

      <Secao titulo="Passos">
        <Passos atual={1} total={2} />
      </Secao>

      <Secao titulo="Etiquetas">
        <div className="flex flex-wrap gap-3">
          {(Object.keys(TONS) as (keyof typeof TONS)[]).map((tom) => (
            <Etiqueta key={tom} tom={tom}>
              {TONS[tom]}
            </Etiqueta>
          ))}
        </div>
      </Secao>

      <Secao titulo="Cartão de fase">
        <ol className={GRADE}>
          {([[1, "concluida"], [2, "proximo"], [6]] as const).map(([numero, situacao]) => {
            const { titulo, resumo, verificacao } = FASES[numero - 1]
            return <CartaoFase key={numero} numero={numero} titulo={titulo} resumo={resumo} verificacao={verificacao} situacao={situacao} />
          })}
        </ol>
      </Secao>

      <Secao titulo="Selo">
        <Selo {...SELOS[0]} />
      </Secao>

      <Secao titulo="Campos">
        <FormProvider {...formulario}>
          <div className="flex max-w-sm flex-col gap-4">
            <CampoFormulario nome="telefone" rotulo="Telefone" ajuda="Opcional, com DDD." tipo="telefone" />
            <CampoFormulario nome="maiorDeIdade" rotulo="Tenho 18 anos ou mais" tipo="confirmacao" />
          </div>
        </FormProvider>
      </Secao>

      <Secao titulo="Cabeçalho da tela">
        <CabecalhoTela
          nivel="h2"
          documento="Plano de Negócios"
          situacao={<Etiqueta tom="info">Em preenchimento</Etiqueta>}
          titulo="Plano de marketing"
          introducao="Como o seu negócio será percebido, comprado e lembrado."
          dica="Toque nos ícones (i) ao lado de cada seção para ver orientações e exemplos de preenchimento."
        />
      </Secao>

      <Secao titulo="Painel de orientação">
        <PainelOrientacao
          titulo="Promoção"
          descricao="Ações para despertar o interesse e estimular a compra."
          orientacao={ORIENTACOES_ESTRATEGICO.promocao}
          acao={
            <Button variant="outline" className="min-h-11">
              Sugerir com IA
            </Button>
          }
        >
          <Personagem pose="pensando" tamanho="mini">
            {ORIENTACOES_ESTRATEGICO.promocao.finalidade} Se preferir, peça uma sugestão da IA e revise antes de aplicar.
          </Personagem>
        </PainelOrientacao>
        <PainelOrientacao titulo="Seção sem orientação">
          <p className="text-sm">Sem o ícone (i) e sem ação.</p>
        </PainelOrientacao>
      </Secao>

      <Secao titulo="Navegação entre etapas">
        <div id="etapas" className="flex flex-wrap items-start gap-6">
          <div className="w-64 rounded-card border border-borda bg-superficie p-4">
            <MenuEtapas etapas={ETAPAS_EXEMPLO} atual={3} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm text-texto-suave">Menu do celular</span>
            <GavetaEtapas etapas={ETAPAS_EXEMPLO} atual={3}>
              <ThemeToggle className="size-11" />
            </GavetaEtapas>
          </div>
        </div>
        {ACOES.map(({ tela, ...acoes }) => (
          <div key={tela} className="flex flex-col gap-2">
            <span className="text-sm text-texto-suave">{tela}</span>
            {/* Contêiner próprio: a barra fixa não sobe sobre o rótulo do exemplo. */}
            <div>
              <AcoesEtapa {...acoes} aoContinuar={() => {}} />
            </div>
          </div>
        ))}
      </Secao>

      <Secao titulo="Aviso de salvamento">
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {SITUACOES_SALVAMENTO.map((situacao) => (
            <AvisoSalvamento key={situacao} situacao={situacao} tempo="há 2 min" />
          ))}
        </div>
      </Secao>

      <Secao titulo="Tabela">
        <div className="rounded-card border border-borda bg-superficie p-5">
          <Tabela nome="Composição dos custos mensais" nomeVisivel {...TABELA_EXEMPLO} />
        </div>
      </Secao>

      <Secao titulo="Gráfico">
        <PainelOrientacao
          titulo="Receita e lucro nos 5 anos"
          descricao="Totais anuais da projeção de sazonalidade. Lucro negativo aparece como prejuízo, abaixo da linha do zero."
          orientacao={ORIENTACOES_FINANCEIRO.graficoReceitaLucro}
        >
          <ReceitaLucroAnual dados={GRAFICO_EXEMPLO} />
        </PainelOrientacao>
      </Secao>
    </main>
  )
}
