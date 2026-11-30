/**
 * CONTROLE SALÁRIO DE REFERÊNCIA — Build C4-E2 (interface, SEM persistência)
 * ========================================================================
 * Bloco da seção do salário-base do ContrachequeMensal: opção "Utilizar
 * salário diferente nesta competência" (checkbox, por padrão DESLIGADA) e,
 * quando ativa, o campo editável "Salário de referência" (máscara monetária
 * em CENTAVOS — mesmo padrão do FormLancamento, "162100" → "1.621,00") e a
 * ação de voltar ao salário do cadastro (que remove o ajuste manual).
 *
 * Este componente é PURAMENTE apresentacional: nenhum acesso a banco, nenhuma
 * gravação — quem persiste é o ContrachequeMensal via salvarSnapshotSalario
 * (C4-E1). O checkbox desligado = comportamento atual intacto (salário do
 * cadastro). Nenhum valor é fixado no código.
 */
import { RotateCcw } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarCentavos } from '@/lib/ccContracheque'

/** Máscara dígito a dígito em CENTAVOS ("162100" → "1.621,00") — sem o "R$"
 * dentro do campo, mesmo padrão do formulário de lançamentos (C2-A). */
const centavosParaTextoMascara = (centavos: number): string =>
  (centavos / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const mascaraReferencia = (texto: string): string => {
  const digitos = (texto || '')
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 11)
  if (!digitos) return ''
  return centavosParaTextoMascara(parseInt(digitos, 10))
}

/** Texto mascarado ("1.621,00") → centavos inteiros (null se vazio). */
export const referenciaTextoParaCentavos = (texto: string): number | null => {
  const digitos = (texto || '').replace(/\D/g, '')
  if (!digitos) return null
  const centavos = parseInt(digitos, 10)
  return Number.isFinite(centavos) && centavos >= 0 ? centavos : null
}

export interface PropsControleSalarioReferencia {
  /** Ajuste manual ATIVO nesta tela (checkbox marcado). */
  usarDiferente: boolean
  /** Texto do campo (já mascarado, ex. "1.621,00"); vazio = não informado. */
  textoReferencia: string
  /** Salário contratual do cadastro (vigência da competência), em centavos. */
  salarioVigenteCentavos: number | null
  /** Ajuste manual GRAVADO no registro aberto (centavos; null = sem ajuste). */
  referenciaGravadaCentavos: number | null
  /** Verdadeiro enquanto o usuário ainda não tocou no campo nesta sessão —
   * usado para preencher a máscara com o valor gravado só uma vez. */
  campoIntocado: boolean
  onUsarDiferenteChange: (ativo: boolean) => void
  onTextoChange: (texto: string) => void
  /** Pediu voltar ao salário do cadastro (limpa o ajuste; grava ao salvar). */
  onVoltarAoCadastro: () => void
}

export default function ControleSalarioReferencia({
  usarDiferente,
  textoReferencia,
  salarioVigenteCentavos,
  referenciaGravadaCentavos,
  campoIntocado,
  onUsarDiferenteChange,
  onTextoChange,
  onVoltarAoCadastro,
}: PropsControleSalarioReferencia) {
  const ajusteGravado = referenciaGravadaCentavos !== null
  // O checkbox segue o ajuste GRAVADO enquanto o usuário não decide na tela:
  // um registro salvo com ajuste reabre com a opção ativa.
  const marcado = usarDiferente || ajusteGravado
  const textoExibido = campoIntocado
    ? ajusteGravado
      ? centavosParaTextoMascara(referenciaGravadaCentavos)
      : textoReferencia
    : textoReferencia

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <Checkbox
          id="cc-usar-salario-diferente"
          checked={marcado}
          onCheckedChange={(v) => onUsarDiferenteChange(v === true)}
          aria-describedby="cc-usar-salario-diferente-help"
        />
        <div className="space-y-1">
          <Label
            htmlFor="cc-usar-salario-diferente"
            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
          >
            Utilizar salário diferente nesta competência
          </Label>
          <p className="text-xs text-muted-foreground" id="cc-usar-salario-diferente-help">
            Por padrão o contracheque usa o salário do cadastro
            {salarioVigenteCentavos !== null
              ? ` (${formatarCentavos(salarioVigenteCentavos)})`
              : ' — sem vigência salarial cadastrada nesta competência'}
            . Marcando a opção, informe abaixo o salário de referência desta competência.
          </p>
        </div>
      </div>

      {marcado && (
        <div className="grid grid-cols-1 items-end gap-2 pl-6 sm:grid-cols-[220px_1fr]">
          <div className="space-y-1">
            <Label htmlFor="cc-salario-referencia">Salário de referência</Label>
            <Input
              id="cc-salario-referencia"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0,00"
              value={textoExibido}
              onChange={(e) => onTextoChange(mascaraReferencia(e.target.value))}
            />
          </div>
          {ajusteGravado && (
            <div className="space-y-1">
              <Label htmlFor="cc-voltar-cadastro">Ajuste manual salvo neste contracheque</Label>
              <Button
                type="button"
                id="cc-voltar-cadastro"
                variant="outline"
                size="sm"
                onClick={onVoltarAoCadastro}
                aria-label="Voltar a utilizar o salário do cadastro"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Voltar ao salário do cadastro
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
