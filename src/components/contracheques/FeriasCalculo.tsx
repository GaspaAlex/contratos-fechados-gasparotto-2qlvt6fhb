import { useState } from 'react'
import FeriasMemorias from './FeriasMemorias'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { consultarFontesCalculoFerias } from '@/services/ccFeriasCalculo'
import {
  centavosDigitados,
  confirmarVariaveisZero,
  historicoConferido,
  prepararSimulacaoFerias,
  type LinhaMediaUI,
} from '@/lib/ccFeriasCalculoUI'
import { somarDias } from '@/lib/ccFeriasDireitos'
import { salarioNaData } from '@/lib/ccFeriasFinanceiro'
import type { IdentidadeFerias, RevisaoFerias, projetarFerias } from '@/lib/ccFeriasVisao'

type Props = {
  identidade: IdentidadeFerias
  nome: string
  admissao: string
  revisao: RevisaoFerias
  hoje: string
  visao: ReturnType<typeof projetarFerias>
  ocupado: boolean
  aoAlterar: () => void
}
const br = (v: number | null | undefined) =>
  v == null ? '—' : (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (s: string) => s.split('-').reverse().join('/')
const msg = (e: unknown) =>
  e instanceof Error ? e.message : 'Não foi possível concluir a consulta.'
const classe = 'w-full rounded-md border bg-background p-2 text-sm'
export default function FeriasCalculo(p: Props) {
  const [id, setId] = useState('')
  const gs =
    p.visao.estado?.historico.gozos.filter(
      (g) => g.estado !== 'cancelado' && g.modalidade !== 'coletiva',
    ) ?? []
  const g = gs.find((x) => x.id === id)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Simulação financeira de férias</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Simulação somente para conferência. O registro de memória exige confirmação expressa; não
          confirma pagamento nem altera a folha mensal.
        </p>
        {!gs.length ? (
          <p className="text-sm">
            Registre uma programação ou um gozo histórico para simular os valores.
          </p>
        ) : (
          <>
            <Label htmlFor="ferias-calc-gozo">Concessão</Label>
            <select
              id="ferias-calc-gozo"
              className={classe}
              value={id}
              disabled={p.ocupado}
              onChange={(e) => setId(e.target.value)}
            >
              <option value="">Selecione</option>
              {gs.map((x) => (
                <option key={x.id} value={x.id}>
                  {dataBR(x.inicio)} a {dataBR(x.fim)} · {x.estado}
                </option>
              ))}
            </select>
            {g && <Datas key={g.id} {...p} gozoId={g.id} inicio={g.inicio} periodo={g.periodo} />}
          </>
        )}
      </CardContent>
    </Card>
  )
}
function Datas(p: Props & { gozoId: string; inicio: string; periodo: string }) {
  const [concessao, setConcessao] = useState(p.inicio)
  const [pagamento, setPagamento] = useState(somarDias(p.inicio, -2))
  const [abono, setAbono] = useState('')
  const abonos =
    p.visao.estado?.historico.abonos.filter(
      (a) => a.periodo === p.periodo && a.estado !== 'cancelado',
    ) ?? []
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="fc-data">Data de referência da concessão</Label>
          <Input
            id="fc-data"
            type="date"
            value={concessao}
            max={p.inicio}
            disabled={p.ocupado}
            onChange={(e) => setConcessao(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="fc-pag">Pagamento previsto</Label>
          <Input
            id="fc-pag"
            type="date"
            value={pagamento}
            disabled={p.ocupado}
            onChange={(e) => setPagamento(e.target.value)}
          />
        </div>
      </div>
      <Label htmlFor="fc-abono">Abono vinculado nesta simulação</Label>
      <select
        id="fc-abono"
        className={classe}
        value={abono}
        disabled={p.ocupado}
        onChange={(e) => setAbono(e.target.value)}
      >
        <option value="">Sem abono</option>
        {abonos.map((a) => (
          <option key={a.id} value={a.id}>
            {a.dias} dias · {a.estado}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">
        Confira a data de referência do salário e das médias. O vínculo financeiro definitivo do
        abono será validado na etapa de registro.
      </p>
      {concessao && pagamento && (
        <Insumos
          key={[concessao, pagamento, abono].join('|')}
          {...p}
          concessao={concessao}
          pagamento={pagamento}
          abonoId={abono}
        />
      )}
    </div>
  )
}
function Insumos(
  p: Props & { gozoId: string; concessao: string; pagamento: string; abonoId: string },
) {
  const [base, setBase] = useState<Awaited<ReturnType<typeof consultarFontesCalculoFerias>> | null>(
    null,
  )
  const [linhas, setLinhas] = useState<LinhaMediaUI[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [dep, setDep] = useState('0')
  const [ded, setDed] = useState('0')
  const [fixos, setFixos] = useState('0')
  const [semVariaveis, setSemVariaveis] = useState(false)
  const [confirmarZeros, setConfirmarZeros] = useState(false)
  const [resultado, setResultado] = useState<ReturnType<typeof prepararSimulacaoFerias> | null>(
    null,
  )
  const invalidar = () => {
    setResultado(null)
    setErro('')
  }
  const carregar = async () => {
    if (carregando || p.ocupado) return
    setCarregando(true)
    invalidar()
    setBase(null)
    setLinhas([])
    setSemVariaveis(false)
    setConfirmarZeros(false)
    try {
      const b = await consultarFontesCalculoFerias(p.identidade, p.admissao, p.concessao)
      setBase(b)
      setLinhas(b.linhas)
    } catch (e) {
      setErro(msg(e))
    } finally {
      setCarregando(false)
    }
  }
  const mudar = (idx: number, campo: 'comissao' | 'dsr' | 'outras', valor: string) => {
    invalidar()
    setConfirmarZeros(false)
    setLinhas((ls) =>
      ls.map((l, j) =>
        j === idx ? { ...l, [campo]: valor, alterada: true, confirmada: false } : l,
      ),
    )
  }
  const calcular = () => {
    if (!base || p.ocupado) return
    invalidar()
    try {
      if (!/^\d+$/.test(dep)) throw new Error('Informe quantidade inteira de dependentes.')
      setResultado(
        prepararSimulacaoFerias(p.identidade, p.admissao, p.revisao, p.hoje, p.gozoId, p.abonoId, {
          concessao: p.concessao,
          pagamentoPrevisto: p.pagamento,
          vigencias: base.vigencias,
          tabelas: base.tabelas,
          historico: historicoConferido(linhas),
          dependentes: Number(dep),
          outrasDeducoesIrrfCentavos: centavosDigitados(ded),
          outrosFixosCentavos: centavosDigitados(fixos),
          ...(semVariaveis && !linhas.length
            ? { semVariaveisConfirmado: 'Ausência de variáveis conferida pelo gestor' }
            : {}),
        }),
      )
    } catch (e) {
      setErro(msg(e))
    }
  }
  let salarioTexto = '—'
  if (base)
    try {
      const s = salarioNaData(base.vigencias, p.concessao)
      salarioTexto = s ? br(s.valorCentavos) : 'Não localizado'
    } catch (e) {
      salarioTexto = msg(e)
    }
  return (
    <div className="space-y-3 border-t pt-3">
      <Button variant="outline" disabled={carregando || p.ocupado} onClick={() => void carregar()}>
        {carregando
          ? 'Consultando…'
          : base
            ? 'Atualizar fontes remuneratórias'
            : 'Buscar salários, folhas e tabelas'}
      </Button>
      {base && (
        <>
          <p className="text-sm">
            Salário vigente na referência: <strong>{salarioTexto}</strong>
          </p>
          <p className="text-xs text-muted-foreground">
            Confira cada competência. Os valores de comissão e DSR vêm da grade de vencimentos;
            snapshots não são somados. Outras variáveis devem ser conferidas e preenchidas
            manualmente. Ausência de folha não significa zero.
          </p>
          {linhas.length > 0 && (
            <div className="rounded-md border p-3 space-y-2">
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmarZeros}
                  disabled={p.ocupado}
                  onChange={(e) => setConfirmarZeros(e.target.checked)}
                />
                Confirmo que não houve comissões, DSR adicional ou outras variáveis em nenhuma das
                competências, inclusive meses sem folha.
              </label>
              <Button
                variant="outline"
                size="sm"
                disabled={!confirmarZeros || p.ocupado}
                onClick={() => {
                  invalidar()
                  setConfirmarZeros(false)
                  try {
                    setLinhas(confirmarVariaveisZero(linhas))
                  } catch (e) {
                    setErro(msg(e))
                  }
                }}
              >
                Confirmar todos os meses sem variáveis
              </Button>
              <p className="text-xs text-muted-foreground">
                {linhas.filter((l) => l.confirmada).length}/{linhas.length} competências conferidas.
                Valores não zero não serão substituídos.
              </p>
            </div>
          )}
          <details open={linhas.some((l) => !l.confirmada)}>
            <summary className="cursor-pointer text-sm font-medium">
              Conferir competências mês a mês
            </summary>
            {linhas.map((l, i) => (
              <div key={l.competencia} className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">{l.competencia}</p>
                <p className="text-xs break-all text-muted-foreground">{l.fonte}</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(['comissao', 'dsr', 'outras'] as const).map((k) => (
                    <div key={k}>
                      <Label htmlFor={`fc-${i}-${k}`}>
                        {k === 'comissao'
                          ? 'Comissão (R$)'
                          : k === 'dsr'
                            ? 'DSR (R$)'
                            : 'Outras variáveis (R$)'}
                      </Label>
                      <Input
                        id={`fc-${i}-${k}`}
                        inputMode="decimal"
                        value={l[k]}
                        disabled={p.ocupado}
                        onChange={(e) => mudar(i, k, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={l.confirmada}
                    disabled={p.ocupado}
                    onChange={(e) => {
                      invalidar()
                      setLinhas((ls) =>
                        ls.map((x, j) => (j === i ? { ...x, confirmada: e.target.checked } : x)),
                      )
                    }}
                  />
                  Conferi os valores desta competência, inclusive zeros.
                </label>
              </div>
            ))}
          </details>
          {!linhas.length && (
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={semVariaveis}
                onChange={(e) => {
                  invalidar()
                  setSemVariaveis(e.target.checked)
                }}
              />
              Confirmo ausência de variáveis neste caso sem competências anteriores.
            </label>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <Label htmlFor="fc-dep">Dependentes IRRF</Label>
              <Input
                id="fc-dep"
                inputMode="numeric"
                value={dep}
                onChange={(e) => {
                  invalidar()
                  setDep(e.target.value)
                }}
              />
            </div>
            <div>
              <Label htmlFor="fc-ded">Outras deduções IRRF (R$)</Label>
              <Input
                id="fc-ded"
                inputMode="decimal"
                value={ded}
                onChange={(e) => {
                  invalidar()
                  setDed(e.target.value)
                }}
              />
            </div>
            <div>
              <Label htmlFor="fc-fixos">Outros fixos mensais (R$)</Label>
              <Input
                id="fc-fixos"
                inputMode="decimal"
                value={fixos}
                onChange={(e) => {
                  invalidar()
                  setFixos(e.target.value)
                }}
              />
            </div>
          </div>
          <Button disabled={p.ocupado} onClick={calcular}>
            Simular valores
          </Button>
        </>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      {resultado && <Resultado memoria={resultado.memoria} />}
      <FeriasMemorias
        key={resultado ? JSON.stringify(resultado.entrada) : 'sem-simulacao'}
        {...p}
        resultado={resultado}
      />
    </div>
  )
}
function Resultado({
  memoria: m,
}: {
  memoria: ReturnType<typeof prepararSimulacaoFerias>['memoria']
}) {
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm" role="status">
      <h4 className="font-semibold">
        {m.aptoConferencia
          ? 'Estimativa para conferência'
          : 'Cálculo incompleto — não utilizar para pagamento'}
      </h4>
      {m.pendencias.map((x, i) => (
        <p key={i} className="text-destructive">
          {x}
        </p>
      ))}
      <p>
        Gozo: {m.dias} dias · Abono: {m.abonoDias} dias
      </p>
      <p>Divisor das médias: {m.medias.divisor}</p>
      <p>
        Média de comissões: {br(m.medias.medias.comissao)} · DSR: {br(m.medias.medias.dsr)} ·
        Outras: {br(m.medias.medias.outras)}
      </p>
      {m.aptoConferencia && (
        <>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ['Salário proporcional', m.gozo.salario],
              ['Comissões proporcionais', m.gozo.comissoes],
              ['DSR proporcional', m.gozo.dsr],
              ['Outras parcelas do gozo', m.gozo.outrasVariaveis + m.gozo.outrosFixos],
              ['Abono', m.valorAbonoCentavos],
              ['Terço do gozo', m.tercoGozoCentavos],
              ['Terço do abono', m.tercoAbonoCentavos],
              ['Bruto', m.brutoCentavos],
              ['Provisão INSS', m.provisaoInss?.totalInssCentavos],
              ['IRRF estimado', m.irrf?.irrfFinalCentavos],
              ['Líquido estimado', m.liquidoEstimadoCentavos],
            ].map(([k, v]) => (
              <div key={String(k)} className="contents">
                <dt>{k}</dt>
                <dd className="text-right font-medium">{br(v as number | null | undefined)}</dd>
              </div>
            ))}
          </dl>
          <p className="font-medium">Rateio de férias por competência</p>
          {m.competencias.map((c) => (
            <p key={c.competencia}>
              {c.competencia}: {c.dias} dias · base INSS férias {br(c.baseInssFeriasCentavos)} ·
              provisão rateada {br(c.provisaoRateadaCentavos)}
            </p>
          ))}
        </>
      )}
      {m.avisos.map((x, i) => (
        <p className="text-muted-foreground" key={i}>
          {x}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">
        INSS definitivo depende da conciliação mensal. Esta simulação não registra quitação nem
        altera a folha. Tabelas futuras indisponíveis não serão presumidas.
      </p>
    </div>
  )
}
