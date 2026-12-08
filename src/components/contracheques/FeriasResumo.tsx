import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { somarDias } from '@/lib/ccFeriasDireitos'
import { carregarResumoFerias } from '@/services/ccFeriasResumo'
import type { LinhaResumoFerias } from '@/lib/ccFeriasResumo'
import type { ParticipanteResolvido } from '@/services/ccParticipantes'
import type { CadastroFuncional } from '@/services/ccFuncional'

const dias = (v: number | null) => (v === null ? 'Não apurado' : `${v} dias`)
const moeda = (v: number | null) =>
  v === null
    ? 'Não confirmado'
    : (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (v: string) => v.split('-').reverse().join('/')
const situacoes: Record<string, string> = {
  historico_quitado: 'Quitação histórica registrada',
  quitacao_registrada: 'Quitação registrada',
  excedente_a_conferir: 'Excedente a conferir',
  pagamento_registrado: 'Pagamento registrado',
  calculado_sem_pagamento_confirmado: 'Calculado, sem pagamento confirmado',
  historico_desconhecido: 'Pagamento não confirmado',
}
const alertas: Record<string, string> = {
  historico_pendente: 'Histórico a conferir',
  concessivo: 'Prazo concessivo próximo',
  vencido: 'Saldo com prazo vencido',
  aquisicao: 'Aquisição próxima',
}
export default function FeriasResumo({
  participantes,
  cadastros,
  selecionar,
  atualizacao,
}: {
  participantes: ParticipanteResolvido[]
  cadastros: CadastroFuncional[]
  selecionar: (id: string) => void
  atualizacao: number
}) {
  const [linhas, setLinhas] = useState<LinhaResumoFerias[] | null>(null)
  const [carga, setCarga] = useState(false)
  const [momento, setMomento] = useState('')
  const [erro, setErro] = useState('')
  const geracao = useRef(0)
  const consultou = useRef(false)
  const ultimaAtualizacao = useRef(atualizacao)
  const [aberto, setAberto] = useState(true)
  useEffect(
    () => () => {
      geracao.current++
    },
    [],
  )
  const consultar = async () => {
    consultou.current = true
    const g = ++geracao.current
    setCarga(true)
    setLinhas(null)
    setErro('')
    setMomento('')
    try {
      const r = await carregarResumoFerias(participantes, cadastros)
      if (g === geracao.current) {
        setLinhas(r)
        setMomento(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))
      }
    } catch (e) {
      if (g === geracao.current) setErro(e instanceof Error ? e.message : 'Consulta indisponível.')
    } finally {
      if (g === geracao.current) setCarga(false)
    }
  }
  useEffect(() => {
    if (ultimaAtualizacao.current === atualizacao) return
    ultimaAtualizacao.current = atualizacao
    if (consultou.current) void consultar()
  }, [atualizacao])
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">Visão geral de férias</CardTitle>
          <Button
            size="sm"
            variant="outline"
            aria-expanded={aberto}
            onClick={() => setAberto((v) => !v)}
          >
            {aberto ? 'Recolher' : 'Expandir'}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm" hidden={!aberto}>
        <p className="text-muted-foreground">
          Consulta dos participantes ativos. Saldos parciais não representam a totalidade dos
          direitos; ausência de pagamento registrado não comprova inadimplência.
        </p>
        <Button
          variant="outline"
          disabled={carga || !participantes.length}
          onClick={() => void consultar()}
        >
          {carga ? 'Consultando…' : linhas ? 'Atualizar visão geral' : 'Consultar visão geral'}
        </Button>
        {erro && (
          <p role="alert" className="text-destructive">
            {erro}
          </p>
        )}
        {linhas && (
          <>
            <p className="text-xs text-muted-foreground">
              Consulta concluída em {momento}. Atualize antes de tomar decisões.
            </p>
            {linhas.map((l) => (
              <div key={l.id} className="rounded-md border p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{l.nome}</strong>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      selecionar(l.id)
                      setAberto(false)
                    }}
                  >
                    Abrir colaborador
                  </Button>
                </div>
                {l.resumo ? (
                  <>
                    <p>
                      Regime:{' '}
                      {l.resumo.regime === 'clt'
                        ? 'CLT'
                        : l.resumo.regime === 'domestico'
                          ? 'Doméstico'
                          : 'Não configurado'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        Saldo legal confirmado
                        <br />
                        <strong>{dias(l.resumo.saldoLegalConfirmado)}</strong>
                      </div>
                      <div>
                        Disponível confirmado
                        <br />
                        <strong>{dias(l.resumo.disponivelConfirmado)}</strong>
                      </div>
                      <div>
                        Saldo administrativo confirmado
                        <br />
                        <strong>{dias(l.resumo.saldoAdministrativoConfirmado)}</strong>
                      </div>
                    </div>
                    <p>Períodos adquiridos sem base confirmada: {l.resumo.pendentes}</p>
                    {l.resumo.historicosSemDatas > 0 && (
                      <p className="text-muted-foreground">
                        {l.resumo.historicosSemDatas} período(s) com dias históricos na base, sem
                        datas individualizadas. A base não confirma pagamento; consulte as
                        declarações no detalhamento individual.
                      </p>
                    )}
                    {l.resumo.alertas.map((a) => (
                      <p key={`${a.periodo}-${a.tipo}`}>
                        {alertas[a.tipo]} ·{' '}
                        {a.tipo === 'aquisicao'
                          ? dataBR(
                              somarDias(
                                l.resumo.periodos.find((p) => p.chave === a.periodo)!.fimAquisitivo,
                                1,
                              ),
                            )
                          : dataBR(a.periodo)}
                      </p>
                    ))}
                    {l.resumo.recessos.map((r) => (
                      <p key={r.id}>
                        Recesso · {dataBR(r.inicio)} a {dataBR(r.fim)} ·{' '}
                        {r.estado === 'programado' ? 'Programado' : 'Efetivado'}
                      </p>
                    ))}
                    {l.resumo.concessoes.map((c) => (
                      <div key={c.id} className="border-t pt-2">
                        <p>
                          Gozo: {dataBR(c.inicio)} a {dataBR(c.fim)} ·{' '}
                          {c.estado === 'programado' ? 'Programado' : 'Efetivado'}
                        </p>
                        <p>
                          {situacoes[c.situacao] ?? c.situacao} · Pago registrado:{' '}
                          {moeda(c.pagoCentavos)}
                        </p>
                        {c.saldoCentavos !== null && (
                          <p>Diferença informativa da memória: {moeda(c.saldoCentavos)}</p>
                        )}
                        {c.memoriaDesatualizada && (
                          <p className="text-muted-foreground">
                            Memória de revisão anterior; reconferir antes de novos pagamentos.
                          </p>
                        )}
                      </div>
                    ))}
                  </>
                ) : (
                  <p role="alert" className="text-destructive">
                    Não apurado: {l.erro}
                  </p>
                )}
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  )
}
