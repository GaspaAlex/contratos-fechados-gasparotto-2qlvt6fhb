import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  registrarDeclaracaoFerias,
  revogarDeclaracaoFerias,
  listarDeclaracoesFerias,
} from '@/services/ccFeriasDeclaracoes'
import {
  baseDeclaravel,
  situacaoDeclaracao,
  type DeclaracaoFerias,
} from '@/lib/ccFeriasDeclaracoes'
import type { EstadoFeriasV1 } from '@/lib/ccFeriasPersistencia'
import type { IdentidadeFerias, RevisaoFerias } from '@/lib/ccFeriasVisao'

const dataBR = (v: string) => v.split('-').reverse().join('/')

/** F6B: declaração histórica de quitação sem datas individualizadas.
 * Independente dos eventos financeiros: não cria gozo, valor, recibo ou
 * data de pagamento e não altera saldos. Revogação é registro novo imutável. */
export default function FeriasDeclaracao({
  i,
  revisao,
  estado,
  onChange,
}: {
  i: IdentidadeFerias
  revisao: RevisaoFerias | null
  estado: EstadoFeriasV1 | null
  onChange: () => void
}) {
  const [declaracoes, setDeclaracoes] = useState<DeclaracaoFerias[] | null>(null)
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [periodo, setPeriodo] = useState('')
  const [tipo, setTipo] = useState<'quitacao_total' | 'quitacao_parcial'>('quitacao_total')
  const [justificativa, setJustificativa] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [revogar, setRevogar] = useState<DeclaracaoFerias | null>(null)
  const [justRevogacao, setJustRevogacao] = useState('')
  const [confirmarRevogacao, setConfirmarRevogacao] = useState(false)

  const consultar = async () => {
    if (carregando) return
    setCarregando(true)
    setErro('')
    try {
      setDeclaracoes(await listarDeclaracoesFerias(i))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Consulta indisponível.')
    } finally {
      setCarregando(false)
    }
  }

  const registrar = async () => {
    if (!revisao || !estado || !periodo || gravando) return
    setGravando(true)
    setErro('')
    try {
      baseDeclaravel(estado.bases, periodo)
      await registrarDeclaracaoFerias(i, revisao, periodo, tipo, justificativa)
      setConfirmar(false)
      setJustificativa('')
      setPeriodo('')
      setDeclaracoes(await listarDeclaracoesFerias(i))
      onChange()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível registrar a declaração.')
    } finally {
      setGravando(false)
    }
  }

  const revogarDeclaracao = async () => {
    if (!revisao || !revogar || gravando) return
    setGravando(true)
    setErro('')
    try {
      await revogarDeclaracaoFerias(i, revisao, revogar, justRevogacao)
      setRevogar(null)
      setConfirmarRevogacao(false)
      setJustRevogacao('')
      setDeclaracoes(await listarDeclaracoesFerias(i))
      onChange()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível revogar a declaração.')
    } finally {
      setGravando(false)
    }
  }

  const baseOK = periodo
    ? (() => {
        try {
          baseDeclaravel(estado?.bases ?? {}, periodo)
          return true
        } catch {
          return false
        }
      })()
    : false
  const situacao = periodo ? situacaoDeclaracao(declaracoes ?? [], periodo) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Declaração histórica sem datas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Registro documental de quitação histórica sem datas individualizadas. Não cria gozo,
          abono, valor pago ou recibo e não altera saldos; a ausência de declaração não implica
          inadimplência. Revogação cria um novo registro imutável.
        </p>
        {erro && (
          <p role="alert" className="text-destructive">
            {erro}
          </p>
        )}
        <Button variant="outline" onClick={() => void consultar()} disabled={carregando}>
          {carregando
            ? 'Consultando…'
            : declaracoes
              ? 'Atualizar declarações'
              : 'Consultar declarações'}
        </Button>
        {declaracoes && declaracoes.length > 0 && (
          <div className="space-y-2">
            {declaracoes.map((d) => (
              <div key={d.id} className="rounded-md border p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{dataBR(d.periodo)}</strong>
                  <span>{d.tipo === 'quitacao_total' ? 'Quitação total' : 'Quitação parcial'}</span>
                  <span
                    className={d.estado === 'ativa' ? 'text-green-600' : 'text-muted-foreground'}
                  >
                    {d.estado === 'ativa' ? 'Ativa' : 'Revogada'}
                  </span>
                  {d.estado === 'ativa' && (
                    <Button size="sm" variant="outline" onClick={() => setRevogar(d)}>
                      Revogar
                    </Button>
                  )}
                </div>
                <p className="text-muted-foreground">{d.justificativa}</p>
              </div>
            ))}
          </div>
        )}
        {declaracoes && declaracoes.length === 0 && (
          <p className="text-muted-foreground">Nenhuma declaração registrada.</p>
        )}
        {revisao && estado && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="fd-periodo">Período aquisitivo</Label>
                <Input
                  id="fd-periodo"
                  value={periodo}
                  onChange={(e) => setPeriodo(e.target.value)}
                  placeholder="AAAA-AAAA"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fd-tipo">Tipo</Label>
                <select
                  id="fd-tipo"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as 'quitacao_total' | 'quitacao_parcial')}
                >
                  <option value="quitacao_total">Quitação total</option>
                  <option value="quitacao_parcial">Quitação parcial</option>
                </select>
              </div>
            </div>
            {situacao?.declarada && (
              <p className="text-muted-foreground">Já existe declaração ativa para este período.</p>
            )}
            {periodo && !baseOK && (
              <p className="text-destructive">Período sem base confirmada na revisão vigente.</p>
            )}
            <Button
              onClick={() => setConfirmar(true)}
              disabled={!periodo || !baseOK || !justificativa.trim() || gravando}
            >
              Registrar declaração
            </Button>
          </>
        )}
        <Dialog open={confirmar} onOpenChange={setConfirmar}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmar declaração</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <p>
                Período {periodo ? dataBR(periodo) : ''} ·{' '}
                {tipo === 'quitacao_total' ? 'Quitação total' : 'Quitação parcial'}
              </p>
              <div className="space-y-1">
                <Label htmlFor="fd-just">Justificativa</Label>
                <Input
                  id="fd-just"
                  value={justificativa}
                  onChange={(e) => setJustificativa(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <p className="text-muted-foreground">
                A declaração é imutável. Para desfazer, será necessário registrar uma revogação
                nova. Nenhum efeito financeiro será produzido.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmar(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void registrar()} disabled={gravando || !justificativa.trim()}>
                Confirmar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={!!revogar} onOpenChange={(o) => !o && setRevogar(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Revogar declaração</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <p>
                A declaração de {revogar ? dataBR(revogar.periodo) : ''} permanecerá no histórico
                como revogada. Será criado um novo registro imutável de revogação.
              </p>
              <div className="space-y-1">
                <Label htmlFor="fd-just-rev">Justificativa da revogação</Label>
                <Input
                  id="fd-just-rev"
                  value={justRevogacao}
                  onChange={(e) => setJustRevogacao(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRevogar(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => setConfirmarRevogacao(true)}
                disabled={!justRevogacao.trim() || gravando}
              >
                Revogar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={confirmarRevogacao} onOpenChange={setConfirmarRevogacao}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmar revogação</DialogTitle>
            </DialogHeader>
            <p className="text-sm">
              Confirmar a revogação da declaração {revogar ? dataBR(revogar.periodo) : ''}? Será
              registrado um novo registro imutável. Nenhum efeito financeiro será produzido.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmarRevogacao(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void revogarDeclaracao()} disabled={gravando}>
                Confirmar revogação
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
