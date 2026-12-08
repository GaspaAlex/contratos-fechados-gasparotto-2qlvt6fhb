import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  buscarRevisaoFerias,
  salvarCadastroFerias,
  salvarMovimentoFerias,
} from '@/services/ccFerias'
import type { ParticipanteResolvido } from '@/services/ccParticipantes'
import type { CadastroFuncional } from '@/services/ccFuncional'
import {
  hojeFerias,
  identidadeFerias,
  projetarFerias,
  type RevisaoFerias,
  prepararRevisaoCadastroFerias,
} from '@/lib/ccFeriasVisao'
import FeriasMovimentos from './FeriasMovimentos'
import FeriasCalculo from './FeriasCalculo'
import FeriasPagamentos from './FeriasPagamentos'
import FeriasResumo from './FeriasResumo'
import FeriasDeclaracao from './FeriasDeclaracao'
import type { MovimentoFerias } from '@/lib/ccFeriasVisao'
import { somarDias } from '@/lib/ccFeriasDireitos'
import type { RegimeFerias } from '@/lib/ccFeriasDireitos'

type Acao = Parameters<typeof prepararRevisaoCadastroFerias>[6]
const dataBR = (d: string | null | undefined) => (d ? d.split('-').reverse().join('/') : '—')
const erroTexto = (e: unknown) =>
  e instanceof Error ? e.message : 'Não foi possível concluir a operação.'
const nomesAlertas = {
  historico_pendente: 'Histórico a conferir',
  concessivo: 'Prazo concessivo próximo',
  vencido: 'Saldo com prazo vencido',
  aquisicao: 'Aquisição próxima',
}

