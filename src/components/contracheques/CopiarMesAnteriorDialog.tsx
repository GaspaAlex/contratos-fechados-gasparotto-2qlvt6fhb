/**
 * DIALOG — SELEÇÃO DOS LANÇAMENTOS DO MÊS ANTERIOR (Build C2-B)
 * ========================================================================
 * Lista os lançamentos MANUAIS do contracheque salvo do mês anterior, NA
 * ORDEM GRAVADA na competência de origem (vencimentos e descontos separados —
 * a mesma ordenarLancamentos da tela/impressão), com checkbox de seleção
 * (TODOS iniciam DESMARCADOS). Nada é gravado aqui: confirmar apenas devolve
 * os itens escolhidos ao componente pai, que os acrescenta ao ESTADO da tela
 * preservando a ordem relativa da origem — o salvamento segue o fluxo normal
 * do rascunho ("Salvar rascunho" → planejarSyncLancamentos).
 *
 * Não lista salário-base (preenchido pelo cadastro) nem rubricas automáticas
 * do C3-B (comissao/dsr_comissao) — o filtro já acontece na lib pura
 * (lancamentosManuaisOrigem, em ccCopiarMesAnterior.ts).
 */
import { useEffect, useState } from 'react'
import { Copy, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import { formatarCentavos } from '@/lib/ccContracheque'
import type { ItemParaCopiar } from '@/lib/ccCopiarMesAnterior'

interface Props {
  open: boolean
  /** dd/mm — competência de ORIGEM já resolvida (mês anterior, virada de ano ok). */
  origemRotulo: string
  carregando: boolean
  semOrigem: boolean
  itens: ItemParaCopiar[]
  onOpenChange: (open: boolean) => void
  onConfirmar: (selecionados: ItemParaCopiar[]) => void
}

/** Mapa de seleção: por padrão todos desmarcados (abertura); com valor, marca/desmarca todos. */
const nenhumMarcado = (itens: ItemParaCopiar[], valor = false) =>
  Object.fromEntries(itens.map((i) => [i.id, valor])) as Record<string, boolean>

export default function CopiarMesAnteriorDialog({
  open,
  origemRotulo,
  carregando,
  semOrigem,
  itens,
  onOpenChange,
  onConfirmar,
}: Props) {
  const [marcados, setMarcados] = useState<Record<string, boolean>>({})

  // Reabrir o diálogo reseta a seleção (itens começam DESMARCADOS).
  useEffect(() => {
    if (open) setMarcados(nenhumMarcado(itens))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const qtd = Object.values(marcados).filter(Boolean).length

  const todosMarcados = itens.length > 0 && itens.every((i) => marcados[i.id] === true)
  const nenhumMarcado_ = itens.every((i) => marcados[i.id] !== true)

  const alternar = (id: string, valor: boolean) => {
    setMarcados((atual) => ({ ...atual, [id]: valor }))
  }

  /** Marca/desmarca TODOS os lançamentos disponíveis de uma vez. */
  const alternarTodos = (valor: boolean) => {
    setMarcados(nenhumMarcado(itens, valor))
  }

  const confirmar = () => {
    const selecionados = itens.filter((i) => marcados[i.id])
    onConfirmar(selecionados)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Copiar lançamentos de {origemRotulo}</DialogTitle>
          <DialogDescription>
            Marque os lançamentos manuais que devem entrar neste contracheque. Eles aparecem na
            sequência salva em {origemRotulo} e entram após os lançamentos existentes da mesma seção
            — só são gravados quando você clicar em "Salvar rascunho".
          </DialogDescription>
        </DialogHeader>

        {carregando ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Buscando o contracheque de {origemRotulo}…
          </div>
        ) : semOrigem ? (
          <div
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-sm dark:border-amber-900 dark:bg-amber-950"
            role="status"
          >
            Não há contracheque salvo com lançamentos em {origemRotulo} para este colaborador. Nada
            a copiar.
          </div>
        ) : itens.length === 0 ? (
          <div
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-sm dark:border-amber-900 dark:bg-amber-950"
            role="status"
          >
            O contracheque de {origemRotulo} existe, mas não tem lançamentos manuais para copiar.
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 px-2 py-1.5 mb-1 rounded border bg-muted/40 text-sm">
              <Checkbox
                id="copiar-todos"
                checked={todosMarcados ? true : nenhumMarcado_ ? false : 'indeterminate'}
                onCheckedChange={(v) => alternarTodos(v === true)}
                aria-label="Selecionar todos os lançamentos"
              />
              <label
                htmlFor="copiar-todos"
                className="text-sm font-medium leading-none cursor-pointer select-none"
              >
                Selecionar todos
              </label>
            </div>
            <ScrollArea className="max-h-[50dvh] pr-3">
              <div
                className="hidden sm:grid grid-cols-[70px_90px_1fr_1fr_110px] gap-2 px-2 pb-1 text-xs font-medium text-muted-foreground"
                aria-hidden
              >
                <span>Copiar</span>
                <span>Tipo</span>
                <span>Natureza</span>
                <span>Descrição</span>
                <span className="text-right">Valor</span>
              </div>
              <ul className="space-y-1">
                {itens.map((item) => {
                  const idRotulo = `copiar-${item.id}`
                  return (
                    <li
                      key={item.id}
                      className="grid grid-cols-1 sm:grid-cols-[70px_90px_1fr_1fr_110px] gap-2 px-2 py-1.5 rounded border text-sm items-center"
                    >
                      <span className="flex items-center gap-2">
                        <Checkbox
                          id={idRotulo}
                          checked={marcados[item.id] === true}
                          onCheckedChange={(v) => alternar(item.id, v === true)}
                          aria-label={`Copiar ${item.natureza} ${formatarCentavos(item.valorCentavos)}`}
                        />
                      </span>
                      <span className="font-medium text-muted-foreground" aria-hidden>
                        {item.natureza_tipo === 'vencimento' ? 'Vencimento' : 'Desconto'}
                      </span>
                      <span className="font-medium truncate">{item.natureza}</span>
                      <span className="truncate text-muted-foreground">
                        {item.descricao || '—'}
                      </span>
                      <span className="text-right tabular-nums">
                        {formatarCentavos(item.valorCentavos)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {!carregando && !semOrigem && (
            <Button type="button" onClick={confirmar} disabled={itens.length === 0 || qtd === 0}>
              <Copy className="h-4 w-4" aria-hidden />
              {qtd > 0 ? `Copiar selecionados (${qtd})` : 'Copiar selecionados'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
