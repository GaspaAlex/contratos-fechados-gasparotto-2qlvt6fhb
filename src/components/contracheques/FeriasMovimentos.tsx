import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  diasCorridos,
  distribuirCompetencias,
  prazosFerias,
  fracionamentoIndividual,
  diasGozoForaPrazo,
} from '@/lib/ccFeriasDireitos'
import {
  prepararRevisaoMovimentoFerias,
  type IdentidadeFerias,
  type RevisaoFerias,
  type MovimentoFerias,
  type projetarFerias,
} from '@/lib/ccFeriasVisao'

type Tipo = 'gozo' | 'gozo_historico' | 'abono' | 'recesso' | 'ajuste' | 'transicao'
const dataBR = (d: string) => d.split('-').reverse().join('/')
const estilo = 'w-full rounded-md border bg-background p-2 text-sm'

export default function FeriasMovimentos({
  identidade,
  admissao,
  revisao,
  hoje,
  visao,
  ocupado,
  salvar,
}: {
  identidade: IdentidadeFerias
  admissao: string
  revisao: RevisaoFerias
  hoje: string
  visao: ReturnType<typeof projetarFerias>
  ocupado: boolean
  salvar: (acao: MovimentoFerias, motivo: string) => Promise<void>
}) {
  const [tipo, setTipo] = useState<Tipo>('gozo')
  const [periodo, setPeriodo] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [dias, setDias] = useState('')
  const [efetivado, setEfetivado] = useState(false)
  const [recessoId, setRecessoId] = useState('')
  const [eventoId, setEventoId] = useState('')
  const [destino, setDestino] = useState<'efetivado' | 'cancelado'>('efetivado')
  const [motivo, setMotivo] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const h = visao.estado?.historico
  if (!h || !visao.estado) return null
  const adquiridos = visao.periodos.filter((p) => Boolean(visao.saldos[p.chave]))
  const opcoes =
    tipo === 'ajuste' ? visao.periodos.filter((p) => p.estado !== 'interrompido') : adquiridos
  const eventos = [
    ...h.gozos
      .filter((e) => e.estado !== 'cancelado')
      .map((e) => ({
        lista: 'gozos' as const,
        id: e.id,
        estado: e.estado,
        nome: `Férias ${dataBR(e.inicio)} a ${dataBR(e.fim)}`,
      })),
    ...h.abonos
      .filter((e) => e.estado !== 'cancelado')
      .map((e) => ({
        lista: 'abonos' as const,
        id: e.id,
        estado: e.estado,
        nome: `Abono ${e.dias} dias — ${dataBR(e.periodo)}`,
      })),
    ...h.recessos
      .filter((e) => e.estado !== 'cancelado')
      .map((e) => ({
        lista: 'recessos' as const,
        id: e.id,
        estado: e.estado,
        nome: `Recesso ${dataBR(e.inicio)} a ${dataBR(e.fim)}`,
      })),
    ...h.ajustes
      .filter((e) => !e.cancelado)
      .map((e) => ({
        lista: 'ajustes' as const,
        id: e.id,
        estado: 'efetivado' as const,
        nome: `Ajuste ${e.dias} dias — ${dataBR(e.periodo)}`,
      })),
  ]
  const evento = eventos.find((e) => e.id === eventoId)
  const mudar = (f: (v: string) => void, v: string) => {
    f(v)
    setConfirmado(false)
  }
  const trocarTipo = (v: Tipo) => {
    setTipo(v)
    setPeriodo('')
    setInicio('')
    setFim('')
    setDias('')
    setEfetivado(false)
    setRecessoId('')
    setEventoId('')
    setDestino('efetivado')
    setMotivo('')
    setConfirmado(false)
  }
  let acao: MovimentoFerias | null = null
  if ((tipo === 'gozo' || tipo === 'gozo_historico') && periodo && inicio && fim)
    acao = { tipo: 'gozo', periodo, inicio, fim, historico: tipo === 'gozo_historico' }
  if (tipo === 'abono' && periodo && /^\d+$/.test(dias))
    acao = { tipo, periodo, dias: Number(dias), efetivado }
  if (tipo === 'recesso' && inicio && fim) acao = { tipo, inicio, fim, efetivado }
  if (tipo === 'ajuste' && periodo && /^-?\d+$/.test(dias))
    acao = { tipo, periodo, dias: Number(dias), ...(recessoId ? { recessoId } : {}) }
  if (tipo === 'transicao' && evento) {
    if (evento.lista === 'ajustes') acao = { tipo: 'cancelar_ajuste', id: evento.id }
    else
      acao = {
        tipo: 'transicao',
        lista: evento.lista,
        id: evento.id,
        estado: evento.estado === 'efetivado' ? 'cancelado' : destino,
      }
  }
  let erro = '',
    nDias: number | null = null,
    rateio: ReturnType<typeof distribuirCompetencias> = [],
    avisos: string[] = []
  if (acao && (acao.tipo === 'gozo' || acao.tipo === 'recesso')) {
    try {
      nDias = diasCorridos(acao.inicio, acao.fim)
      if (nDias <= 366) rateio = distribuirCompetencias(acao)
      else avisos.push('Intervalo superior a 366 dias; confira as datas. Rateio não exibido.')
      if (acao.tipo === 'gozo') {
        const p = visao.periodos.find((x) => x.chave === periodo),
          s = visao.saldos[periodo]
        const prazos = prazosFerias(acao.inicio, 'individual')
        if (!acao.historico)
          avisos.push(
            `Aviso até ${dataBR(prazos.aviso)}; pagamento até ${dataBR(prazos.pagamento)}. Confira feriados, DSR e concordância para fracionamento.`,
          )
        if (p?.fimConcessivo) {
          const fora = diasGozoForaPrazo(acao, p.fimConcessivo)
          if (fora)
            avisos.push(
              `${fora} dia(s) após o prazo concessivo. A remuneração em dobro ainda não está integrada ao cálculo.`,
            )
        }
        const b = visao.estado.bases[periodo]
        if (s && b?.estado === 'confirmado') {
          if (b.gozoAnterior)
            avisos.push(
              'Há gozo anterior sem datas detalhadas. Confira manualmente o fracionamento e evite duplicar os dias já informados na base.',
            )
          else {
            const parcelas = [
              ...h.gozos
                .filter((g) => g.periodo === periodo && g.estado !== 'cancelado')
                .map((g) => diasCorridos(g.inicio, g.fim)),
              nDias,
            ]
            if (
              !fracionamentoIndividual(
                visao.estado.regime,
                s.direito - s.abonados - s.reservadosAbono,
                parcelas,
                true,
              )
            )
              avisos.push(
                'A distribuição dos dias não atende ao fracionamento ordinário. Confira antes de registrar.',
              )
          }
        }
      }
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Intervalo inválido'
    }
  }
  if (acao && motivo.trim().length >= 5 && !erro) {
    try {
      prepararRevisaoMovimentoFerias(
        identidade,
        admissao,
        revisao,
        hoje,
        motivo.trim(),
        'previsao-local-000000',
        acao,
      )
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Movimento inválido'
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Programação e movimentos de férias</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          Cada registro cria uma revisão do histórico. Não altera salário, folha mensal ou
          pagamentos.
        </p>
        <fieldset disabled={ocupado} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ferias-mov-tipo">Operação</Label>
            <select
              id="ferias-mov-tipo"
              className={estilo}
              value={tipo}
              onChange={(e) => trocarTipo(e.target.value as Tipo)}
            >
              <option value="gozo">Programar férias individuais</option>
              <option value="gozo_historico">Registrar gozo histórico</option>
              <option value="abono">Registrar abono</option>
              <option value="recesso">Registrar recesso</option>
              <option value="ajuste">Ajuste administrativo de dias</option>
              <option value="transicao">Confirmar ou cancelar movimento</option>
            </select>
          </div>
          {['gozo', 'gozo_historico', 'abono', 'ajuste'].includes(tipo) && (
            <div className="space-y-1">
              <Label htmlFor="ferias-mov-periodo">Período de origem</Label>
              <select
                id="ferias-mov-periodo"
                className={estilo}
                value={periodo}
                onChange={(e) => mudar(setPeriodo, e.target.value)}
              >
                <option value="">Selecione</option>
                {opcoes.map((p) => (
                  <option key={p.chave} value={p.chave}>
                    {dataBR(p.inicio)} a {dataBR(p.fimAquisitivo)}
                    {visao.saldos[p.chave]
                      ? ` · ${visao.saldos[p.chave]?.disponivelProgramar} dias disponíveis`
                      : ' · sem saldo confirmado'}
                  </option>
                ))}
              </select>
              {!opcoes.length && (
                <p className="text-muted-foreground">
                  Confirme a base de um período adquirido para programar férias ou abono.
                </p>
              )}
            </div>
          )}
          {['gozo', 'gozo_historico', 'recesso'].includes(tipo) && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ferias-mov-inicio">Primeiro dia</Label>
                <Input
                  id="ferias-mov-inicio"
                  type="date"
                  value={inicio}
                  onChange={(e) => mudar(setInicio, e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ferias-mov-fim">Último dia de descanso (inclusive)</Label>
                <Input
                  id="ferias-mov-fim"
                  type="date"
                  value={fim}
                  onChange={(e) => mudar(setFim, e.target.value)}
                />
              </div>
            </div>
          )}
          {(tipo === 'abono' || tipo === 'ajuste') && (
            <div className="space-y-1">
              <Label htmlFor="ferias-mov-dias">
                Dias {tipo === 'ajuste' ? '(negativo para reduzir o saldo administrativo)' : ''}
              </Label>
              <Input
                id="ferias-mov-dias"
                type="number"
                min={tipo === 'ajuste' ? -30 : 1}
                max={tipo === 'ajuste' ? 30 : 10}
                step={1}
                value={dias}
                onChange={(e) => mudar(setDias, e.target.value)}
              />
            </div>
          )}
          {(tipo === 'abono' || tipo === 'recesso') && (
            <label className="flex gap-2 items-start">
              <input
                type="checkbox"
                checked={efetivado}
                onChange={(e) => {
                  setEfetivado(e.target.checked)
                  setConfirmado(false)
                }}
              />
              {tipo === 'recesso'
                ? 'Recesso já encerrado'
                : 'Abono já efetivado (não confirma pagamento)'}
            </label>
          )}
          {tipo === 'ajuste' && (
            <div className="space-y-1">
              <Label htmlFor="ferias-mov-recesso">Vincular a recesso encerrado (opcional)</Label>
              <select
                className={estilo}
                id="ferias-mov-recesso"
                value={recessoId}
                onChange={(e) => mudar(setRecessoId, e.target.value)}
              >
                <option value="">Sem vínculo</option>
                {h.recessos
                  .filter((r) => r.estado === 'efetivado')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {dataBR(r.inicio)} a {dataBR(r.fim)}
                    </option>
                  ))}
              </select>
              <p className="text-muted-foreground">
                O ajuste não consome saldo legal nem altera o pagamento. Pode ser vinculado ao
                período em aquisição.
              </p>
            </div>
          )}
          {tipo === 'gozo_historico' && (
            <p className="text-muted-foreground">
              Registre somente datas ainda não incluídas nos dias de gozo anterior da base. Não
              confirma pagamento.
            </p>
          )}
          {tipo === 'transicao' && (
            <div className="space-y-2">
              <Label htmlFor="ferias-mov-evento">Movimento ativo</Label>
              <select
                className={estilo}
                id="ferias-mov-evento"
                value={eventoId}
                onChange={(e) => {
                  mudar(setEventoId, e.target.value)
                  setDestino('efetivado')
                }}
              >
                <option value="">Selecione</option>
                {eventos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome} · {e.estado}
                  </option>
                ))}
              </select>
              {evento?.estado === 'programado' && (
                <>
                  <Label htmlFor="ferias-mov-destino">Novo estado</Label>
                  <select
                    className={estilo}
                    id="ferias-mov-destino"
                    value={destino}
                    onChange={(e) => {
                      setDestino(e.target.value as typeof destino)
                      setConfirmado(false)
                    }}
                  >
                    <option value="efetivado">Confirmar efetivação</option>
                    <option value="cancelado">Cancelar</option>
                  </select>
                </>
              )}
              {evento?.estado === 'efetivado' && (
                <p>Cancelar mediante nova revisão. O registro original será preservado.</p>
              )}
            </div>
          )}
          {nDias !== null && (
            <div className="rounded-md border p-3 space-y-1">
              <strong>{nDias} dias corridos</strong>
              {rateio.map((r) => (
                <p key={r.competencia}>
                  {r.competencia}: {r.dias} dias
                </p>
              ))}
            </div>
          )}
          {avisos.map((a) => (
            <p key={a} className="text-muted-foreground">
              {a}
            </p>
          ))}
          <div className="space-y-1">
            <Label htmlFor="ferias-mov-motivo">Justificativa</Label>
            <Input
              id="ferias-mov-motivo"
              maxLength={2000}
              value={motivo}
              onChange={(e) => mudar(setMotivo, e.target.value)}
            />
          </div>
          {erro && (
            <p role="alert" className="text-destructive">
              {erro}
            </p>
          )}
          <label className="flex gap-2 items-start">
            <input
              type="checkbox"
              checked={confirmado}
              onChange={(e) => setConfirmado(e.target.checked)}
            />
            Conferi as datas, saldos e avisos aplicáveis; confirmo este registro.
          </label>
          <Button
            disabled={ocupado || !acao || !!erro || !confirmado || motivo.trim().length < 5}
            onClick={() => {
              if (acao && confirmado && !erro) void salvar(acao, motivo.trim())
            }}
          >
            {ocupado ? 'Salvando…' : 'Registrar movimento'}
          </Button>
        </fieldset>
      </CardContent>
    </Card>
  )
}
