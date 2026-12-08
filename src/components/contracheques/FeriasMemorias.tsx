import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  consultarMemoriasFerias,
  prepararDemonstrativoFerias,
  montarDemonstrativoFeriasHtml,
  type RegistroMemoriaFerias,
  type SimulacaoFerias,
} from '@/lib/ccFeriasMemorias'
import {
  listarMemoriasFerias,
  registrarMemoriaFerias,
  conferirHistoricoParaImpressao,
} from '@/services/ccFeriasMemorias'
import type { IdentidadeFerias, RevisaoFerias } from '@/lib/ccFeriasVisao'

type Props = {
  identidade: IdentidadeFerias
  admissao: string
  revisao: RevisaoFerias
  hoje: string
  nome: string
  gozoId: string
  abonoId: string
  resultado: SimulacaoFerias | null
  ocupado: boolean
  aoAlterar: () => void
}
export default function FeriasMemorias(p: Props) {
  const [registros, setRegistros] = useState<RegistroMemoriaFerias[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState('')
  const [motivo, setMotivo] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const trava = useRef(false)
  const executar = async (acao: () => Promise<void>) => {
    if (trava.current || p.ocupado) return
    trava.current = true
    setOcupado(true)
    setErro('')
    setMsg('')
    try {
      await acao()
    } catch (e) {
      setRegistros(null)
      setErro(
        e instanceof Error
          ? e.message
          : 'Operação não confirmada. Consulte novamente antes de tentar.',
      )
    } finally {
      trava.current = false
      setOcupado(false)
      setConfirmado(false)
    }
  }
  const consultar = () =>
    executar(async () => {
      setRegistros(null)
      setRegistros(await listarMemoriasFerias(p.identidade))
    })
  const salvar = () =>
    executar(async () => {
      if (
        !confirmado ||
        !registros ||
        !p.resultado?.memoria.aptoConferencia ||
        motivo.trim().length < 5 ||
        motivo.trim().length > 2000
      )
        return
      const novo = await registrarMemoriaFerias(
        p.identidade,
        p.admissao,
        p.revisao,
        registros,
        p.gozoId,
        p.abonoId,
        p.resultado,
        motivo,
        true,
      )
      // A resposta de criação não equivale à quitação. Releitura explícita posterior é necessária para imprimir.
      setRegistros(null)
      setMotivo('')
      p.aoAlterar()
      setMsg(
        `Memória registrada (${novo.evento_id}). Consulte o histórico novamente para imprimir. Nenhum pagamento confirmado.`,
      )
    })
  let resumo: ReturnType<typeof consultarMemoriasFerias> | null = null
  let erroLeitura = ''
  if (registros)
    try {
      resumo = consultarMemoriasFerias(
        p.identidade,
        p.admissao,
        p.revisao,
        p.hoje,
        registros,
        p.gozoId,
      )
    } catch (e) {
      erroLeitura = e instanceof Error ? e.message : 'Histórico inválido.'
    }
  const podeImprimir =
    !!resumo?.calculo &&
    resumo.calculo.revisaoDireitosId === p.revisao.id &&
    !resumo.gozoCancelado &&
    !resumo.historicoQuitado &&
    resumo.pagoCentavos === null
  const podeSalvar =
    !!resumo &&
    !resumo.gozoCancelado &&
    !resumo.historicoQuitado &&
    (resumo.pagoCentavos === null ||
      ['pagamento_registrado', 'excedente_a_conferir'].includes(resumo.situacao)) &&
    !!p.resultado?.memoria.aptoConferencia
  const imprimir = () => {
    if (!registros || !podeImprimir || trava.current || p.ocupado) return
    const w = window.open('', '_blank')
    if (!w) {
      setErro('Permita a abertura de pop-ups para imprimir.')
      return
    }
    w.opener = null
    void executar(async () => {
      try {
        const atuais = await conferirHistoricoParaImpressao(p.identidade, p.revisao, registros)
        const html = montarDemonstrativoFeriasHtml(
          prepararDemonstrativoFerias(
            p.identidade,
            p.admissao,
            p.revisao,
            p.hoje,
            atuais,
            p.gozoId,
            p.nome,
          ),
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
  return (
    <div className="space-y-3 rounded-md border p-3 text-sm">
      <h4 className="font-semibold">Memória financeira e demonstrativo de conferência</h4>
      <p className="text-muted-foreground">
        Registro imutável dos insumos conferidos e do cálculo. Não comprova pagamento nem altera a
        folha. Consulte o histórico antes de registrar ou imprimir.
      </p>
      <Button variant="outline" disabled={ocupado || p.ocupado} onClick={() => void consultar()}>
        {ocupado ? 'Processando…' : 'Consultar histórico financeiro'}
      </Button>
      {erroLeitura && (
        <p role="alert" className="text-destructive">
          {erroLeitura}
        </p>
      )}
      {resumo && (
        <div className="space-y-2">
          <p>
            Situação registrada: {resumo.situacao.replace(/_/g, ' ')}. A ausência de registro não
            confirma ausência de pagamento.
          </p>
          {resumo.calculo && (
            <p>
              Última memória ativa: {resumo.calculo.data.split('-').reverse().join('/')} · Líquido
              estimado:{' '}
              {(resumo.calculo.memoria.liquidoEstimadoCentavos! / 100).toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              })}
              {resumo.calculo.revisaoDireitosId !== p.revisao.id
                ? ' · Revisão anterior: reconferir antes da emissão.'
                : ''}
            </p>
          )}
          <Button
            variant="outline"
            disabled={!podeImprimir || ocupado || p.ocupado}
            onClick={imprimir}
          >
            Imprimir demonstrativo (sem quitação)
          </Button>
        </div>
      )}
      {podeSalvar && (
        <div className="space-y-2">
          <Label htmlFor="ferias-mem-motivo">Justificativa do registro</Label>
          <Input
            id="ferias-mem-motivo"
            value={motivo}
            maxLength={2000}
            disabled={ocupado || p.ocupado}
            onChange={(e) => {
              setMotivo(e.target.value)
              setConfirmado(false)
            }}
          />
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={confirmado}
              disabled={ocupado || p.ocupado}
              onChange={(e) => setConfirmado(e.target.checked)}
            />
            Conferi os insumos e os valores da simulação. Autorizo registrar somente a memória, sem
            confirmar pagamento. Se houver antecipações, reconferi sua conciliação antes de
            atualizar a memória.
          </label>
          <Button
            disabled={!confirmado || motivo.trim().length < 5 || ocupado || p.ocupado}
            onClick={() => void salvar()}
          >
            Registrar memória de cálculo
          </Button>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-destructive">
          {erro} Consulte novamente antes de qualquer nova tentativa; não há retry automático.
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  )
}
