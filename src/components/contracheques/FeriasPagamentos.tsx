import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { consultarMemoriasFerias, type RegistroMemoriaFerias } from '@/lib/ccFeriasMemorias'
import { centavosDigitados } from '@/lib/ccFeriasCalculoUI'
import {
  eventosAtivosFerias,
  montarRegistroPagamentoHtml,
  type AcaoPagamentoFerias,
} from '@/lib/ccFeriasPagamentos'
import { listarMemoriasFerias, conferirHistoricoParaImpressao } from '@/services/ccFeriasMemorias'
import { registrarPagamentoFerias } from '@/services/ccFeriasPagamentos'
import type { IdentidadeFerias, RevisaoFerias, projetarFerias } from '@/lib/ccFeriasVisao'

type Props = {
  identidade: IdentidadeFerias
  admissao: string
  revisao: RevisaoFerias
  hoje: string
  nome: string
  ocupado: boolean
  aoAlterar: () => void
  visao: ReturnType<typeof projetarFerias>
}
const br = (v: number | null) =>
  v === null
    ? 'Não informado'
    : (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const classe = 'w-full rounded-md border bg-background p-2 text-sm'
export default function FeriasPagamentos(p: Props) {
  const [id, setId] = useState('')
  const gozos = p.visao.estado?.historico.gozos ?? []
  const g = gozos.find((x) => x.id === id)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Pagamentos e histórico financeiro</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Registre apenas valores efetivamente pagos ou uma quitação histórica confirmada. Nenhuma
          transferência ou lançamento na folha é efetuado.
        </p>
        {gozos.length > 0 && (
          <>
            <Label htmlFor="fp-gozo">Concessão vinculada</Label>
            <select
              id="fp-gozo"
              className={classe}
              value={id}
              disabled={p.ocupado}
              onChange={(e) => setId(e.target.value)}
            >
              <option value="">Selecione</option>
              {gozos.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.inicio} a {x.fim} · {x.estado}
                </option>
              ))}
            </select>
          </>
        )}
        {!gozos.length && (
          <p>Nenhuma concessão de férias registrada. Recessos não geram pagamentos neste módulo.</p>
        )}
        {g && <Operacoes key={`${p.revisao.id}-${g.id}`} {...p} gozoId={g.id} />}
      </CardContent>
    </Card>
  )
}
function Operacoes(p: Props & { gozoId: string }) {
  const [rs, setRs] = useState<RegistroMemoriaFerias[] | null>(null)
  const [tipo, setTipo] = useState<AcaoPagamentoFerias['tipo'] | ''>('')
  const [data, setData] = useState(p.hoje),
    [valor, setValor] = useState(''),
    [motivo, setMotivo] = useState(''),
    [conc, setConc] = useState(''),
    [abono, setAbono] = useState('')
  const [semValor, setSemValor] = useState(false),
    [semData, setSemData] = useState(false),
    [ok, setOk] = useState(false),
    [busy, setBusy] = useState(false),
    [erro, setErro] = useState(''),
    [msg, setMsg] = useState('')
  const trava = useRef(false)
  const executar = async (fn: () => Promise<void>) => {
    if (trava.current || p.ocupado) return
    trava.current = true
    setBusy(true)
    setErro('')
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setRs(null)
      setErro(e instanceof Error ? e.message : 'Operação não confirmada. Consulte novamente.')
    } finally {
      trava.current = false
      setBusy(false)
      setOk(false)
    }
  }
  const reset = () => {
    setTipo('')
    setMotivo('')
    setConc('')
    setValor('')
    setAbono('')
    setSemValor(false)
    setSemData(false)
    setOk(false)
  }
  const ler = () =>
    executar(async () => {
      setRs(null)
      reset()
      setRs(await listarMemoriasFerias(p.identidade))
    })
  let resumo: ReturnType<typeof consultarMemoriasFerias> | null = null,
    ativos: ReturnType<typeof eventosAtivosFerias> = [],
    erroLeitura = ''
  const g = p.visao.estado!.historico.gozos.find((x) => x.id === p.gozoId)!
  if (rs)
    try {
      resumo = consultarMemoriasFerias(p.identidade, p.admissao, p.revisao, p.hoje, rs, p.gozoId)
      ativos = eventosAtivosFerias(p.identidade, rs).filter((x) => x.gozoId === p.gozoId)
    } catch (e) {
      erroLeitura = e instanceof Error ? e.message : 'Histórico inválido'
    }
  const ultimo = ativos[ativos.length - 1]?.evento
  const calc = resumo?.calculo
  const quitado = resumo?.situacao === 'quitacao_registrada'
  const ativo =
    !!resumo &&
    !erroLeitura &&
    g.estado !== 'cancelado' &&
    g.modalidade !== 'coletiva' &&
    !quitado &&
    !resumo.historicoQuitado
  const saldo = calc ? calc.memoria.liquidoEstimadoCentavos! - (resumo?.pagoCentavos ?? 0) : null
  const tipos: { id: AcaoPagamentoFerias['tipo']; nome: string }[] = []
  if (ativo && calc && calc.revisaoDireitosId === p.revisao.id) {
    tipos.push({ id: 'antecipacao', nome: 'Registrar antecipação já paga' })
    if (saldo !== null && saldo >= 0)
      tipos.push({ id: 'quitacao', nome: 'Registrar quitação pelo saldo' })
  }
  if (ativo && g.estado === 'efetivado' && !ativos.length)
    tipos.push({ id: 'historico_quitado', nome: 'Registrar quitação histórica' })
  if (ultimo && !erroLeitura) tipos.push({ id: 'anulacao', nome: 'Anular último registro ativo' })
  const escolher = (v: string) => {
    reset()
    setTipo(v as typeof tipo)
    setData(v === 'quitacao' && calc ? calc.entrada.pagamentoPrevisto : p.hoje)
    if (v === 'quitacao' && saldo !== null) setValor((saldo / 100).toFixed(2).replace('.', ','))
  }
  const salvar = () =>
    executar(async () => {
      if (
        !rs ||
        !ok ||
        !tipo ||
        !tipos.some((x) => x.id === tipo) ||
        motivo.trim().length < 5 ||
        motivo.trim().length > 2000
      )
        return
      let acao: AcaoPagamentoFerias
      if (tipo === 'antecipacao') acao = { tipo, data, valorCentavos: centavosDigitados(valor) }
      else if (tipo === 'quitacao')
        acao = {
          tipo,
          data,
          valorCentavos: centavosDigitados(valor),
          ...(conc.trim() ? { conciliacaoAntecipacoes: conc.trim() } : {}),
        }
      else if (tipo === 'historico_quitado')
        acao = {
          tipo,
          data: semData ? p.hoje : data,
          valorCentavos: semValor ? null : centavosDigitados(valor),
          ...(abono ? { abonoId: abono } : {}),
        }
      else acao = { tipo: 'anulacao', alvo: ultimo!.id }
      const justificativa =
        (tipo === 'historico_quitado' && semData
          ? 'Data original desconhecida; data informada é a do registro. '
          : '') + motivo.trim()
      const novo = await registrarPagamentoFerias(
        p.identidade,
        p.admissao,
        p.revisao,
        rs,
        p.gozoId,
        acao,
        justificativa,
      )
      setRs(null)
      reset()
      p.aoAlterar()
      setMsg(
        `Evento registrado (${novo.evento_id}). Consulte novamente. Nenhuma transferência foi efetuada pelo sistema.`,
      )
    })
  const imprimir = () => {
    if (!rs || !quitado || trava.current || p.ocupado) return
    const w = window.open('', '_blank')
    if (!w) {
      setErro('Permita pop-ups para imprimir.')
      return
    }
    w.opener = null
    void executar(async () => {
      try {
        const atuais = await conferirHistoricoParaImpressao(p.identidade, p.revisao, rs)
        const html = montarRegistroPagamentoHtml(
          p.identidade,
          p.admissao,
          p.revisao,
          p.hoje,
          atuais,
          p.gozoId,
          p.nome,
        )
        if (w.closed) return
        w.document.open()
        w.document.write(html)
        w.document.close()
        w.focus()
        w.print()
      } catch (e) {
        w.close()
        throw e
      }
    })
  }
  const disabled = busy || p.ocupado
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <Button variant="outline" onClick={() => void ler()} disabled={disabled}>
        Consultar trilha financeira
      </Button>
      {erroLeitura && (
        <p role="alert" className="text-destructive">
          {erroLeitura}
        </p>
      )}
      {resumo && !erroLeitura && (
        <div className="space-y-2 rounded-md border p-3">
          <p>Situação: {resumo.situacao.replace(/_/g, ' ')}</p>
          <p>
            Total informado: {br(resumo.pagoCentavos)} · Saldo estimado: {br(saldo)}
          </p>
          <p className="text-muted-foreground">
            Ausência de registro não significa ausência de pagamento. Valores estimados não
            substituem a conferência tributária.
          </p>
          {calc && calc.revisaoDireitosId !== p.revisao.id && !quitado && (
            <p className="text-destructive">
              Memória de revisão anterior: reconfira e registre nova memória antes de novos
              pagamentos.
            </p>
          )}
          {rs &&
            rs
              .filter((x) => x.gozo_id === p.gozoId)
              .map((x) => {
                const e = JSON.parse(x.dados)
                return (
                  <div className="rounded border p-2" key={x.id}>
                    <p>
                      {e.data} · {e.tipo.replace(/_/g, ' ')} · {e.id}
                    </p>
                    {e.tipo !== 'anulacao' && (
                      <p>
                        {ativos.some((a) => a.evento.id === e.id) ? 'Ativo' : 'Anulado'}
                        {typeof e.valorCentavos === 'number' ? ` · ${br(e.valorCentavos)}` : ''}
                      </p>
                    )}
                    <p className="break-words text-muted-foreground">{e.motivo}</p>
                  </div>
                )
              })}
          {quitado && (
            <Button variant="outline" onClick={imprimir} disabled={disabled}>
              Imprimir registro de pagamento
            </Button>
          )}
        </div>
      )}
      {tipos.length > 0 && (
        <>
          <Label htmlFor="fp-tipo">Operação</Label>
          <select
            id="fp-tipo"
            className={classe}
            value={tipo}
            onChange={(e) => escolher(e.target.value)}
          >
            <option value="">Selecione</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </>
      )}
      {tipo && tipos.some((t) => t.id === tipo) && (
        <div className="space-y-3 rounded-md border p-3">
          {tipo === 'anulacao' ? (
            <p>
              Anulação administrativa de {ultimo?.tipo} ({ultimo?.id}). Não estorna valores
              transferidos; anule somente um registro incorreto, após conferir o pagamento real.
            </p>
          ) : (
            <>
              {tipo === 'historico_quitado' && (
                <>
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={semData}
                      onChange={(e) => {
                        setSemData(e.target.checked)
                        setOk(false)
                      }}
                    />
                    Data original desconhecida (usar apenas data do registro)
                  </label>
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={semValor}
                      onChange={(e) => {
                        setSemValor(e.target.checked)
                        setOk(false)
                      }}
                    />
                    Valor original desconhecido
                  </label>
                </>
              )}
              {!semData && (
                <>
                  <Label htmlFor="fp-data">Data efetiva do pagamento</Label>
                  <Input
                    id="fp-data"
                    type="date"
                    value={data}
                    max={p.hoje}
                    onChange={(e) => {
                      setData(e.target.value)
                      setOk(false)
                    }}
                  />
                </>
              )}
              {!semValor && (
                <>
                  <Label htmlFor="fp-valor">Valor efetivamente pago (R$)</Label>
                  <Input
                    id="fp-valor"
                    inputMode="decimal"
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value)
                      setOk(false)
                    }}
                  />
                </>
              )}
              {tipo === 'quitacao' && (
                <p>
                  O valor e a data devem corresponder ao saldo e à data da memória vigente. Não
                  adapte datas ou valores para forçar a quitação.
                </p>
              )}
              {tipo === 'quitacao' && (resumo?.pagoCentavos ?? 0) > 0 && (
                <>
                  <Label htmlFor="fp-conc">
                    Conciliação financeira e tributária das antecipações
                  </Label>
                  <Input
                    id="fp-conc"
                    value={conc}
                    maxLength={2000}
                    onChange={(e) => {
                      setConc(e.target.value)
                      setOk(false)
                    }}
                  />
                </>
              )}
              {tipo === 'historico_quitado' && (
                <>
                  <Label htmlFor="fp-abono">Abono quitado junto (se conhecido)</Label>
                  <select
                    id="fp-abono"
                    className={classe}
                    value={abono}
                    onChange={(e) => {
                      setAbono(e.target.value)
                      setOk(false)
                    }}
                  >
                    <option value="">Sem vínculo informado</option>
                    {p.visao
                      .estado!.historico.abonos.filter(
                        (a) => a.periodo === g.periodo && a.estado !== 'cancelado',
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.dias} dias · {a.estado}
                        </option>
                      ))}
                  </select>
                </>
              )}
            </>
          )}
          <Label htmlFor="fp-motivo">Justificativa / referência ao comprovante conferido</Label>
          <Input
            id="fp-motivo"
            value={motivo}
            maxLength={tipo === 'historico_quitado' && semData ? 1900 : 2000}
            onChange={(e) => {
              setMotivo(e.target.value)
              setOk(false)
            }}
          />
          <label className="flex gap-2">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            {tipo === 'anulacao'
              ? 'Conferi o registro incorreto e autorizo a anulação administrativa, sem estorno bancário.'
              : 'Conferi o pagamento real e autorizo exclusivamente o seu registro no sistema.'}
          </label>
          <Button
            disabled={!ok || motivo.trim().length < 5 || disabled}
            onClick={() => void salvar()}
          >
            Confirmar registro
          </Button>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-destructive">
          {erro} Consulte novamente antes de tentar; não há retry automático.
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </fieldset>
  )
}
