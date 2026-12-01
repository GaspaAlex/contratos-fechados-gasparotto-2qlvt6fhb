/**
 * CONTROLE SALÁRIO DE REFERÊNCIA — Build C4-E2/C4-E2b (interface)
 * ========================================================================
 * Bloco da seção do salário-base do ContrachequeMensal: opção "Utilizar
 * salário diferente nesta competência" (checkbox, por padrão DESLIGADA) e,
 * quando ativa, o campo editável "Salário de referência" (máscara monetária
 * em CENTAVOS — mesmo padrão do FormLancamento, "162100" → "1.621,00") e a
 * ação de voltar ao salário do cadastro (que remove o ajuste manual).
 *
 * Este componente é PURAMENTE apresentacional: nenhum acesso a banco, nenhuma
 * gravação — quem persiste é o ContrachequeMensal via salvarSnapshotSalario
 * (C4-E1). O checkbox desligado = comportamento atual (salário do cadastro).
 * Nenhum valor é fixado no código.
 *
 * C4-E2b (INTEGRAÇÃO): o pai controla o checkbox e o campo pelo ESTADO da
 * tela (usarDiferente + textoReferencia, inicializados de
 * estadoInicialDoAjuste ao abrir o registro — inclusive preenchendo a máscara
 * com o valor gravado) e a máscara do campo é a MESMA de toda a tela
 * (mascaraCentavos — ccContracheque.ts): nenhuma máscara local duplicada.
 */
import { RotateCcw } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarCentavos, mascaraCentavos } from '@/lib/ccContracheque'

export interface PropsControleSalarioReferencia {
  /** Ajuste manual ATIVO nesta tela (checkbox marcado). */
  usarDiferente: boolean
  /** Texto do campo (já mascarado, ex. "1.621,00"); vazio = não informado. */
  textoReferencia: string
  /** Salário contratual do cadastro (vigência da competência), em centavos. */
  salarioVigenteCentavos: number | null
  /** Ajuste manual GRAVADO no registro aberto (centavos; null = sem ajuste). */
  referenciaGravadaCentavos: number | null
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
  onUsarDiferenteChange,
  onTextoChange,
  onVoltarAoCadastro,
}: PropsControleSalarioReferencia) {
  const ajusteGravado = referenciaGravadaCentavos !== null
  // C4-E2b: o PAI inicializa usarDiferente a partir do AJUSTE GRAVADO ao abrir
  // (estadoInicialDoAjuste) — um registro salvo com ajuste reabre com a opção
  // ativa. Aqui o checkbox é o ESTADO DA TELA: desmarcar volta ao salário do
  // cadastro (a remoção do gravado é efetiva apenas no salvamento explícito).
  const marcado = usarDiferente
  // O TEXTO exibido é sempre o estado do pai — que o preenche com o valor
  // GRAVADO ao abrir (estadoInicialDoAjuste). Nenhuma lógica local de
  // preenchimento: o mesmo valor restaurado é o mesmo editado depois.
  const textoExibido = textoReferencia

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
            . Marcando a opção, informe abaixo o salário de referência desta competência; a remoção
            do ajuste só é efetivada ao salvar.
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
              onChange={(e) => onTextoChange(mascaraCentavos(e.target.value))}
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
