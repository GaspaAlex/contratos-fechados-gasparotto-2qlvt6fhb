/** B3.2 — simulação e registro explícito dos pagamentos das parcelas. */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, ChevronDown, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { carregarBase13o, type Base13o, type ResultadoBase13o } from '@/services/ccDecimoTerceiro'
import type { ParticipanteResolvido } from '@/lib/ccParticipantes'
import { formatarCentavos, mascaraCentavos, mascaraParaCentavos } from '@/lib/ccContracheque'
import {
  comporPrimeiraParcela13o,
  comporSegundaParcela13oComTributos,
  comporAjustePosterior13oComTributos,
  MES_PAGAMENTO_PADRAO,
  type CriterioAvosComposicao,
  type FechamentoAnteriorAjuste13o,
  type CompetenciaUtilizada,
  type ComposicaoSegundaComTributos13o,
  type ComposicaoAjuste13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import {
  classificarCompetencias,
  type ClassificacaoCompetencia,
} from '@/lib/ccDecimoTerceiroIntegracao'
import {
  selecionarTabelaTributos13o,
  type TabelaTributos13o,
  type MemoriaInss13o,
  type MemoriaIrrf13o,
} from '@/lib/ccTributosDecimo'
import { getLocalTodayYMD } from '@/lib/date-utils'
import CatalogoTributos13o, {
  useCatalogoTributos13o,
  type EstadoCatalogo13o,
} from './CatalogoTributos13o'

import {
  adiantamentosRegistrados13o,
  fechamentoRegistrado13o,
  type HistoricoEventos13o,
} from '@/services/ccEventos13o'
import {
  modoAdiantamentos13o,
  dezembroConferido13o,
  selecionarAdiantamentosInterface13o,
} from '@/lib/ccInterfacePagamentos13o'
import {
  usePagamentos13o,
  PainelAdiantamentos13o,
  PainelQuitacao13o,
  HistoricoPagamentos13o,
  PainelAjuste13o,
} from './Pagamentos13o'

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const ROTULOS: Record<ClassificacaoCompetencia, string> = {
  preenchida_com_variaveis: 'Preenchida com variáveis',
  preenchida_sem_variaveis: 'Preenchida sem variáveis',
  vazia: 'Aguardando preenchimento/conferência',
  ausente: 'Contracheque não criado',
  anterior_admissao: 'Anterior ao vínculo',
  futura: 'Competência futura',
}
const SEM_TABELAS: TabelaTributos13o[] = []
const moeda = (v: number | null | undefined) => (v == null ? '—' : formatarCentavos(v))
const reais = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (v: string) => v.split('-').reverse().join('/')
const compBR = (v: string) => (/^\d{4}-\d{2}$/.test(v) ? `${v.slice(5)}/${v.slice(0, 4)}` : v)
const tom = (n: number | null | undefined) =>
  n == null
    ? 'text-muted-foreground'
    : n < 0
      ? 'text-destructive'
      : n > 0
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-foreground'
// Máscara em centavos, seguindo o padrão dos contracheques mensais.
function lerMoeda(texto: string): number | null {
  if (!texto.trim()) return null
  const centavos = mascaraParaCentavos(texto)
  return centavos !== null && Number.isSafeInteger(centavos) ? centavos / 100 : null
}
function lerInteiro(texto: string): number | null {
  if (!/^\d{1,3}$/.test(texto.trim())) return null
  return Number(texto.trim())
}
function Campo({
  id,
  titulo,
  valor,
  onChange,
  inteiro = false,
  placeholder,
}: {
  id: string
  titulo: string
  valor: string
  onChange: (s: string) => void
  inteiro?: boolean
  placeholder?: string
}) {
  const invalido = valor.trim() !== '' && (inteiro ? lerInteiro(valor) : lerMoeda(valor)) === null
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{titulo}</Label>
      <Input
        id={id}
        value={valor}
        onChange={(e) => {
          const texto = e.target.value
          if (inteiro) onChange(texto)
          else if (texto.replace(/\D/g, '').length <= 11 && /^[\dR$\s,.]*$/.test(texto))
            onChange(mascaraCentavos(texto))
        }}
        inputMode="numeric"
        placeholder={placeholder ?? (inteiro ? '0' : 'Informe o valor')}
        aria-invalid={invalido}
        aria-describedby={invalido ? `${id}-erro` : undefined}
      />
      {invalido && (
        <p id={`${id}-erro`} className="text-xs text-destructive">
          {inteiro
            ? 'Informe um inteiro não negativo.'
            : 'Informe um valor monetário não negativo.'}
        </p>
      )}
    </div>
  )
}
function Linha({
  titulo,
  valor,
  destaque = false,
  className = '',
}: {
  titulo: string
  valor: ReactNode
  destaque?: boolean
  className?: string
}) {
  return (
    <div
      className={`flex items-start justify-between gap-3 py-1.5 ${destaque ? 'border-t pt-3 font-semibold' : ''}`}
    >
      <span className="text-sm text-muted-foreground">{titulo}</span>
      <span
        className={`text-right ${destaque ? 'text-lg' : 'text-sm'} tabular-nums break-words min-w-0 ${className}`}
      >
        {valor}
      </span>
    </div>
  )
}
function Estado({ completo, projetado = false }: { completo: boolean; projetado?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs font-medium">
      <span className="rounded bg-muted px-2 py-1 text-muted-foreground">Simulação</span>
      {projetado && (
        <span className="rounded bg-muted px-2 py-1 text-muted-foreground">Projetado</span>
      )}
      <span
        className={`rounded px-2 py-1 ${completo ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-800 dark:text-amber-300'}`}
      >
        {completo ? 'Matematicamente completo' : 'Provisório / incompleto'}
      </span>
    </div>
  )
}
function Aviso({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-900 dark:text-amber-200"
    >
      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden />
      <div className="min-w-0 space-y-1">{children}</div>
    </div>
  )
}
function Pendencias({
  itens,
}: {
  itens: Array<{ competencia: string | null; motivo: string; futura?: boolean }>
}) {
  if (!itens.length) return null
  const unicos = Array.from(
    new Map(
      itens.map((p) => [
        `${p.competencia}|${p.motivo.replace(/ \(sem registro em cc_contracheques\)/g, '')}`,
        p,
      ]),
    ).values(),
  )
  return (
    <Aviso>
      <p className="font-medium">Pendências e informações do cálculo</p>
      <ul className="list-disc pl-4 space-y-1">
        {unicos.map((p) => (
          <li
            key={`${p.competencia}|${p.motivo.replace(/ \(sem registro em cc_contracheques\)/g, '')}`}
          >
            {p.competencia ? `${compBR(p.competencia)} — ` : ''}
            {p.motivo.replace(/ \(sem registro em cc_contracheques\)/g, '')}
            {p.futura ? ' (futura, não atrasada)' : ''}
          </li>
        ))}
      </ul>
    </Aviso>
  )
}
function Memoria({
  children,
  titulo = 'Memória de cálculo',
}: {
  children: ReactNode
  titulo?: string
}) {
  return (
    <Collapsible className="border-t pt-2">
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full justify-between px-1 text-[#C9922A] hover:bg-muted hover:text-[#C9922A]"
        >
          {titulo}
          <ChevronDown className="h-4 w-4" aria-hidden />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 pt-2">{children}</CollapsibleContent>
    </Collapsible>
  )
}
function Competencias({ itens }: { itens: CompetenciaUtilizada[] }) {
  return (
    <div className="space-y-1 text-xs">
      <p className="font-medium">Competências utilizadas (valores da grade)</p>
      {itens.map((c) => (
        <div
          key={c.competencia}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b py-1.5"
        >
          <span>
            {compBR(c.competencia)} · {ROTULOS[c.classificacao]}
            <span className="block text-muted-foreground">
              {c.usadaNoCalculo ? 'Utilizada' : 'Não utilizada'}
            </span>
          </span>
          <span className="text-right tabular-nums">
            {c.usadaNoCalculo ? reais(c.comissao) : '—'}
            <span className="block text-muted-foreground">
              DSR {c.usadaNoCalculo ? reais(c.dsr) : '—'}
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}
function Tributos({
  inss,
  irrf,
}: {
  inss: MemoriaInss13o | null | undefined
  irrf: MemoriaIrrf13o | null | undefined
}) {
  return (
    <div className="space-y-2">
      {inss && (
        <>
          <p className="text-sm font-medium">INSS progressivo</p>
          <Linha titulo="Base integral" valor={moeda(inss.baseCentavos)} />
          {inss.faixas.map((f, i) => (
            <Linha
              key={i}
              titulo={`${f.aliquotaPermil / 10}% sobre ${moeda(f.baseFaixaCentavos)}`}
              valor={moeda(f.contribuicaoCentavos)}
            />
          ))}
          <Linha titulo="INSS total" valor={moeda(inss.totalInssCentavos)} destaque />
        </>
      )}
      {irrf && (
        <>
          <p className="text-sm font-medium pt-2">IRRF exclusivo do 13º</p>
          <Linha
            titulo="Critério"
            valor={
              irrf.criterioEscolhido === 'legais' ? 'Deduções legais' : 'Desconto simplificado'
            }
          />
          <Linha titulo="Base" valor={moeda(irrf.baseCentavos)} />
          <Linha titulo="Antes da redução" valor={moeda(irrf.impostoAntesReducaoCentavos)} />
          <Linha titulo="Redução aplicada" valor={moeda(irrf.reducao.aplicadaCentavos)} />
          <Linha titulo="IRRF final" valor={moeda(irrf.irrfFinalCentavos)} destaque />
        </>
      )}
    </div>
  )
}
const CAMPOS_ANTERIOR = [
  ['somaComissao', 'Soma das comissões até novembro (fechamento anterior)'],
  ['reflexoComissao', 'Reflexo de comissões apurado anteriormente'],
  ['somaDsr', 'Soma do DSR até novembro (fechamento anterior)'],
  ['reflexoDsr', 'Reflexo de DSR apurado anteriormente'],
  ['bruto', '13º bruto original'],
  ['inss', 'INSS anteriormente retido'],
  ['irrf', 'IRRF anteriormente retido'],
] as const
type CampoAnterior = (typeof CAMPOS_ANTERIOR)[number][0]
const ANTERIOR_VAZIO: Record<CampoAnterior, string> = {
  somaComissao: '',
  reflexoComissao: '',
  somaDsr: '',
  reflexoDsr: '',
  bruto: '',
  inss: '',
  irrf: '',
}
function montarFechamento(v: Record<CampoAnterior, string>): FechamentoAnteriorAjuste13o | null {
  const somaC = lerMoeda(v.somaComissao),
    refC = lerMoeda(v.reflexoComissao),
    somaD = lerMoeda(v.somaDsr),
    refD = lerMoeda(v.reflexoDsr),
    bruto = lerMoeda(v.bruto),
    inss = lerMoeda(v.inss),
    irrf = lerMoeda(v.irrf)
  if (
    somaC === null ||
    refC === null ||
    somaD === null ||
    refD === null ||
    bruto === null ||
    inss === null ||
    irrf === null
  )
    return null
  return {
    comissoesAnteriores: { somaAteNovembro: somaC, divisor: 11, reflexoApurado: refC },
    dsrAnteriores: { somaAteNovembro: somaD, divisor: 11, reflexoApurado: refD },
    decimoBrutoOriginal: bruto,
    inssAnteriormenteRetido: inss,
    irrfAnteriormenteRetido: irrf,
  }
}

function Simulacao({
  base,
  mes,
  criterio,
  catalogo,
}: {
  base: Base13o
  mes: number
  criterio: CriterioAvosComposicao
  catalogo: EstadoCatalogo13o
}) {
  const tabelas = catalogo.estado === 'pronto' ? catalogo.tabelas : SEM_TABELAS
  const pagamentos = usePagamentos13o({
    vinculoId: base.vinculoId,
    funcionarioId: base.funcionarioId,
    ano: base.ano,
  })
  const h = pagamentos.historico
  const [ausenciaConfirmadaEm, setAusenciaConfirmadaEm] = useState<HistoricoEventos13o | null>(null)
  const ausenciaConfirmada =
    h !== null && ausenciaConfirmadaEm === h && h.adiantamentos.length === 0
  const modoAdiantamentos = modoAdiantamentos13o(h, ausenciaConfirmada)
  const registrados = useMemo(() => (h ? adiantamentosRegistrados13o(h) : null), [h])
  const [adiantamento, setAdiantamento] = useState('')
  useEffect(() => {
    setAdiantamento('')
  }, [h?.cabeca])
  const [aplicarInss, setAplicarInss] = useState(true)
  const [motivoInss, setMotivoInss] = useState('')
  const [dependentes, setDependentes] = useState('')
  const [deducoes, setDeducoes] = useState('')
  const [anterior, setAnterior] = useState(ANTERIOR_VAZIO)
  const dep = dependentes.trim() === '' ? 0 : lerInteiro(dependentes)
  const ded = deducoes.trim() === '' ? 0 : lerMoeda(deducoes)
  const ad = lerMoeda(adiantamento)
  const adInvalido = modoAdiantamentos === 'simulacao' && adiantamento.trim() !== '' && ad === null
  const adiantamentos = useMemo(
    () => selecionarAdiantamentosInterface13o(modoAdiantamentos, registrados, ad),
    [modoAdiantamentos, registrados, ad],
  )
  const tributosValidos = dep !== null && ded !== null
  const motivoInssValido = motivoInss.trim().length >= 5 && motivoInss.trim().length <= 500
  const primeira = useMemo(
    () => comporPrimeiraParcela13o({ ...base, mesPagamento: mes, criterioAvos: criterio }),
    [base, mes, criterio],
  )
  const segunda = useMemo(
    () =>
      tributosValidos && (aplicarInss || motivoInssValido)
        ? comporSegundaParcela13oComTributos({
            ...base,
            tabelasTributos: tabelas,
            dependentes: dep!,
            outrasDeducoesIrrf: ded!,
            adiantamentosSimulados: adiantamentos,
            semDescontoInss: aplicarInss ? undefined : { justificativa: motivoInss.trim() },
          })
        : null,
    [
      base,
      dep,
      ded,
      adiantamentos,
      tributosValidos,
      tabelas,
      aplicarInss,
      motivoInss,
      motivoInssValido,
    ],
  )
  const classificacao = useMemo(() => classificarCompetencias(base), [base])
  const fechamentoManual = useMemo(() => montarFechamento(anterior), [anterior])
  const fechamentoHistorico = useMemo(() => (h ? fechamentoRegistrado13o(h) : null), [h])
  const fechamento = fechamentoHistorico?.fechamento ?? fechamentoManual
  const ajuste = useMemo(() => {
    if (h?.ajuste) return null
    if (fechamentoHistorico)
      return comporAjustePosterior13oComTributos({
        ...base,
        fechamentoAnterior: fechamentoHistorico.fechamento,
        tabelasTributos: [fechamentoHistorico.tabela],
        dependentes: fechamentoHistorico.dependentes,
        outrasDeducoesIrrf: fechamentoHistorico.outrasDeducoesIrrf,
        semDescontoInss: fechamentoHistorico.semDescontoInss,
      })
    return fechamentoManual && tributosValidos
      ? comporAjustePosterior13oComTributos({
          ...base,
          fechamentoAnterior: fechamentoManual,
          tabelasTributos: tabelas,
          dependentes: dep!,
          outrasDeducoesIrrf: ded!,
        })
      : null
  }, [base, h?.ajuste, fechamentoHistorico, fechamentoManual, dep, ded, tributosValidos, tabelas])
  const p = primeira.composicao,
    s = h?.quitacao
      ? (h.quitacao.dados.memoria as ComposicaoSegundaComTributos13o)
      : segunda?.composicao,
    a = h?.ajuste ? (h.ajuste.dados.memoria as ComposicaoAjuste13o) : ajuste?.composicao
  const pm = p?.memoria,
    sm = s?.remuneracao.memoria,
    am = a?.memoriaRemuneratoria
  const dez = classificacao.classificacao?.competencias.find((c) => c.mes === 12)
  const proj = base.dataReferenciaYmd < `${base.ano}-12-31`
  const tabela = selecionarTabelaTributos13o(tabelas, `${base.ano}-12`)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Dados identificados automaticamente</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            <Linha titulo="Colaborador" valor={base.nome} />
            <Linha titulo="Admissão" valor={dataBR(base.admissaoYmd)} />
            <Linha titulo="Referência da leitura" valor={dataBR(base.dataReferenciaYmd)} />
            <Linha titulo="Salário da 1ª parcela" valor={reais(p?.salarioReferencia)} />
            <Linha titulo="Salário de dezembro" valor={reais(s?.remuneracao.salarioDezembro)} />
            <Linha titulo="Contracheques encontrados" valor={base.contracheques.length} />
            <Linha titulo="Avos da 1ª parcela" valor={pm ? `${pm.avosUtilizados}/12` : '—'} />
            <Linha titulo="Avos da 2ª parcela" valor={s ? `${s.remuneracao.avos}/12` : '—'} />
            <Linha
              titulo="Tabela tributária atual (simulações)"
              valor={
                tabela
                  ? `${tabela.versao} (${compBR(tabela.competenciaInicio)} a ${compBR(tabela.competenciaFim)})`
                  : '—'
              }
            />
          </div>
          {catalogo.estado === 'carregando' && (
            <Aviso>
              Consultando as tabelas tributárias. Os cálculos tributários atuais aguardam a leitura;
              fechamentos registrados permanecem preservados.
            </Aviso>
          )}
          {catalogo.estado === 'erro' && (
            <Aviso>
              Catálogo tributário indisponível ou inválido. Novos cálculos de INSS, IRRF e saldos
              tributários não serão realizados. Os fechamentos registrados permanecem preservados.
            </Aviso>
          )}
          {catalogo.estado === 'pronto' && !tabela && (
            <Aviso>
              Não há tabela tributária cadastrada para dezembro de {base.ano}. Os tributos não serão
              presumidos como zero.
            </Aviso>
          )}
          {classificacao.erro && <Aviso>{classificacao.erro}</Aviso>}
          {!!classificacao.classificacao?.avisos.length && (
            <Aviso>
              {classificacao.classificacao.avisos.map((v, i) => (
                <p key={i}>{v}</p>
              ))}
            </Aviso>
          )}
          <Memoria titulo="Consultar as 12 competências">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {classificacao.classificacao?.competencias.map((c) => (
                <div
                  key={c.competencia}
                  className={`rounded-md border p-2 text-xs ${
                    c.classificacao === 'preenchida_com_variaveis' ||
                    c.classificacao === 'preenchida_sem_variaveis'
                      ? 'border-emerald-500/25 bg-emerald-500/5'
                      : c.pendenciaExigivel &&
                          !(c.mes === 12 && base.dataReferenciaYmd < `${base.ano}-12-31`)
                        ? 'border-amber-500/30 bg-amber-500/5'
                        : 'bg-muted/30'
                  }`}
                >
                  <p className="font-medium">
                    {MESES[c.mes - 1]} · {ROTULOS[c.classificacao]}
                  </p>
                  {(c.classificacao === 'preenchida_com_variaveis' ||
                    c.classificacao === 'preenchida_sem_variaveis') && (
                    <p className="text-muted-foreground">
                      Comissão {reais(c.comissao)} · DSR {reais(c.dsr)}
                    </p>
                  )}
                  {c.pendenciaExigivel &&
                    (c.mes === 12 && base.dataReferenciaYmd < `${base.ano}-12-31` ? (
                      <p className="text-muted-foreground">Aguardando fechamento de dezembro</p>
                    ) : (
                      <p className="text-amber-700 dark:text-amber-300">
                        Variáveis não confirmadas
                      </p>
                    ))}
                </div>
              ))}
            </div>
          </Memoria>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Premissas tributárias</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Memoria titulo="Configurar premissas da simulação">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo
                id="d13-dep"
                titulo="Dependentes para IRRF"
                valor={dependentes}
                onChange={setDependentes}
                inteiro
              />
              <Campo
                id="d13-ded"
                titulo="Outras deduções legais (R$)"
                valor={deducoes}
                onChange={setDeducoes}
              />
            </div>
            {h?.quitacao ? (
              <p className="text-sm">
                Desconto de INSS no fechamento registrado:{' '}
                {fechamentoHistorico?.semDescontoInss ? 'Não aplicado' : 'Automático'}. Premissa
                congelada.
              </p>
            ) : (
              <div className="space-y-2 rounded-md border p-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={aplicarInss}
                    onChange={(e) => setAplicarInss(e.target.checked)}
                    disabled={pagamentos.ocupado}
                  />
                  Aplicar desconto de INSS
                </label>
                {!aplicarInss && (
                  <>
                    <Label htmlFor="d13-motivo-inss">Justificativa da ausência de retenção</Label>
                    <Input
                      id="d13-motivo-inss"
                      value={motivoInss}
                      onChange={(e) => setMotivoInss(e.target.value)}
                      maxLength={500}
                      disabled={pagamentos.ocupado}
                    />
                    <p className="text-xs text-muted-foreground">
                      O INSS permanece calculado para conferência; não será deduzido do pagamento
                      nem usado como dedução presumida do IRRF. Não significa isenção nem dispensa
                      de recolhimento. Confira com a contabilidade. Informe pelo menos 5 caracteres.
                    </p>
                  </>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Campos vazios significam simulação sem dependentes ou outras deduções. Não são dados
              recuperados do cadastro. Confira as premissas antes de utilizar os resultados.
            </p>
          </Memoria>
        </CardContent>
      </Card>
      <HistoricoPagamentos13o
        key={h?.cabeca ?? 'indisponivel'}
        controle={pagamentos}
        nome={base.nome}
      />
      <div className="grid gap-4 xl:grid-cols-2 items-start">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">1ª parcela</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Estado
              completo={
                !!p &&
                !p.naoDefinitivo &&
                p.totalPrimeiraParcelaCentavos !== null &&
                !p.pendencias.some((x) => x.futura)
              }
              projetado={criterio === 'projetados' && proj}
            />
            <Linha
              titulo="Corte das médias"
              valor={p ? compBR(p.competenciaSalarioReferencia) : '—'}
            />
            <Linha titulo="Avos utilizados" valor={pm ? `${pm.avosUtilizados}/12` : '—'} />
            <Linha titulo="Parte fixa" valor={moeda(pm?.rubricas.fixaCentavos)} />
            <Linha titulo="Reflexo das comissões" valor={moeda(pm?.rubricas.comissaoCentavos)} />
            <Linha titulo="Reflexo do DSR" valor={moeda(pm?.rubricas.dsrCentavos)} />
            <Linha
              titulo="Total simulado"
              valor={moeda(p?.totalPrimeiraParcelaCentavos)}
              destaque
              className={tom(p?.totalPrimeiraParcelaCentavos)}
            />
            <p className="text-xs text-muted-foreground">
              Sem desconto de INSS ou IRRF na primeira parcela regular.
            </p>
            {(primeira.erro || p?.erroCalculo) && <Aviso>{primeira.erro || p?.erroCalculo}</Aviso>}
            <Pendencias itens={p?.pendencias ?? []} />
            <PainelAdiantamentos13o
              key={h?.cabeca ?? 'indisponivel'}
              controle={pagamentos}
              p={p}
              nome={base.nome}
              ano={base.ano}
            />
            <Memoria>
              {pm && (
                <>
                  <Linha titulo="Critério dos avos" valor={pm.criterioDescricao} />
                  <Linha
                    titulo="Avos projetados / adquiridos"
                    valor={`${pm.avosProjetados}/12 · ${pm.avosAdquiridos}/12`}
                  />
                  <Linha
                    titulo="Média de comissões / divisor"
                    valor={`${moeda(pm.medias.comissao.mediaCentavos)} / ${pm.medias.comissao.divisor}`}
                  />
                  <Linha
                    titulo="Média de DSR / divisor"
                    valor={`${moeda(pm.medias.dsr.mediaCentavos)} / ${pm.medias.dsr.divisor}`}
                  />
                  <Linha
                    titulo="Total de comissões"
                    valor={moeda(pm.medias.comissao.totalCentavos)}
                  />
                  <Linha titulo="Total de DSR" valor={moeda(pm.medias.dsr.totalCentavos)} />
                </>
              )}
              {p && (
                <Competencias
                  itens={p.competenciasUtilizadas.filter(
                    (c) => c.competencia <= p.competenciaSalarioReferencia,
                  )}
                />
              )}
            </Memoria>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">2ª parcela</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {h?.quitacao ? (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                Fechamento registrado · memória original preservada
              </div>
            ) : (
              <Estado completo={!!s?.matematicamenteCompleto && !adInvalido} projetado={proj} />
            )}
            {/* B2b: grupos da segunda parcela — apuração integral × saldo. */}
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Apuração integral do 13º salário
            </p>
            <Linha titulo="Parte fixa integral" valor={moeda(sm?.rubricas.fixaCentavos)} />
            <Linha
              titulo="Reflexo integral das comissões"
              valor={moeda(sm?.rubricas.comissaoCentavos)}
            />
            <Linha titulo="Reflexo integral do DSR" valor={moeda(sm?.rubricas.dsrCentavos)} />
            <Linha titulo="13º salário bruto integral" valor={moeda(s?.brutoCentavos)} destaque />
            <div className="border-t" role="presentation" />
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Apuração do saldo da segunda parcela
            </p>
            {s?.memoriaTributaria?.semDescontoInss && (
              <>
                <Linha
                  titulo="INSS calculado (não retido)"
                  valor={moeda(s.memoriaTributaria.inss?.totalInssCentavos)}
                />
                <p className="text-xs text-muted-foreground">
                  Não retenção: {s.memoriaTributaria.semDescontoInss.justificativa}
                </p>
              </>
            )}
            <Linha titulo="INSS descontado" valor={moeda(s?.inssCentavos)} />
            <Linha titulo="IRRF" valor={moeda(s?.irrfCentavos)} />
            <Linha
              titulo="Líquido antes dos adiantamentos"
              valor={moeda(s?.liquidoSemAdiantamentosCentavos)}
            />
            {h?.quitacao ? (
              <>
                <Linha
                  titulo="Adiantamentos deduzidos no fechamento"
                  valor={moeda(s?.totalAdiantamentosSimuladosCentavos)}
                />
                <Linha
                  titulo="Tabela utilizada no fechamento"
                  valor={h.quitacao.dados.tabela.versao}
                />
              </>
            ) : (
              <>
                {modoAdiantamentos === 'registrados' ? (
                  <>
                    <Linha
                      titulo="Total de adiantamentos registrados"
                      valor={moeda(h?.totalAdiantamentosCentavos)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Deduzidos automaticamente do 13º. A simulação manual não substitui pagamentos
                      registrados.
                    </p>
                  </>
                ) : (
                  <>
                    {h && (
                      <label className="flex gap-2 items-start text-sm">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={ausenciaConfirmada}
                          disabled={pagamentos.ocupado}
                          onChange={(e) => {
                            setAusenciaConfirmadaEm(e.target.checked ? h : null)
                            setAdiantamento('')
                          }}
                        />{' '}
                        <span>Confirmo que não houve nenhum adiantamento efetivamente pago.</span>
                      </label>
                    )}
                    {modoAdiantamentos === 'ausencia_confirmada' ? (
                      <Linha
                        titulo="Ausência de adiantamentos confirmada para este cálculo"
                        valor={moeda(0)}
                      />
                    ) : (
                      <>
                        <Campo
                          id="d13-ad"
                          titulo="Total de adiantamentos simulados (R$)"
                          valor={adiantamento}
                          onChange={setAdiantamento}
                          placeholder="Informe o valor"
                        />
                        <p className="text-xs text-muted-foreground">
                          Apenas simulação. Para registrar a quitação, registre os pagamentos
                          efetivos ou confirme expressamente sua ausência. Informar zero aqui não
                          confirma ausência.
                        </p>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            <Linha
              titulo={
                h?.quitacao
                  ? 'Saldo líquido quitado — registrado'
                  : 'Saldo líquido da segunda parcela — simulação'
              }
              valor={!h?.quitacao && adInvalido ? '—' : moeda(s?.saldoLiquidoSimuladoCentavos)}
              destaque
              className={tom(!h?.quitacao && adInvalido ? null : s?.saldoLiquidoSimuladoCentavos)}
            />
            {!h?.quitacao && modoAdiantamentos === 'simulacao' && ad === null && !adInvalido && (
              <p className="text-xs text-muted-foreground">
                Saldo não calculado: adiantamento não informado.
              </p>
            )}
            <PainelQuitacao13o
              key={h?.cabeca ?? 'indisponivel'}
              controle={pagamentos}
              s={s}
              tabela={tabela}
              modo={modoAdiantamentos}
              nome={base.nome}
              ano={base.ano}
            />
            {s?.saldoNegativo && (
              <Aviso>Saldo negativo apenas simulado. Não gera cobrança ou compensação.</Aviso>
            )}
            {!h?.quitacao && !tributosValidos && (
              <Aviso>
                Corrija as premissas tributárias para calcular a segunda parcela e o ajuste.
              </Aviso>
            )}
            {!h?.quitacao && (segunda?.erro || s?.remuneracao.erroCalculo || s?.erroTributos) && (
              <Aviso>{segunda?.erro || s?.remuneracao.erroCalculo || s?.erroTributos}</Aviso>
            )}
            <Pendencias itens={s?.pendencias ?? []} />
            {!!s?.remuneracao.pendenciasInformativas.length && (
              <p className="text-xs text-muted-foreground">
                Informações adicionais:{' '}
                {s.remuneracao.pendenciasInformativas
                  .map((x) => `${compBR(x.competencia)}: ${x.motivo}`)
                  .join(' · ')}
              </p>
            )}
            <Memoria>
              {sm && (
                <>
                  <Linha titulo="Avos" valor={`${sm.avosDevidos}/12`} />
                  <Linha titulo="Salário de dezembro" valor={moeda(sm.salarioDezembroCentavos)} />
                  <Linha titulo="Soma de comissões" valor={moeda(sm.totais.comissaoCentavos)} />
                  <Linha titulo="Soma de DSR" valor={moeda(sm.totais.dsrCentavos)} />
                  <Linha titulo="Divisor das variáveis" valor={sm.divisores.reflexoVariaveis} />
                </>
              )}
              {s && <Competencias itens={s.remuneracao.competenciasUtilizadas} />}
              <Tributos inss={s?.memoriaTributaria?.inss} irrf={s?.memoriaTributaria?.irrf} />
            </Memoria>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Ajuste posterior das variáveis de dezembro</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Linha
            titulo="Dezembro"
            valor={
              h?.ajuste && a
                ? ROTULOS[a.dezembro.classificacao]
                : dez
                  ? ROTULOS[dez.classificacao]
                  : '—'
            }
          />
          {!h?.ajuste &&
            dez &&
            (dez.classificacao === 'vazia' ||
              dez.classificacao === 'ausente' ||
              dez.classificacao === 'futura') && (
              <Aviso>
                Dezembro ainda não está disponível para um ajuste definitivo. Não será interpretado
                como variável zero.
              </Aviso>
            )}
          {fechamentoHistorico && (
            <div className="rounded-md border p-3 space-y-1">
              <p className="font-medium text-sm">
                Fechamento da segunda parcela recuperado automaticamente
              </p>
              <Linha
                titulo="Comissões até novembro (original)"
                valor={reais(fechamentoHistorico.fechamento.comissoesAnteriores.somaAteNovembro)}
              />
              <Linha
                titulo="Reflexo original das comissões"
                valor={reais(fechamentoHistorico.fechamento.comissoesAnteriores.reflexoApurado)}
              />
              <Linha
                titulo="DSR até novembro (original)"
                valor={reais(fechamentoHistorico.fechamento.dsrAnteriores.somaAteNovembro)}
              />
              <Linha
                titulo="Reflexo original do DSR"
                valor={reais(fechamentoHistorico.fechamento.dsrAnteriores.reflexoApurado)}
              />
              <Linha
                titulo="13º bruto original"
                valor={reais(fechamentoHistorico.fechamento.decimoBrutoOriginal)}
              />
              <Linha
                titulo="INSS retido"
                valor={reais(fechamentoHistorico.fechamento.inssAnteriormenteRetido)}
              />
              <Linha
                titulo="IRRF retido"
                valor={reais(fechamentoHistorico.fechamento.irrfAnteriormenteRetido)}
              />
              <Linha
                titulo="Tabela tributária preservada"
                valor={fechamentoHistorico.tabela.versao}
              />
              <Linha
                titulo="Dependentes / outras deduções"
                valor={`${fechamentoHistorico.dependentes} / ${reais(fechamentoHistorico.outrasDeducoesIrrf)}`}
              />
              <p className="text-xs text-muted-foreground">
                As premissas do fechamento original são preservadas. As alterações nas premissas da
                simulação acima não modificam o ajuste.
              </p>
            </div>
          )}
          {fechamentoHistorico && !h?.ajuste && !dezembroConferido13o(base) && (
            <Aviso>
              O registro definitivo aguarda o encerramento do ano e a conferência do contracheque de
              dezembro. Valores parciais não constituem saldo a cobrar ou pagar.
            </Aviso>
          )}
          {fechamentoHistorico &&
            !h?.ajuste &&
            h?.quitacao?.dados.memoria.remuneracao.admissaoYmd !== base.admissaoYmd && (
              <Aviso>
                A admissão atual diverge da registrada no fechamento. Concilie o histórico antes de
                registrar o ajuste.
              </Aviso>
            )}
          {!fechamentoHistorico && (
            <Memoria titulo="Informar fechamento anterior para simulação">
              <p className="text-sm text-muted-foreground">
                Informe os valores do fechamento original. Eles não são reconstruídos a partir dos
                contracheques atuais nem preenchidos automaticamente pela segunda parcela acima.
                Divisor original das variáveis: 11.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CAMPOS_ANTERIOR.map(([k, t]) => (
                  <Campo
                    key={k}
                    id={`d13-ant-${k}`}
                    titulo={t}
                    valor={anterior[k]}
                    onChange={(v) => setAnterior((prev) => ({ ...prev, [k]: v }))}
                  />
                ))}
              </div>
              {!fechamento && (
                <p className="text-xs text-muted-foreground">
                  Preencha os sete valores, inclusive zeros explícitos, para simular o ajuste. Os
                  campos não são salvos.
                </p>
              )}
            </Memoria>
          )}
          {(fechamento || h?.ajuste) && (
            <>
              {h?.ajuste ? (
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  Memória do ajuste registrado — preservada
                </p>
              ) : (
                <Estado completo={!!a?.matematicamenteCompleto} projetado={proj} />
              )}
              <div className="grid gap-x-6 sm:grid-cols-2">
                <Linha
                  titulo="Reflexo definitivo das comissões"
                  valor={moeda(am?.reflexosRevisados.comissao.reflexoCentavos)}
                />
                <Linha
                  titulo="Reflexo definitivo do DSR"
                  valor={moeda(am?.reflexosRevisados.dsr.reflexoCentavos)}
                />
                <Linha
                  titulo="Diferença de comissões"
                  valor={moeda(am?.diferencas.comissaoCentavos)}
                />
                <Linha titulo="Diferença de DSR" valor={moeda(am?.diferencas.dsrCentavos)} />
                <Linha titulo="Ajuste bruto" valor={moeda(a?.ajusteBrutoCentavos)} />
                <Linha titulo="13º bruto revisado" valor={moeda(a?.brutoRevisadoCentavos)} />
                {a?.memoriaTributaria?.semDescontoInss && (
                  <Linha
                    titulo="INSS revisado calculado (não retido)"
                    valor={moeda(a.memoriaTributaria.inssRevisado?.totalInssCentavos)}
                  />
                )}
                <Linha titulo="INSS revisado descontado" valor={moeda(a?.inssRevisadoCentavos)} />
                <Linha titulo="IRRF revisado" valor={moeda(a?.irrfRevisadoCentavos)} />
                <Linha titulo="Diferença de INSS" valor={moeda(a?.diferencaInssCentavos)} />
                <Linha titulo="Diferença de IRRF" valor={moeda(a?.diferencaIrrfCentavos)} />
              </div>
              <Linha
                titulo={h?.ajuste ? 'Ajuste líquido registrado' : 'Ajuste líquido simulado'}
                valor={moeda(a?.ajusteLiquidoSimuladoCentavos)}
                destaque
                className={tom(a?.ajusteLiquidoSimuladoCentavos)}
              />
              {(ajuste?.erro || a?.erroCalculo || a?.erroTributos) && (
                <Aviso>{ajuste?.erro || a?.erroCalculo || a?.erroTributos}</Aviso>
              )}
              <Pendencias
                itens={[...(a?.pendenciasCompetencias ?? []), ...(a?.pendencias ?? [])]}
              />
              <Memoria>
                {am && (
                  <>
                    <Linha
                      titulo="Comissões anuais"
                      valor={moeda(am.totaisAnuais.comissaoCentavos)}
                    />
                    <Linha titulo="DSR anual" valor={moeda(am.totaisAnuais.dsrCentavos)} />
                    <Linha
                      titulo="Divisor definitivo"
                      valor={am.reflexosRevisados.comissao.divisor}
                    />
                  </>
                )}
                {a && <Competencias itens={a.competenciasUtilizadas} />}
                <Tributos
                  inss={a?.memoriaTributaria?.inssRevisado}
                  irrf={a?.memoriaTributaria?.irrfRevisado}
                />
              </Memoria>
            </>
          )}
          <PainelAjuste13o controle={pagamentos} a={a} base={base} />
          <p className="text-xs text-muted-foreground">
            {fechamentoHistorico
              ? 'O sistema apenas registra fatos efetivos após confirmação expressa. Não movimenta dinheiro nem realiza descontos automáticos.'
              : 'Sem quitação registrada, o fechamento manual serve apenas para simulação. Não é possível registrar um ajuste.'}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

/** Remontado por vínculo/ano/revisão: nenhuma resposta antiga pode aparecer na seleção nova. */
function Leitura({
  vinculoId,
  ano,
  mes,
  criterio,
  catalogo,
}: {
  vinculoId: string
  ano: number
  mes: number
  criterio: CriterioAvosComposicao
  catalogo: EstadoCatalogo13o
}) {
  const [resultado, setResultado] = useState<ResultadoBase13o | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    let ativo = true
    void carregarBase13o({ vinculoId, ano })
      .then((r) => {
        if (ativo) setResultado(r)
      })
      .catch(() => {
        if (ativo) setErro(true)
      })
    return () => {
      ativo = false
    }
  }, [vinculoId, ano])
  if (erro)
    return (
      <Aviso>
        Não foi possível carregar a base. Utilize Atualizar dados para tentar novamente.
      </Aviso>
    )
  if (!resultado)
    return (
      <p role="status" className="flex gap-2 items-center text-sm text-muted-foreground py-4">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Carregando dados do 13º…
      </p>
    )
  if (!resultado.ok)
    return <Aviso>{resultado.erro} Utilize Atualizar dados para tentar novamente.</Aviso>
  return <Simulacao base={resultado.base} mes={mes} criterio={criterio} catalogo={catalogo} />
}

export default function DecimoTerceiro({
  participantes,
}: {
  participantes: ParticipanteResolvido[]
}) {
  const [vinculo, setVinculo] = useState('')
  const [anoTexto, setAnoTexto] = useState(getLocalTodayYMD().slice(0, 4))
  const [mes, setMes] = useState(MES_PAGAMENTO_PADRAO)
  const [criterio, setCriterio] = useState<CriterioAvosComposicao>('projetados')
  const [revisao, setRevisao] = useState(0)
  const catalogo = useCatalogoTributos13o(revisao)
  const selecionado = participantes.some((p) => p.vinculoId === vinculo) ? vinculo : ''
  const ano = /^\d{4}$/.test(anoTexto) ? Number(anoTexto) : 0
  const anoValido = ano >= 1900 && ano <= 2999
  return (
    <section className="space-y-4" aria-label="13º salário">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex flex-wrap gap-2 items-center justify-between">
            <span>13º salário — cálculo e pagamentos</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRevisao((n) => n + 1)}
            >
              <RefreshCw className="h-4 w-4 mr-1" aria-hidden /> Atualizar dados
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="d13-colaborador">Colaborador</Label>
              <Select
                value={selecionado}
                onValueChange={setVinculo}
                disabled={!participantes.length}
              >
                <SelectTrigger id="d13-colaborador">
                  <SelectValue placeholder="Selecione…" />
                </SelectTrigger>
                <SelectContent>
                  {participantes.map((p) => (
                    <SelectItem key={p.vinculoId} value={p.vinculoId}>
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d13-ano">Ano de referência</Label>
              <Input
                id="d13-ano"
                inputMode="numeric"
                maxLength={4}
                value={anoTexto}
                onChange={(e) => setAnoTexto(e.target.value)}
                aria-invalid={!anoValido}
              />
              {!anoValido && (
                <p className="text-xs text-destructive">Informe um ano entre 1900 e 2999.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d13-mes">Mês da 1ª parcela</Label>
              <Select value={String(mes)} onValueChange={(v) => setMes(Number(v))}>
                <SelectTrigger id="d13-mes">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MESES.slice(1, 11).map((nome, i) => (
                    <SelectItem key={i + 2} value={String(i + 2)}>
                      {nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="d13-avos">Critério dos avos da 1ª parcela</Label>
              <Select
                value={criterio}
                onValueChange={(v) => setCriterio(v === 'adquiridos' ? 'adquiridos' : 'projetados')}
              >
                <SelectTrigger id="d13-avos">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="projetados">Projetados até dezembro</SelectItem>
                  <SelectItem value="adquiridos">Adquiridos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Cálculo matematicamente completo não representa confirmação de pagamento ou validação
            financeira. Atualize os dados antes de confirmar pagamentos. Alterar colaborador, ano ou
            atualizar dados limpa os valores informados para simulação; registros confirmados
            permanecem no histórico.
          </p>
        </CardContent>
      </Card>
      <CatalogoTributos13o catalogo={catalogo} atualizar={() => setRevisao((n) => n + 1)} />
      {selecionado && anoValido ? (
        <Leitura
          key={`${selecionado}-${ano}-${revisao}`}
          vinculoId={selecionado}
          ano={ano}
          mes={mes}
          criterio={criterio}
          catalogo={catalogo}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          {participantes.length
            ? 'Selecione um colaborador e um ano válido para carregar os dados.'
            : 'Não há participantes ativos disponíveis.'}
        </p>
      )}
    </section>
  )
}
