/** B3.2 — confirmação explícita de fatos financeiros; nenhuma movimentação bancária. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import {
  imprimirDocumento13o,
  prepararDocumentoAntesPagamento13o,
  imprimirDocumentoAntesPagamento13o,
  type EmissaoAntesPagamento13o,
} from '@/lib/ccImpressao13o'
import { ConfirmacaoContracheques, useConfirmacaoContracheques } from './ConfirmacaoContracheques'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarCentavos, mascaraCentavos, mascaraParaCentavos } from '@/lib/ccContracheque'
import type {
  Composicao13o,
  ComposicaoAjuste13o,
  ComposicaoSegundaComTributos13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import type { Base13o } from '@/lib/ccDecimoTerceiroBase'
import type { TabelaTributos13o } from '@/lib/ccTributosDecimo'
import {
  dataEfetivaValida,
  memoriaAdiantamento13o,
  podeQuitar13o,
  podeRegistrarAjuste13o,
  naturezaAjuste13o,
  type ModoAdiantamentos13o,
} from '@/lib/ccInterfacePagamentos13o'
import {
  listarEventos13o,
  registrarEvento13o,
  type HistoricoEventos13o,
  type IdentidadeEventos13o,
  type SolicitacaoEvento13o,
} from '@/services/ccEventos13o'

const hojeBR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
const moeda = (n: number) => formatarCentavos(n)
const dataBR = (s: string) => s.split('-').reverse().join('/')
const mensagem = (e: unknown) => (e instanceof Error ? e.message : 'Operação não confirmada.')
const TIPOS = {
  adiantamento: 'Adiantamento',
  quitacao: 'Quitação da 2ª parcela',
  ajuste: 'Ajuste posterior',
  anulacao: 'Anulação administrativa',
} as const

type EstadoHistorico =
  | { estado: 'carregando' | 'erro'; historico: null }
  | { estado: 'pronto'; historico: HistoricoEventos13o }
export function usePagamentos13o(i: IdentidadeEventos13o) {
  const [estado, setEstado] = useState<EstadoHistorico>({ estado: 'carregando', historico: null })
  const [revisao, setRevisao] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const trava = useRef(false)
  const montado = useRef(false)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  useEffect(() => {
    let ativo = true
    setEstado({ estado: 'carregando', historico: null })
    void listarEventos13o(i)
      .then((h) => {
        if (ativo) setEstado({ estado: 'pronto', historico: h })
      })
      .catch(() => {
        if (ativo) setEstado({ estado: 'erro', historico: null })
      })
    return () => {
      ativo = false
    }
  }, [i.vinculoId, i.funcionarioId, i.ano, revisao])
  const atualizar = () => {
    if (trava.current) return
    setEstado({ estado: 'carregando', historico: null })
    setRevisao((n) => n + 1)
  }
  const gravar = async (pedido: SolicitacaoEvento13o) => {
    if (trava.current || estado.estado !== 'pronto') return false
    trava.current = true
    setOcupado(true)
    setAviso('')
    try {
      const h = await registrarEvento13o(estado.historico, pedido)
      if (montado.current) {
        setEstado({ estado: 'pronto', historico: h })
        setAviso(
          'Registro confirmado no histórico. Nenhuma movimentação bancária foi realizada pelo sistema.',
        )
      }
      return true
    } catch (e) {
      if (montado.current) {
        setAviso(
          `${mensagem(e)} Confira o histórico recarregado antes de qualquer nova tentativa. Não houve reenvio automático.`,
        )
        setEstado({ estado: 'carregando', historico: null })
        setRevisao((n) => n + 1)
      }
      return false
    } finally {
      trava.current = false
      if (montado.current) setOcupado(false)
    }
  }
  return { ...estado, ocupado, aviso, atualizar, gravar }
}
export type ControlePagamentos13o = ReturnType<typeof usePagamentos13o>
function BotaoImprimir13o({
  controle,
  eventoId,
}: {
  controle: ControlePagamentos13o
  eventoId: string
}) {
  const { toast } = useToast()
  const h = controle.historico
  if (
    controle.estado !== 'pronto' ||
    !h ||
    !h.ativos.some((e) => e.id === eventoId && e.tipo !== 'anulacao')
  )
    return null
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={controle.ocupado}
      onClick={() => {
        if (controle.ocupado || controle.estado !== 'pronto') return
        try {
          imprimirDocumento13o(h, eventoId)
        } catch (e) {
          toast({
            title: 'Não foi possível imprimir',
            description: mensagem(e),
            variant: 'destructive',
          })
        }
      }}
    >
      <Printer className="h-4 w-4 mr-2" />
      Imprimir / Salvar PDF
    </Button>
  )
}
/** Imprimir é leitura; nenhuma autorização de pagamento é criada ou consumida. */
function BotaoImprimirAntesPagamento13o({
  controle,
  emissao,
}: {
  controle: ControlePagamentos13o
  emissao: EmissaoAntesPagamento13o
}) {
  const { toast } = useToast()
  const h = controle.historico
  if (!h || controle.estado !== 'pronto') return null
  let erro = ''
  try {
    prepararDocumentoAntesPagamento13o(h, emissao)
  } catch (e) {
    erro = mensagem(e)
  }
  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={controle.ocupado || !!erro}
        onClick={() => {
          if (controle.ocupado || controle.estado !== 'pronto' || erro) return
          try {
            imprimirDocumentoAntesPagamento13o(h, emissao)
          } catch (e) {
            toast({
              title: 'Não foi possível imprimir',
              description: mensagem(e),
              variant: 'destructive',
            })
          }
        }}
      >
        <Printer className="h-4 w-4 mr-2" /> Imprimir / Salvar PDF
      </Button>
      {erro ? (
        <p className="text-xs text-muted-foreground">{erro}</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Confira os valores antes de imprimir. A emissão não registra pagamento.
        </p>
      )}
    </div>
  )
}
function AvisoHistorico({ controle }: { controle: ControlePagamentos13o }) {
  if (controle.estado === 'pronto') return null
  return (
    <div role="status" className="rounded-md border p-3 text-sm text-muted-foreground space-y-2">
      <p>
        {controle.estado === 'carregando'
          ? 'Consultando os pagamentos registrados…'
          : 'Histórico indisponível ou inconsistente. Nenhum registro de pagamento pode ser confirmado. Os valores atuais são apenas simulações.'}
      </p>
      {controle.estado === 'erro' && (
        <Button type="button" variant="outline" size="sm" onClick={controle.atualizar}>
          Tentar novamente
        </Button>
      )}
    </div>
  )
}
function Data({
  id,
  data,
  setData,
  min,
}: {
  id: string
  data: string
  setData: (s: string) => void
  min: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Data efetiva</Label>
      <Input
        id={id}
        type="date"
        value={data}
        min={min}
        max={hojeBR()}
        onChange={(e) => setData(e.target.value)}
      />
    </div>
  )
}
function Motivo({
  id,
  valor,
  setValor,
  titulo,
}: {
  id: string
  valor: string
  setValor: (s: string) => void
  titulo: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{titulo}</Label>
      <textarea
        id={id}
        className="w-full rounded-md border bg-background p-2 text-sm"
        rows={2}
        maxLength={2000}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
      />
    </div>
  )
}
function Confirmacao({
  id,
  checked,
  onChange,
  children,
}: {
  id: string
  checked: boolean
  onChange: (b: boolean) => void
  children: ReactNode
}) {
  return (
    <label htmlFor={id} className="flex items-start gap-2 text-sm">
      <input
        id={id}
        type="checkbox"
        className="mt-1"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}
function operacao() {
  return globalThis.crypto.randomUUID()
}
function comuns(nome: string) {
  return { versao: 1 as const, nome: nome.trim(), confirmado: true as const }
}

export function PainelAdiantamentos13o({
  controle,
  p,
  nome,
  ano,
}: {
  controle: ControlePagamentos13o
  p: Composicao13o | null | undefined
  nome: string
  ano: number
}) {
  const h = controle.historico
  const [aberto, setAberto] = useState(false)
  const [valor, setValor] = useState('')
  const [data, setData] = useState('')
  const [justificativa, setJustificativa] = useState('')
  const [localErro, setLocalErro] = useState('')
  const centavos = mascaraParaCentavos(valor)
  const memoria = memoriaAdiantamento13o(p, data)
  const divergente = !memoria || centavos !== memoria.totalPrimeiraParcelaCentavos
  const pronto =
    !!h &&
    !h.quitacao &&
    !controle.ocupado &&
    centavos !== null &&
    Number.isSafeInteger(centavos) &&
    centavos > 0 &&
    centavos <= 100000000000 &&
    dataEfetivaValida(data, hojeBR(), ano, true) &&
    (!divergente || justificativa.trim().length >= 5)
  const abrir = () => {
    setValor(
      !h?.adiantamentos.length && p?.totalPrimeiraParcelaCentavos != null
        ? moeda(p.totalPrimeiraParcelaCentavos)
        : '',
    )
    setData('')
    setJustificativa('')
    setLocalErro('')
    setAberto(true)
  }
  const dialogo = useConfirmacaoContracheques<'registrar'>(
    JSON.stringify([
      h,
      controle.estado,
      controle.ocupado,
      nome,
      ano,
      aberto,
      p,
      data,
      valor,
      justificativa,
      hojeBR(),
    ]),
    !pronto || !aberto,
  )
  const confirmar = async (aceite = false) => {
    if (!pronto || centavos === null || !h) return
    if (!aceite) {
      dialogo.solicitar('registrar', {
        titulo: 'Confirmar adiantamento',
        descricao: `Registrar pagamento efetivamente realizado?\n${nome} — ${ano}\n${moeda(centavos)} em ${dataBR(data)}.\nO registro é permanente e afeta também o ambiente publicado. Nenhuma transferência será feita.`,
        destrutivo: false,
      })
      return
    }
    try {
      const ok = await controle.gravar({
        tipo: 'adiantamento',
        operacao: operacao(),
        dataEfetiva: data,
        valorCentavos: centavos,
        motivo: 'Registro de adiantamento efetivamente pago',
        dados: {
          ...comuns(nome),
          memoria,
          justificativaDivergencia: divergente ? justificativa.trim() : '',
        },
      })
      if (ok) setAberto(false)
    } catch (e) {
      setLocalErro(mensagem(e))
    }
  }
  return (
    <div className="border-t pt-3 space-y-3">
      <ConfirmacaoContracheques
        dados={dialogo.dados}
        cancelar={dialogo.cancelar}
        confirmar={() => {
          if (dialogo.aceitar() === 'registrar') void confirmar(true)
        }}
      />
      <p className="font-semibold text-sm">Pagamentos da primeira parcela / adiantamentos</p>
      <AvisoHistorico controle={controle} />
      {h && (
        <>
          {h.adiantamentos.length ? (
            <div className="rounded-md border border-emerald-500/30 p-3 space-y-2">
              <p className="font-medium text-sm text-emerald-700 dark:text-emerald-400">
                Adiantamentos registrados — {moeda(h.totalAdiantamentosCentavos)}
              </p>
              {h.adiantamentos.map((e) => (
                <div key={e.id} className="text-sm border-t pt-2">
                  <div className="flex justify-between gap-2">
                    <span>Pago em {dataBR(e.data_efetiva)}</span>
                    <strong>{moeda(e.valor_centavos)}</strong>
                  </div>
                  {e.dados.memoria && (
                    <p className="text-xs text-muted-foreground">
                      Cálculo preservado: {moeda(e.dados.memoria.totalPrimeiraParcelaCentavos)}
                    </p>
                  )}
                  <BotaoImprimir13o controle={controle} eventoId={e.id} />
                  {e.dados.justificativaDivergencia && (
                    <p className="text-xs break-words">
                      Justificativa: {e.dados.justificativaDivergencia}
                    </p>
                  )}
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Os pagamentos registrados não mudam quando a simulação é recalculada.
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhum adiantamento registrado. Isso não comprova ausência de pagamentos.
            </p>
          )}
          {!h.quitacao && !h.adiantamentos.length && (
            <BotaoImprimirAntesPagamento13o
              controle={controle}
              emissao={{ tipo: 'adiantamento', nome, ano, p }}
            />
          )}
          {!h.quitacao && !aberto && (
            <Button type="button" className="w-full" disabled={controle.ocupado} onClick={abrir}>
              {h.adiantamentos.length
                ? 'Registrar outro adiantamento'
                : 'Confirmar pagamento da 1ª parcela'}
            </Button>
          )}
          {!h.quitacao && aberto && (
            <fieldset disabled={controle.ocupado} className="rounded-md border p-3 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="d13-pg-valor">Valor efetivamente pago</Label>
                <Input
                  id="d13-pg-valor"
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => {
                    if (
                      /^[\dR$\s,.]*$/.test(e.target.value) &&
                      e.target.value.replace(/\D/g, '').length <= 11
                    )
                      setValor(mascaraCentavos(e.target.value))
                  }}
                  placeholder="Informe o valor"
                />
              </div>
              <Data id="d13-pg-data" data={data} setData={setData} min={`${ano}-01-01`} />
              {divergente && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Valor diferente do cálculo disponível, data em outro mês ou memória incompleta.
                    Informe o motivo para registrar o pagamento histórico.
                  </p>
                  <Motivo
                    id="d13-pg-just"
                    valor={justificativa}
                    setValor={setJustificativa}
                    titulo="Justificativa obrigatória"
                  />
                </>
              )}
              <p className="text-xs text-muted-foreground">
                Confirme apenas valor e data realmente pagos. A simulação acima não é um comprovante
                de pagamento.
              </p>
              {localErro && (
                <p role="alert" className="text-sm text-destructive">
                  {localErro}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={!pronto} onClick={() => void confirmar()}>
                  Confirmar registro
                </Button>
                <Button type="button" variant="outline" onClick={() => setAberto(false)}>
                  Cancelar
                </Button>
              </div>
            </fieldset>
          )}
          {h.quitacao && (
            <p className="text-xs text-muted-foreground">
              Quitação registrada. Novos adiantamentos estão bloqueados.
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function PainelQuitacao13o({
  controle,
  s,
  tabela,
  modo,
  nome,
  ano,
}: {
  controle: ControlePagamentos13o
  s: ComposicaoSegundaComTributos13o | null | undefined
  tabela: TabelaTributos13o | null | undefined
  modo: ModoAdiantamentos13o
  nome: string
  ano: number
}) {
  const h = controle.historico
  const [data, setData] = useState('')
  const [aberto, setAberto] = useState(false)
  const [confirmado, setConfirmado] = useState(false)
  const [localErro, setLocalErro] = useState('')
  const habilitado = podeQuitar13o(h, modo, s, tabela) && !controle.ocupado
  const saldo = s?.saldoLiquidoSimuladoCentavos
  const dataOk =
    dataEfetivaValida(data, hojeBR(), ano) &&
    !!h &&
    h.adiantamentos.every((e) => e.data_efetiva <= data)
  // A autorização é vinculada à memória, tabela, histórico e data exibidos, não a um checkbox antigo.
  const chave = JSON.stringify([h?.cabeca, s, tabela, data, modo])
  const [autorizacao, setAutorizacao] = useState('')
  const autorizado = confirmado && autorizacao === chave
  const dialogo = useConfirmacaoContracheques<'registrar'>(
    JSON.stringify([
      h,
      controle.estado,
      controle.ocupado,
      nome,
      ano,
      aberto,
      s,
      tabela,
      modo,
      data,
      confirmado,
      autorizacao,
      hojeBR(),
    ]),
    !habilitado || !dataOk || !autorizado || !aberto,
  )
  const confirmar = async (aceite = false) => {
    if (!habilitado || !dataOk || !autorizado || !h || !s || !tabela || saldo == null) return
    if (!aceite) {
      dialogo.solicitar('registrar', {
        titulo: 'Confirmar quitação',
        descricao: `Registrar a quitação efetiva do 13º?\n${nome} — ${ano}\n${moeda(saldo)} em ${dataBR(data)}.\n${s.memoriaTributaria?.semDescontoInss ? `INSS não retido: ${s.memoriaTributaria.semDescontoInss.justificativa}. Não representa isenção.\n` : ''}O cálculo e a tabela serão preservados. Isso afeta também a produção; não realiza transferência.`,
        destrutivo: false,
      })
      return
    }
    try {
      const ok = await controle.gravar({
        tipo: 'quitacao',
        operacao: operacao(),
        dataEfetiva: data,
        valorCentavos: saldo,
        motivo: 'Registro de quitação efetivamente realizada',
        dados: {
          ...comuns(nome),
          memoria: s,
          tabela,
          adiantamentosIds: h.adiantamentos.map((e) => e.id),
          semAdiantamentosConfirmado: modo === 'ausencia_confirmada',
        },
      })
      if (ok) setAberto(false)
    } catch (e) {
      setLocalErro(mensagem(e))
    }
  }
  if (!h) return null
  if (h.quitacao)
    return (
      <div className="rounded-md border border-emerald-500/30 p-3 space-y-1">
        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
          {h.quitacao.valor_centavos === 0
            ? 'Quitação sem saldo registrada'
            : 'Pagamento da segunda parcela registrado'}
        </p>
        <p className="text-sm">
          {moeda(h.quitacao.valor_centavos)} · {dataBR(h.quitacao.data_efetiva)}
        </p>
        <p className="text-xs text-muted-foreground">
          Fechamento congelado. Alterações posteriores não modificam estes valores.
        </p>
        <BotaoImprimir13o controle={controle} eventoId={h.quitacao.id} />
      </div>
    )
  return (
    <div className="border-t pt-3 space-y-3">
      <ConfirmacaoContracheques
        dados={dialogo.dados}
        cancelar={dialogo.cancelar}
        confirmar={() => {
          if (dialogo.aceitar() === 'registrar') void confirmar(true)
        }}
      />
      <BotaoImprimirAntesPagamento13o
        controle={controle}
        emissao={{ tipo: 'quitacao', nome, ano, s, tabela, modo }}
      />
      {!aberto && (
        <Button
          type="button"
          className="w-full"
          disabled={!habilitado}
          onClick={() => {
            setData('')
            setConfirmado(false)
            setAutorizacao('')
            setLocalErro('')
            setAberto(true)
          }}
        >
          Confirmar pagamento da 2ª parcela
        </Button>
      )}
      {!habilitado && (
        <p className="text-xs text-muted-foreground">
          Para registrar a quitação, confira o cálculo completo, a tabela aplicável e os
          adiantamentos efetivos (ou confirme expressamente sua ausência). Saldo negativo exige
          conciliação.
        </p>
      )}
      {aberto && (
        <fieldset className="rounded-md border p-3 space-y-3" disabled={controle.ocupado}>
          <p className="text-sm font-semibold">
            Saldo efetivamente quitado: {saldo == null ? '—' : moeda(saldo)}
          </p>
          <p className="text-xs text-muted-foreground">
            Se o valor pago divergir do saldo, não confirme. Concilie as informações primeiro. Saldo
            zero significa quitação sem movimentação.
          </p>
          <Data id="d13-q-data" data={data} setData={setData} min={`${ano}-01-01`} />
          <p className="text-xs">
            Dependentes: {s?.memoriaTributaria?.irrf?.deducoesLegais.dependentesQuantidade ?? '—'} ·
            Outras deduções:{' '}
            {s?.memoriaTributaria?.irrf?.deducoesLegais.outrasCentavos == null
              ? '—'
              : moeda(s.memoriaTributaria.irrf.deducoesLegais.outrasCentavos)}{' '}
            · Tabela: {tabela?.versao ?? '—'}
          </p>
          <Confirmacao
            id="d13-q-conf"
            checked={autorizado}
            onChange={(v) => {
              setConfirmado(v)
              setAutorizacao(v ? chave : '')
            }}
          >
            Conferi os adiantamentos, a memória de cálculo e as premissas tributárias. Confirmo que
            o saldo acima foi efetivamente quitado (ou que não havia saldo a pagar).
          </Confirmacao>
          {localErro && (
            <p role="alert" className="text-sm text-destructive">
              {localErro}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!habilitado || !dataOk || !autorizado}
              onClick={() => void confirmar()}
            >
              Confirmar registro
            </Button>
            <Button type="button" variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  )
}

export function HistoricoPagamentos13o({
  controle,
  nome,
}: {
  controle: ControlePagamentos13o
  nome: string
}) {
  const h = controle.historico
  const [alvo, setAlvo] = useState('')
  const [motivo, setMotivo] = useState('')
  const [localErro, setLocalErro] = useState('')
  const e = h?.ativos.find((x) => x.id === alvo)
  const podeAnular = (x: NonNullable<typeof e>) =>
    !(x.tipo === 'adiantamento' && h?.quitacao) && !(x.tipo === 'quitacao' && h?.ajuste)
  const dialogo = useConfirmacaoContracheques<'registrar'>(
    JSON.stringify([h, controle.estado, controle.ocupado, nome, alvo, motivo, hojeBR()]),
    !h || !e || !podeAnular(e) || motivo.trim().length < 5 || controle.ocupado,
  )
  const confirmar = async (aceite = false) => {
    if (!h || !e || !podeAnular(e) || motivo.trim().length < 5 || controle.ocupado) return
    if (!aceite) {
      dialogo.solicitar('registrar', {
        titulo: 'Anular registro incorreto',
        descricao: `Anular administrativamente ${TIPOS[e.tipo]} de ${moeda(e.valor_centavos)} de ${nome}?\nUse somente para corrigir um registro incorreto. Isso não devolve dinheiro e afeta também a produção.\nAno: ${h.identidade.ano}. Motivo: ${motivo.trim()}`,
        destrutivo: true,
      })
      return
    }
    try {
      const ok = await controle.gravar({
        tipo: 'anulacao',
        alvo: e.id,
        operacao: operacao(),
        dataEfetiva: hojeBR(),
        valorCentavos: 0,
        motivo: motivo.trim(),
        dados: { ...comuns(nome), memoria: null },
      })
      if (ok) {
        setAlvo('')
        setMotivo('')
      }
    } catch (err) {
      setLocalErro(mensagem(err))
    }
  }
  return (
    <div className="rounded-md border p-3 space-y-2">
      <ConfirmacaoContracheques
        dados={dialogo.dados}
        cancelar={dialogo.cancelar}
        confirmar={() => {
          if (dialogo.aceitar() === 'registrar') void confirmar(true)
        }}
      />
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p className="text-sm font-semibold">Histórico de pagamentos do 13º</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={controle.ocupado || controle.estado === 'carregando'}
          onClick={controle.atualizar}
        >
          Atualizar histórico
        </Button>
      </div>
      {controle.aviso && (
        <p role="status" className="text-sm break-words">
          {controle.aviso}
        </p>
      )}
      {controle.ocupado && (
        <p role="status" className="text-sm">
          Confirmando registro…
        </p>
      )}
      {h && (
        <details>
          <summary className="cursor-pointer text-sm">
            Consultar histórico ({h.eventos.length})
          </summary>
          <div className="space-y-2 pt-2">
            {!h.eventos.length && (
              <p className="text-xs text-muted-foreground">Nenhum evento registrado.</p>
            )}
            {h.eventos.map((x) => {
              const ativo = h.ativos.some((a) => a.id === x.id)
              return (
                <div className="rounded border p-2 text-sm space-y-1" key={x.id}>
                  <p className="font-medium">
                    #{x.numero} · {TIPOS[x.tipo]} · {dataBR(x.data_efetiva)}
                  </p>
                  <p>
                    {moeda(x.valor_centavos)} ·{' '}
                    {x.tipo === 'anulacao'
                      ? `Anula o evento #${h.eventos.find((a) => a.id === x.alvo)?.numero ?? '—'}`
                      : ativo
                        ? 'Ativo'
                        : 'Anulado'}
                  </p>
                  <p className="text-xs break-words">{x.motivo}</p>
                  {ativo && x.tipo !== 'anulacao' && (
                    <BotaoImprimir13o controle={controle} eventoId={x.id} />
                  )}
                  {ativo && podeAnular(x) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={controle.ocupado}
                      onClick={() => {
                        setAlvo(x.id)
                        setMotivo('')
                        setLocalErro('')
                      }}
                    >
                      Anular registro incorreto
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </details>
      )}
      {e && podeAnular(e) && (
        <fieldset disabled={controle.ocupado} className="border rounded-md p-3 space-y-2">
          <p className="text-sm">
            Anulação administrativa do evento #{e.numero}. Não é estorno bancário.
          </p>
          <Motivo
            id="d13-anular-motivo"
            titulo="Motivo obrigatório"
            valor={motivo}
            setValor={setMotivo}
          />
          {localErro && (
            <p role="alert" className="text-sm text-destructive">
              {localErro}
            </p>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button
              type="button"
              variant="destructive"
              disabled={motivo.trim().length < 5}
              onClick={() => void confirmar()}
            >
              Confirmar anulação
            </Button>
            <Button type="button" variant="outline" onClick={() => setAlvo('')}>
              Cancelar
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  )
}

/** B3.3 — registra apenas o fato efetivo, usando o fechamento congelado. */
export function PainelAjuste13o({
  controle,
  a,
  base,
}: {
  controle: ControlePagamentos13o
  a: ComposicaoAjuste13o | null | undefined
  base: Base13o
}) {
  const h = controle.historico
  const [aberto, setAberto] = useState(false)
  const [data, setData] = useState('')
  const [motivo, setMotivo] = useState('')
  const [autorizacao, setAutorizacao] = useState('')
  const [erro, setErro] = useState('')
  const q = h?.quitacao
  const valor = a?.ajusteLiquidoSimuladoCentavos
  const natureza = valor == null ? null : naturezaAjuste13o(valor)
  const habilitado = podeRegistrarAjuste13o(h, a, base) && !controle.ocupado
  const min = q && q.data_efetiva > `${base.ano}-12-31` ? q.data_efetiva : `${base.ano}-12-31`
  const dataOk = dataEfetivaValida(data, hojeBR(), base.ano) && data >= min
  const chave = JSON.stringify([h?.cabeca, a, data, motivo])
  const autorizado = autorizacao !== '' && autorizacao === chave
  const motivoOk = natureza !== 'compensacao_confirmada' || motivo.trim().length >= 5
  const dialogo = useConfirmacaoContracheques<'registrar'>(
    JSON.stringify([
      h,
      controle.estado,
      controle.ocupado,
      base,
      a,
      aberto,
      data,
      motivo,
      autorizacao,
      hojeBR(),
    ]),
    !habilitado || !dataOk || !autorizado || !motivoOk || !aberto,
  )
  const confirmar = async (aceite = false) => {
    if (
      !habilitado ||
      !q ||
      !a ||
      valor == null ||
      !natureza ||
      !dataOk ||
      !autorizado ||
      !motivoOk
    )
      return
    if (!aceite) {
      dialogo.solicitar('registrar', {
        titulo: 'Confirmar ajuste posterior',
        descricao: `Registrar ajuste efetivamente realizado?\n${base.nome} — ${base.ano}\n${moeda(valor)} em ${dataBR(data)}.\nNenhum pagamento, desconto ou transferência será realizado pelo sistema. O registro afeta também a produção.`,
        destrutivo: false,
      })
      return
    }
    try {
      const ok = await controle.gravar({
        tipo: 'ajuste',
        operacao: operacao(),
        dataEfetiva: data,
        valorCentavos: valor,
        motivo:
          natureza === 'compensacao_confirmada'
            ? motivo.trim()
            : natureza === 'sem_movimento'
              ? 'Fechamento anual sem saldo de ajuste'
              : 'Registro de pagamento efetivo do ajuste posterior',
        dados: {
          ...comuns(base.nome),
          memoria: a,
          tabela: q.dados.tabela,
          quitacaoId: q.id,
          natureza,
        },
      })
      if (ok) {
        setAberto(false)
        setAutorizacao('')
      }
    } catch (e) {
      setErro(mensagem(e))
    }
  }
  if (!h || !q) return null
  if (h.ajuste)
    return (
      <div className="rounded-md border border-emerald-500/30 p-3 space-y-1">
        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
          Ajuste posterior registrado
        </p>
        <p className="text-sm">
          {moeda(h.ajuste.valor_centavos)} · {dataBR(h.ajuste.data_efetiva)}
        </p>
        <p className="text-xs text-muted-foreground">
          Memória congelada. Para corrigir registro incorreto, utilize a anulação administrativa no
          histórico.
        </p>
        <BotaoImprimir13o controle={controle} eventoId={h.ajuste.id} />
      </div>
    )
  return (
    <div className="border-t pt-3 space-y-3">
      <ConfirmacaoContracheques
        dados={dialogo.dados}
        cancelar={dialogo.cancelar}
        confirmar={() => {
          if (dialogo.aceitar() === 'registrar') void confirmar(true)
        }}
      />
      <BotaoImprimirAntesPagamento13o controle={controle} emissao={{ tipo: 'ajuste', base, a }} />
      {!aberto && (
        <Button
          type="button"
          className="w-full"
          disabled={!habilitado}
          onClick={() => {
            setData('')
            setMotivo('')
            setAutorizacao('')
            setErro('')
            setAberto(true)
          }}
        >
          Confirmar ajuste posterior
        </Button>
      )}
      {!habilitado && (
        <p className="text-xs text-muted-foreground">
          O registro exige quitação ativa, cálculo completo, encerramento do ano e contracheque de
          dezembro conferido ou pago. Atualize os dados após a conferência.
        </p>
      )}
      {aberto && (
        <fieldset className="rounded-md border p-3 space-y-3" disabled={controle.ocupado}>
          <p className="font-semibold text-sm">
            Ajuste líquido: {valor == null ? '—' : moeda(valor)}
          </p>
          <p className="text-xs text-muted-foreground">
            {natureza === 'compensacao_confirmada'
              ? 'Valor negativo: não autoriza desconto automático. Registre somente acerto efetivamente realizado e validado pela contabilidade.'
              : natureza === 'sem_movimento'
                ? 'Saldo zero: fechamento sem movimentação financeira.'
                : 'Confirme somente após o pagamento efetivo do valor indicado.'}
          </p>
          <Data id="d13-aj-data" data={data} setData={setData} min={min} />
          {natureza === 'compensacao_confirmada' && (
            <Motivo
              id="d13-aj-motivo"
              valor={motivo}
              setValor={setMotivo}
              titulo="Descreva o acerto efetivo e a conferência contábil (obrigatório)"
            />
          )}
          <Confirmacao
            id="d13-aj-conf"
            checked={autorizado}
            onChange={(v) => setAutorizacao(v ? chave : '')}
          >
            Conferi o fechamento original, os valores anuais e as diferenças tributárias. Confirmo o
            fato efetivamente realizado (ou o encerramento sem saldo), inclusive a conferência
            contábil em caso de valor negativo.
          </Confirmacao>
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button
              type="button"
              disabled={!habilitado || !dataOk || !motivoOk || !autorizado}
              onClick={() => void confirmar()}
            >
              Confirmar registro
            </Button>
            <Button type="button" variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
          </div>
        </fieldset>
      )}
    </div>
  )
}
