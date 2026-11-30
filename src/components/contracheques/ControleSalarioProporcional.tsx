/**
 * CONTROLE DE SALÁRIO PROPORCIONAL — Build C4-D2a (interface, SEM persistência)
 * ========================================================================
 * Bloco de escolha "Salário integral / Salário proporcional" da seção do
 * salário-base do ContrachequeMensal. Quando o usuário escolhe proporcional:
 *   • mostra o salário contratual VIGENTE na competência (recebido pronto —
 *     resolvido pelo pai via salarioVigenteNaCompetencia; nada é presumido
 *     pela admissão);
 *   • campo para o usuário digitar os DIAS REMUNERADOS (1..31, inteiro);
 *   • divisor utilizado (fixo 30, critério do motor);
 *   • valor proporcional calculado — OBRIGATORIAMENTE pelo MOTOR existente
 *     (calcularSalarioProporcional, src/lib/ccSalarioProporcional.ts), sem
 *     duplicar fórmulas.
 *
 * LIMITAÇÃO TEMPORÁRIA desta rodada: NÃO persiste nada. Enquanto o modo
 * proporcional estiver ativo, o SALVAMENTO do contracheque é BLOQUEADO —
 * quem bloqueia é o ContrachequeMensal, que recebe o sinal via props
 * (modo + dias). O salvamento dos contracheques INTEGRAIS segue exatamente
 * como hoje. Banco, cc_salarios, histórico salarial e contracheques salvos
 * não são tocados.
 */
import { Info } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatarCentavos } from '@/lib/ccContracheque'
import {
  calcularSalarioProporcional,
  DIVISOR_PROPORCIONAL,
  DIAS_MAXIMOS,
} from '@/lib/ccSalarioProporcional'

export type ModoSalario = 'integral' | 'proporcional'

export interface PropsControleSalarioProporcional {
  modo: ModoSalario
  dias: string // texto do campo (validado só na conversão)
  /** Salário contratual vigente na competência, em centavos (null = sem cadastro). */
  salarioVigenteCentavos: number | null
  onModoChange: (modo: ModoSalario) => void
  onDiasChange: (texto: string) => void
}

/** Texto do campo → inteiro 1..31 (null = vazio/inválido). */
export function parseDias(texto: string): number | null {
  const t = (texto || '').trim()
  if (!t) return null
  if (!/^\d{1,2}$/.test(t)) return null
  const n = Number(t)
  if (!Number.isInteger(n) || n < 1 || n > DIAS_MAXIMOS) return null
  return n
}

export default function ControleSalarioProporcional({
  modo,
  dias,
  salarioVigenteCentavos,
  onModoChange,
  onDiasChange,
}: PropsControleSalarioProporcional) {
  const diasNum = modo === 'proporcional' ? parseDias(dias) : null

  // MOTOR: nenhuma fórmula aqui — só chamada. Divisor 30 é o critério único.
  const resultado =
    modo === 'proporcional' && salarioVigenteCentavos !== null && diasNum !== null
      ? calcularSalarioProporcional({
          salario: salarioVigenteCentavos / 100,
          dias: diasNum,
          divisor: DIVISOR_PROPORCIONAL,
        })
      : null

  return (
    <div
      className="space-y-2 rounded-lg border bg-muted/30 p-3"
      role="group"
      aria-label="Salário-base do demonstrativo"
    >
      <div className="space-y-1.5">
        <Label htmlFor="cc-modo-salario">Tipo de salário</Label>
        <Select value={modo} onValueChange={(v) => onModoChange(v as ModoSalario)}>
          <SelectTrigger id="cc-modo-salario" className="sm:w-72">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="integral">Salário integral</SelectItem>
            <SelectItem value="proporcional">Salário proporcional</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {modo === 'proporcional' && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cc-salario-vigente">Salário contratual vigente</Label>
              <p className="text-sm font-semibold tabular-nums" id="cc-salario-vigente-value">
                {salarioVigenteCentavos !== null
                  ? formatarCentavos(salarioVigenteCentavos)
                  : 'Não cadastrado'}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cc-dias-remunerados">Dias remunerados</Label>
              <Input
                id="cc-dias-remunerados"
                inputMode="numeric"
                placeholder={`1 a ${DIAS_MAXIMOS}`}
                value={dias}
                onChange={(e) => onDiasChange(e.target.value.replace(/\D/g, '').slice(0, 2))}
                aria-describedby="cc-dias-remunerados-help"
              />
              <p className="text-xs text-muted-foreground" id="cc-dias-remunerados-help">
                Informe um número inteiro de 1 a {DIAS_MAXIMOS} dias.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Divisor utilizado</Label>
              <p className="text-sm font-semibold tabular-nums">{DIVISOR_PROPORCIONAL}</p>
            </div>
          </div>

          <div className="rounded-md border px-3 py-2 text-sm">
            {salarioVigenteCentavos === null ? (
              <p className="text-amber-700 dark:text-amber-400">
                Salário não cadastrado para esta competência — cadastre uma vigência acima para
                calcular o proporcional.
              </p>
            ) : resultado === null || !resultado.ok ? (
              <p className="text-muted-foreground">
                {resultado === null
                  ? `Informe os dias remunerados para calcular o valor proporcional (1 a ${DIAS_MAXIMOS}).`
                  : resultado.erro}
              </p>
            ) : (
              <p>
                Valor proporcional:{' '}
                <span className="font-semibold tabular-nums">
                  {formatarCentavos(resultado.valorCentavos)}
                </span>
                {resultado.integral && (
                  <span className="text-muted-foreground">
                    {' '}
                    (dias ≥ {DIVISOR_PROPORCIONAL}: mês completo — valor integral)
                  </span>
                )}
              </p>
            )}
          </div>

          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden />O salário-base do
            demonstrativo é substituído pelo valor proporcional (não é soma). Enquanto o modo
            proporcional estiver ativo, o salvamento deste contracheque fica bloqueado — será
            habilitado na etapa seguinte. Comissões, DSR e descontos seguem calculando normalmente.
          </p>
        </div>
      )}
    </div>
  )
}
