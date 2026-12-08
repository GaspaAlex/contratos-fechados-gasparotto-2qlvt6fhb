import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { IdentidadeFerias, RevisaoFerias } from '@/lib/ccFeriasVisao'
import { lerDeclaracoes, type DeclaracaoFerias } from '@/lib/ccFeriasDeclaracoes'
import { listarDeclaracoesFerias, registrarDeclaracaoFerias } from '@/services/ccFeriasDeclaracoes'
export default function FeriasDeclaracao({
  identidade,
  admissao,
  revisao,
  periodo,
  ocupado,
  aoAlterar,
}: {
  identidade: IdentidadeFerias
  admissao: string
  revisao: RevisaoFerias
  periodo: string
  ocupado: boolean
  aoAlterar: () => void
}) {
  const [linhas, setLinhas] = useState<DeclaracaoFerias[] | null>(null)
  const [motivo, setMotivo] = useState(''),
    [confirmado, setConfirmado] = useState(false)
  const [carga, setCarga] = useState(false),
    [erro, setErro] = useState(''),
    [mensagem, setMensagem] = useState('')
  const trava = useRef(false)
  const ultima = linhas ? lerDeclaracoes(identidade, periodo, linhas) : null
  const quitado = ultima?.situacao === 'quitado'
  const executar = async (gravar: boolean) => {
    if (
      trava.current ||
      ocupado ||
      (gravar && (!linhas || !confirmado || motivo.trim().length < 5))
    )
      return
    trava.current = true
    setCarga(true)
    setErro('')
    setMensagem('')
    setConfirmado(false)
    try {
      if (gravar && linhas) {
        await registrarDeclaracaoFerias(
          identidade,
          admissao,
          revisao,
          periodo,
          linhas,
          quitado ? 'revogado' : 'quitado',
          motivo.trim(),
        )
        setLinhas(null)
        setMotivo('')
        aoAlterar()
        setMensagem('Declaração registrada.')
        try {
          setLinhas(await listarDeclaracoesFerias(identidade, periodo))
        } catch (e) {
          setErro(
            'Declaração registrada, mas a nova consulta falhou. Consulte novamente antes de qualquer ação.',
          )
        }
      } else setLinhas(await listarDeclaracoesFerias(identidade, periodo))
    } catch (e) {
      setLinhas(null)
      setErro(
        (e instanceof Error ? e.message : 'Operação indisponível') +
          ' Consulte novamente; não repita gravação sem conferir.',
      )
    } finally {
      trava.current = false
      setCarga(false)
    }
  }
  return (
    <div className="border-t pt-3 space-y-2">
      <p className="font-medium">Quitação de férias anteriores</p>
      <p className="text-muted-foreground">
        Declaração dos dias históricos já confirmados. Não registra valor, data de pagamento ou
        recibo.
      </p>
      <Button
        size="sm"
        variant="outline"
        disabled={carga || ocupado}
        onClick={() => void executar(false)}
      >
        {carga ? 'Aguarde…' : 'Consultar declarações'}
      </Button>
      {erro && (
        <p role="alert" className="text-destructive">
          {erro}
        </p>
      )}
      {mensagem && <p role="status">{mensagem}</p>}
      {linhas && (
        <>
          <p className={quitado ? 'font-medium text-green-700 dark:text-green-300' : 'font-medium'}>
            {quitado ? 'Quitação histórica declarada pelo gestor' : 'Quitação não confirmada'}
          </p>
          {linhas.map((d) => (
            <p key={d.id} className="text-xs">
              #{d.numero} ·{' '}
              {d.situacao === 'quitado' ? 'Declaração de quitação' : 'Revogação da declaração'} ·{' '}
              {new Date(d.created.replace(' ', 'T')).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
              })}{' '}
              · {d.motivo}
            </p>
          ))}
          <Label htmlFor={'declaracao-' + periodo}>Justificativa</Label>
          <Input
            id={'declaracao-' + periodo}
            value={motivo}
            maxLength={2000}
            disabled={carga || ocupado}
            onChange={(e) => {
              setMotivo(e.target.value)
              setConfirmado(false)
            }}
          />
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={confirmado}
              disabled={carga || ocupado}
              onChange={(e) => setConfirmado(e.target.checked)}
            />
            {quitado
              ? 'Confirmo que devo revogar a declaração anterior.'
              : 'Confirmo que os dias históricos desta base foram integralmente quitados.'}
          </label>
          <Button
            size="sm"
            disabled={carga || ocupado || !confirmado || motivo.trim().length < 5}
            onClick={() => void executar(true)}
          >
            {quitado ? 'Revogar declaração' : 'Declarar quitação histórica'}
          </Button>
        </>
      )}
    </div>
  )
}