function Detalhe({
  participante,
  admissao,
  aoAlterar,
}: {
  aoAlterar: () => void
  participante: ParticipanteResolvido
  admissao: string | null
}) {
  const [revisao, setRevisao] = useState<RevisaoFerias | null>(null)
  const [carga, setCarga] = useState(0)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const trava = useRef(false)
  const [mensagem, setMensagem] = useState('')
  const [regime, setRegime] = useState<RegimeFerias | ''>('')
  const [periodo, setPeriodo] = useState('')
  const [direito, setDireito] = useState('')
  const [gozo, setGozo] = useState('')
  const [abono, setAbono] = useState('')
  const [motivo, setMotivo] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const hoje = hojeFerias()
  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setErro('')
    setRevisao(null)
    ;(async () => {
      try {
        const r = await buscarRevisaoFerias(identidadeFerias(participante))
        if (vivo) setRevisao(r)
      } catch (e) {
        if (vivo) setErro(erroTexto(e))
      } finally {
        if (vivo) setCarregando(false)
      }
    })()
    return () => {
      vivo = false
    }
  }, [participante, carga])
  if (carregando)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Carregando histórico de férias…
      </p>
    )
  if (erro)
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
        <Button variant="outline" onClick={() => setCarga((c) => c + 1)}>
          Recarregar
        </Button>
      </div>
    )
  let visao: ReturnType<typeof projetarFerias>
  try {
    visao = projetarFerias(identidadeFerias(participante), admissao, revisao, hoje)
  } catch (e) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">
          {erroTexto(e)}
        </p>
        <Button variant="outline" onClick={() => setCarga((c) => c + 1)}>
          Recarregar
        </Button>
      </div>
    )
  }
  const h = visao.estado?.historico
  const semEventos = (chave: string) =>
    !h || ![...h.gozos, ...h.abonos].some((e) => e.periodo === chave)
  const abrirBase = (chave: string) => {
    const b = visao.estado?.bases[chave]
    setPeriodo(chave)
    setDireito(b?.estado === 'confirmado' ? String(b.direito) : '')
    setGozo(b?.estado === 'confirmado' ? String(b.gozoAnterior) : '')
    setAbono(b?.estado === 'confirmado' ? String(b.abonoAnterior) : '')
    setMotivo('')
    setConfirmado(false)
    setMensagem('')
  }
  const salvar = async (acao: Acao) => {
    if (trava.current || !confirmado || !admissao) return
    trava.current = true
    setSalvando(true)
    setMensagem('')
    try {
      const r = await salvarCadastroFerias(
        identidadeFerias(participante),
        admissao,
        revisao,
        motivo.trim(),
        acao,
      )
      setRevisao(r)
      setPeriodo('')
      setMotivo('')
      setConfirmado(false)
      setMensagem('Revisão registrada.')
      aoAlterar()
    } catch (e) {
      // Não repetir uma operação cujo resultado seja incerto: exigir nova leitura.
      setErro(erroTexto(e) + ' Recarregue antes de tentar novamente.')
      setPeriodo('')
      setMotivo('')
      setConfirmado(false)
    } finally {
      trava.current = false
      setSalvando(false)
    }
  }
  const salvarMovimento = async (acao: MovimentoFerias, justificativa: string) => {
    if (trava.current || !admissao || !revisao) return
    trava.current = true
    setSalvando(true)
    setMensagem('')
    try {
      const r = await salvarMovimentoFerias(
        identidadeFerias(participante),
        admissao,
        revisao,
        justificativa,
        acao,
      )
      setRevisao(r)
      setPeriodo('')
      setMotivo('')
      setConfirmado(false)
      setMensagem('Movimento registrado.')
      aoAlterar()
    } catch (e) {
      setErro(erroTexto(e) + ' Recarregue antes de tentar novamente.')
      setPeriodo('')
      setMotivo('')
      setConfirmado(false)
    } finally {
      trava.current = false
      setSalvando(false)
    }
  }
  const inteiro = (s: string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s))
  const podeSalvar = confirmado && motivo.trim().length >= 5 && !salvando
  const camposConfirmacao = (
    <div className="space-y-2">
      <Label htmlFor="ferias-motivo">Justificativa</Label>
      <Input
        id="ferias-motivo"
        value={motivo}
        maxLength={2000}
        disabled={salvando}
        onChange={(e) => {
          setMotivo(e.target.value)
          setConfirmado(false)
        }}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={confirmado}
          disabled={salvando}
          onChange={(e) => setConfirmado(e.target.checked)}
        />
        Confirmo os dados informados e autorizo o registro desta revisão.
      </label>
    </div>
  )
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{participante.nome}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Admissão: <strong>{dataBR(admissao)}</strong>
          </p>
          <p>
            Regime:{' '}
            <strong>
              {visao.estado
                ? visao.estado.regime === 'clt'
                  ? 'CLT'
                  : 'Doméstico'
                : 'Não configurado'}
            </strong>
          </p>
          <p className="text-muted-foreground">
            {revisao
              ? `Revisão ${revisao.numero} · ${dataBR(revisao.referencia)}`
              : 'Sem revisão registrada. Datas projetadas; saldos não confirmados.'}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={salvando}
            onClick={() => {
              setPeriodo('')
              setMotivo('')
              setConfirmado(false)
              setCarga((c) => c + 1)
            }}
          >
            Atualizar dados
          </Button>
          {!visao.estado && (
            <div className="border-t pt-3 space-y-3">
              <Label htmlFor="ferias-regime">Configurar regime de férias</Label>
              <select
                id="ferias-regime"
                className="w-full rounded-md border bg-background p-2"
                value={regime}
                disabled={salvando}
                onChange={(e) => {
                  setRegime(e.target.value as RegimeFerias | '')
                  setConfirmado(false)
                }}
              >
                <option value="">Selecione</option>
                <option value="clt">CLT</option>
                <option value="domestico">Emprego doméstico</option>
              </select>
              {camposConfirmacao}
              <Button
                disabled={!podeSalvar || !regime}
                onClick={() => {
                  if (regime) void salvar({ tipo: 'regime', regime })
                }}
              >
                {salvando ? 'Salvando…' : 'Salvar regime'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      {mensagem && (
        <p role="status" className="text-sm text-muted-foreground">
          {mensagem}
        </p>
      )}
      {visao.alertas.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Acompanhamento ({visao.alertas.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {visao.alertas.map((a) => (
              <div
                key={`${a.periodo}-${a.tipo}`}
                className="flex flex-wrap items-center gap-2 text-sm"
              >
                <Badge
                  variant={
                    a.urgencia === 'critico' && a.tipo !== 'historico_pendente'
                      ? 'destructive'
                      : 'secondary'
                  }
                >
                  {nomesAlertas[a.tipo]}
                </Badge>
                <span>
                  {a.tipo === 'aquisicao'
                    ? `Aquisição prevista: ${dataBR(somarDias(visao.periodos.find((p) => p.chave === a.periodo)!.fimAquisitivo, 1))}`
                    : `Período iniciado em ${dataBR(a.periodo)}`}
                </span>
                {a.ultimaDataAvisoTeorica && (
                  <span className="text-muted-foreground">
                    Aviso teórico até {dataBR(a.ultimaDataAvisoTeorica)}
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <h3 className="font-semibold">Períodos de férias</h3>
      {[...visao.periodos].reverse().map((p) => {
        const s = visao.saldos[p.chave]
        const base = visao.estado?.bases[p.chave]
        return (
          <Card key={p.chave}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {dataBR(p.inicio)} a {dataBR(p.fimAquisitivo)}
                </CardTitle>
                <Badge
                  variant="outline"
                  className={
                    p.estado === 'em_aquisicao'
                      ? 'text-blue-700 dark:text-blue-300'
                      : !s
                        ? 'text-amber-700 dark:text-amber-300'
                        : s.saldoLegal === 0
                          ? 'text-green-700 dark:text-green-300'
                          : ''
                  }
                >
                  {p.estado === 'em_aquisicao'
                    ? 'Em aquisição'
                    : p.estado === 'interrompido'
                      ? 'Interrompido'
                      : s
                        ? s.saldoLegal === 0
                          ? 'Sem saldo legal'
                          : 'Direito apurado'
                        : 'Histórico a conferir'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                Concessivo: {dataBR(p.inicioConcessivo)} a {dataBR(p.fimConcessivo)}
              </p>
              {p.estado === 'em_aquisicao' && (
                <p>
                  Próxima aquisição: <strong>{dataBR(somarDias(p.fimAquisitivo, 1))}</strong>
                </p>
              )}
              {s ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    ['Dias adquiridos', s.direito],
                    ['Dias usufruídos', s.gozados],
                    ['Dias vendidos', s.abonados],
                    ['Saldo legal', s.saldoLegal],
                    ['Disponível para programar', s.disponivelProgramar],
                    ['Saldo administrativo', s.saldoAdministrativo],
                  ].map(([t, n]) => (
                    <div key={t} className="rounded-md border p-2">
                      <p className="text-xs text-muted-foreground">{t}</p>
                      <strong>{n} dias</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  {p.estado === 'adquirido'
                    ? 'Saldo não confirmado. Não equivale a férias não usufruídas ou não pagas.'
                    : 'Sem saldo adquirido apurável neste período.'}
                </p>
              )}
              <details open={s?.saldoLegal !== 0 || periodo === p.chave}>
                <summary className="cursor-pointer text-sm font-medium">
                  {s?.saldoLegal === 0
                    ? 'Histórico e quitação — ver detalhes'
                    : 'Cadastro e histórico do período'}
                </summary>
                <div className="pt-2 space-y-3">
                  {visao.estado &&
                    p.estado === 'adquirido' &&
                    semEventos(p.chave) &&
                    periodo !== p.chave && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={salvando}
                        onClick={() => abrirBase(p.chave)}
                      >
                        {s ? 'Conferir base histórica' : 'Confirmar base histórica'}
                      </Button>
                    )}
                  {periodo === p.chave && (
                    <div className="border-t pt-3 space-y-3">
                      <p className="text-muted-foreground">
                        Informe somente dias anteriores ainda não lançados como eventos. O cadastro
                        não confirma pagamento.
                      </p>
                      <div className="grid sm:grid-cols-3 gap-3">
                        {[
                          {
                            id: 'direito',
                            label: 'Dias adquiridos',
                            valor: direito,
                            set: setDireito,
                          },
                          { id: 'gozo', label: 'Dias já usufruídos', valor: gozo, set: setGozo },
                          { id: 'abono', label: 'Dias vendidos', valor: abono, set: setAbono },
                        ].map((c) => (
                          <div key={c.id} className="space-y-1">
                            <Label htmlFor={'ferias-' + c.id}>{c.label}</Label>
                            <Input
                              id={'ferias-' + c.id}
                              type="number"
                              min={0}
                              max={c.id === 'abono' ? 10 : 30}
                              step={1}
                              value={c.valor}
                              disabled={salvando}
                              onChange={(e) => {
                                c.set(e.target.value)
                                setConfirmado(false)
                              }}
                            />
                          </div>
                        ))}
                      </div>
                      {[direito, gozo, abono].every(inteiro) && (
                        <p className="font-medium">
                          Saldo previsto: {Number(direito) - Number(gozo) - Number(abono)} dias
                        </p>
                      )}
                      {camposConfirmacao}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={!podeSalvar || ![direito, gozo, abono].every(inteiro)}
                          onClick={() =>
                            void salvar({
                              tipo: 'base',
                              periodo: p.chave,
                              base: {
                                estado: 'confirmado',
                                direito: Number(direito),
                                gozoAnterior: Number(gozo),
                                abonoAnterior: Number(abono),
                                justificativa: motivo.trim(),
                              },
                            })
                          }
                        >
                          {salvando ? 'Salvando…' : 'Salvar base'}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={salvando}
                          onClick={() => {
                            setPeriodo('')
                            setConfirmado(false)
                            setMotivo('')
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}
                  {revisao &&
                    admissao &&
                    p.estado === 'adquirido' &&
                    base?.estado === 'confirmado' &&
                    (base.gozoAnterior > 0 || base.abonoAnterior > 0) && (
                      <FeriasDeclaracao
                        key={`${revisao.id}-${p.chave}`}
                        identidade={identidadeFerias(participante)}
                        admissao={admissao}
                        revisao={revisao}
                        periodo={p.chave}
                        ocupado={salvando}
                        aoAlterar={aoAlterar}
                      />
                    )}
                </div>
              </details>
            </CardContent>
          </Card>
        )
      })}
      {visao.estado && revisao && admissao && (
        <FeriasMovimentos
          key={revisao.id}
          identidade={identidadeFerias(participante)}
          admissao={admissao}
          revisao={revisao}
          hoje={hoje}
          visao={visao}
          ocupado={salvando}
          salvar={salvarMovimento}
        />
      )}
      {visao.estado && revisao && admissao && (
        <FeriasCalculo
          key={`calculo-${revisao.id}`}
          aoAlterar={aoAlterar}
          nome={participante.nome}
          identidade={identidadeFerias(participante)}
          admissao={admissao}
          revisao={revisao}
          hoje={hoje}
          visao={visao}
          ocupado={salvando}
        />
      )}
      {visao.estado && revisao && admissao && (
        <FeriasPagamentos
          key={`pagamentos-${revisao.id}`}
          aoAlterar={aoAlterar}
          nome={participante.nome}
          identidade={identidadeFerias(participante)}
          admissao={admissao}
          revisao={revisao}
          hoje={hoje}
          visao={visao}
          ocupado={salvando}
        />
      )}
      {h && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico registrado</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!h.gozos.length && !h.abonos.length && !h.recessos.length && !h.ajustes.length && (
              <p className="text-muted-foreground">Nenhum evento cadastrado nesta revisão.</p>
            )}
            {h.gozos.map((g) => (
              <p key={g.id}>
                Férias · {dataBR(g.inicio)} a {dataBR(g.fim)} · {g.estado}
              </p>
            ))}
            {h.abonos.map((a) => (
              <p key={a.id}>
                Abono · {a.dias} dias · {dataBR(a.periodo)} · {a.estado}
              </p>
            ))}
            {h.recessos.map((r) => (
              <p key={r.id}>
                Recesso · {dataBR(r.inicio)} a {dataBR(r.fim)} · {r.estado}
              </p>
            ))}
            {h.ajustes.map((a) => (
              <p key={a.id}>
                Ajuste administrativo · {a.dias} dias · {dataBR(a.periodo)}
                {a.cancelado ? ' · cancelado' : ''}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Cálculos e pagamentos são registros independentes do gozo. Férias coletivas ainda não
        habilitadas.
      </p>
    </div>
  )
}
export default function Ferias({
  participantes,
  cadastros,
}: {
  participantes: ParticipanteResolvido[]
  cadastros: CadastroFuncional[]
}) {
  const [selecionado, setSelecionado] = useState('')
  const [atualizacao, setAtualizacao] = useState(0)
  const p = participantes.find((x) => x.vinculoId === selecionado) ?? participantes[0]
  const admissao = p ? (cadastros.find((c) => c.id === p.vinculoId)?.admissao ?? null) : null
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Gestão de Férias</h2>
        <p className="text-sm text-muted-foreground">
          Períodos, direitos e histórico dos participantes dos Contracheques.
        </p>
      </div>
      <FeriasResumo
        key={JSON.stringify(
          participantes.map((x) => [
            x.vinculoId,
            x.nome,
            cadastros.find((c) => c.id === x.vinculoId)?.admissao ?? null,
          ]),
        )}
        participantes={participantes}
        cadastros={cadastros}
        selecionar={setSelecionado}
        atualizacao={atualizacao}
      />
      {!p ? (
        <p className="text-sm text-muted-foreground">Nenhum participante ativo.</p>
      ) : (
        <>
          <div className="space-y-1">
            <Label htmlFor="ferias-participante">Colaborador</Label>
            <select
              id="ferias-participante"
              className="w-full sm:max-w-md rounded-md border bg-background p-2"
              value={p.vinculoId}
              onChange={(e) => setSelecionado(e.target.value)}
            >
              {participantes.map((x) => (
                <option key={x.vinculoId} value={x.vinculoId}>
                  {x.nome}
                </option>
              ))}
            </select>
          </div>
          <Detalhe
            key={p.vinculoId + ':' + (admissao ?? '')}
            participante={p}
            admissao={admissao}
            aoAlterar={() => setAtualizacao((n) => n + 1)}
          />
        </>
      )}
    </div>
  )
}
