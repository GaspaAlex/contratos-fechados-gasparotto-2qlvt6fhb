/**
 * CONTROLE DE SALÁRIO PROPORCIONAL — Builds C4-D2a/C4-D2b3 + C4-E2
 * ========================================================================
 * Bloco de escolha "Salário integral / Salário proporcional" + SALÁRIO DE
 * REFERÊNCIA MANUAL (C4-E2) da seção do salário-base do ContrachequeMensal.
 * Quando o usuário escolhe proporcional:
 *   • mostra o salário contratual VIGENTE na competência (recebido pronto —
 *     resolvido pelo pai via salarioVigenteNaCompetencia; nada é presumido
 *     pela admissão);
 *   • campo para o usuário digitar os DIAS REMUNERADOS (1..31, inteiro);
 *   • divisor utilizado (fixo 30, critério do motor);
 *   • valor proporcional calculado — OBRIGATORIAMENTE pelo MOTOR existente
 *     (calcularSalarioProporcional, src/lib/ccSalarioProporcional.ts), sem
 *     duplicar fórmulas.
 *
 * C4-E2 — SALÁRIO DE REFERÊNCIA MANUAL (interface, persistência do C4-E1):
 *   • o SALÁRIO CONTRATUAL do cadastro segue exibido como está (item 1a);
 *   • opção "Utilizar salário diferente nesta competência" — por padrão
 *     DESLIGADA (checkbox): desligada = comportamento atual, sem ajuste;
 *   • ativa: campo editável "Salário de referência" em reais com máscara
 *     monetária de 2 casas (mesma máscara em centavos de FormLancamento);
 *   • desativar o checkbox pede REMOÇÃO do ajuste manual ao salvar — quem
 *     grava null no campo é o salvamento (C4-E1), não este controle;
 *   • no proporcional, a PRÉVIA usa a base que a tela resolveu (referência
 *     manual quando ativa; salário do cadastro caso contrário) — recebida
 *     pronta em `baseProporcionalCentavos` (nenhuma fórmula aqui).
 */
import { Info } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatarCentavos, mascaraCentavos } from '@/lib/ccContracheque'
import { parseValorMonetario, centavosParaTexto } from '@/lib/ccSalarioReferenciaUI'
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
  /** C4-E2: referência manual ATIVA na UI (checkbox "salário diferente"). */
  usarReferenciaManual: boolean
  /** C4-E2: texto mascarado do campo "Salário de referência" ("1.621,00"). */
  referenciaManualTexto: string
  /** C4-E2: BASE do cálculo proporcional já resolvida pela tela — a
   * referência manual quando ativa; o salário do cadastro caso contrário
   * (null = sem cadastro). A prévia usa ESTA base, não a vigente. */
  baseProporcionalCentavos: number | null
  onModoChange: (modo: ModoSalario) => void
  onDiasChange: (texto: string) => void
  /** C4-E2: liga/desliga o ajuste manual (desligar = remover ao salvar). */
  onUsarReferenciaManualChange: (usar: boolean) => void
  onReferenciaManualTextoChange: (texto: string) => void
}

/** Texto do campo → inteiro 1..31 (null = vazio/inválido) — fonte na lib pura. */
export { parseDias } from '@/lib/ccSalarioReferenciaUI'
import { parseDias } from '@/lib/ccSalarioReferenciaUI'

export default function ControleSalarioProporcional({
  modo,
  dias,
  salarioVigenteCentavos,
  usarReferenciaManual,
  referenciaManualTexto,
  baseProporcionalCentavos,
  onModoChange,
  onDiasChange,
  onUsarReferenciaManualChange,
  onReferenciaManualTextoChange,
}: PropsControleSalarioProporcional) {
  const diasNum = modo === 'proporcional' ? parseDias(dias) : null

  // MOTOR: nenhuma fórmula aqui — só chamada. Divisor 30 é o critério único.
  // A BASE é a que a tela resolveu (referência manual quando ativa; salário do
  // cadastro caso contrário) — recebida pronta em baseProporcionalCentavos.
  const resultado =
    modo === 'proporcional' && baseProporcionalCentavos !== null && diasNum !== null
      ? calcularSalarioProporcional({
          salario: baseProporcionalCentavos / 100,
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
              <Label htmlFor="cc-salario-vigente">
                {usarReferenciaManual
                  ? 'Salário de referência informado'
                  : 'Salário contratual vigente'}
              </Label>
              <p className="text-sm font-semibold tabular-nums" id="cc-salario-vigente-value">
                {baseProporcionalCentavos !== null
                  ? formatarCentavos(baseProporcionalCentavos)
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
            {baseProporcionalCentavos === null ? (
              <p className="text-amber-700 dark:text-amber-400">
                {usarReferenciaManual
                  ? 'Informe o salário de referência acima para calcular o proporcional.'
                  : 'Salário não cadastrado para esta competência — cadastre uma vigência acima ou ative o salário de referência manual.'}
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
            demonstrativo é substituído pelo valor proporcional (não é soma). Ao salvar, a
            modalidade, os dias, o divisor, o valor e o salário de referência (quando ativo) ficam
            gravados neste contracheque e são restaurados ao reabri-lo. Comissões, DSR e descontos
            seguem calculando normalmente.
          </p>
        </div>
      )}

      {/* C4-E2: ajuste manual do salário DE REFERÊNCIA desta competência */}
      <div className="space-y-2 border-t pt-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="cc-usar-referencia-manual"
            checked={usarReferenciaManual}
            onCheckedChange={(v) => onUsarReferenciaManualChange(v === true)}
            aria-describedby="cc-usar-referencia-manual-help"
          />
          <Label htmlFor="cc-usar-referencia-manual" className="cursor-pointer font-normal">
            Utilizar salário diferente nesta competência
          </Label>
        </div>
        <p className="text-xs text-muted-foreground" id="cc-usar-referencia-manual-help">
          {usarReferenciaManual
            ? 'O salário de referência informado é usado nesta competência; o cadastro salarial não é alterado.'
            : 'O salário contratual do cadastro é usado normalmente.'}
        </p>
        {usarReferenciaManual && (
          <div className="space-y-1.5 sm:max-w-64">
            <Label htmlFor="cc-referencia-manual">Salário de referência</Label>
            <Input
              id="cc-referencia-manual"
              inputMode="numeric"
              placeholder="0,00"
              value={referenciaManualTexto}
              onChange={(e) => onReferenciaManualTextoChange(mascaraCentavos(e.target.value))}
              aria-describedby="cc-referencia-manual-help"
            />
            <p className="text-xs text-muted-foreground" id="cc-referencia-manual-help">
              Em reais, com duas casas. Salvar com o campo vazio ou em zero remove o ajuste.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
