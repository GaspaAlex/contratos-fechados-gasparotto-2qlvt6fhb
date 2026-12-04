/** Diálogo institucional controlado. O componente pai revalida a operação no aceite. */
import { useLayoutEffect, useRef, useState } from 'react'
import { AlertTriangle, ClipboardCheck } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog'

export interface DadosConfirmacaoContracheques {
  titulo: string
  descricao: string
  acao?: string
  destrutivo?: boolean
}
export function ConfirmacaoContracheques({
  dados,
  cancelar,
  confirmar,
  desabilitado = false,
}: {
  dados: DadosConfirmacaoContracheques | null
  cancelar: () => void
  confirmar: () => void
  desabilitado?: boolean
}) {
  const destrutivo = dados?.destrutivo === true
  const Icone = destrutivo ? AlertTriangle : ClipboardCheck
  return (
    <AlertDialog
      open={dados !== null}
      onOpenChange={(aberto) => {
        if (!aberto) cancelar()
      }}
    >
      <AlertDialogContent className="rounded-[10px] sm:max-w-[450px] border border-[#E4E7EB] dark:border-border p-6 shadow-lg bg-white dark:bg-card max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader className="space-y-2">
          <div className="flex items-center gap-2">
            <div
              className={
                destrutivo
                  ? 'h-8 w-8 rounded-full bg-red-100 dark:bg-red-950/40 flex items-center justify-center text-[#B4453C] shrink-0'
                  : 'h-8 w-8 rounded-full bg-[#FAF8F2] dark:bg-muted flex items-center justify-center text-[#C9922A] shrink-0'
              }
            >
              <Icone className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold tracking-[1.5px] uppercase text-muted-foreground block">
                Confirmação
              </span>
              <AlertDialogTitle className="text-lg font-bold text-[#252B34] dark:text-foreground">
                {dados?.titulo ?? 'Confirmar operação'}
              </AlertDialogTitle>
            </div>
          </div>
          <AlertDialogDescription className="pt-2 text-sm text-[#78818E] dark:text-muted-foreground leading-relaxed whitespace-pre-line break-words">
            {dados?.descricao ?? ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-5 flex gap-2 sm:justify-end">
          <AlertDialogCancel className="h-9 px-4 text-xs border-[#E4E7EB] dark:border-border hover:bg-[#FAF8F2] dark:hover:bg-muted/40 text-[#78818E] dark:text-foreground rounded-md transition-colors">
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={desabilitado || !dados}
            onClick={(e) => {
              e.preventDefault()
              if (!desabilitado && dados) confirmar()
            }}
            className={
              destrutivo
                ? 'h-9 px-4 text-xs font-semibold bg-[#B4453C] text-white hover:bg-[#963730] rounded-md shadow-sm transition-colors'
                : 'h-9 px-4 text-xs font-semibold bg-[#C9922A] text-white hover:bg-[#A47720] rounded-md shadow-sm transition-colors'
            }
          >
            {dados?.acao ?? 'Confirmar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Ticket descartável: nenhum callback financeiro é guardado. O aceite só
 * devolve a ação se o estado exibido continua exatamente o mesmo. */
export function useConfirmacaoContracheques<T extends string>(chave: string, bloqueado: boolean) {
  type Ticket = { chave: string; acao: T; dados: DadosConfirmacaoContracheques }
  const [pendente, setPendente] = useState<Ticket | null>(null)
  const ticket = useRef<Ticket | null>(null)
  const atual = useRef({ chave, bloqueado, montado: false })
  useLayoutEffect(() => {
    atual.current.montado = true
    return () => {
      atual.current.montado = false
      ticket.current = null
    }
  }, [])
  useLayoutEffect(() => {
    atual.current = { chave, bloqueado, montado: atual.current.montado }
    if (ticket.current && (ticket.current.chave !== chave || bloqueado)) {
      ticket.current = null
      setPendente(null)
    }
  }, [chave, bloqueado])
  const cancelar = () => {
    ticket.current = null
    setPendente(null)
  }
  const solicitar = (acao: T, dados: DadosConfirmacaoContracheques) => {
    const v = atual.current
    if (!v.montado || v.bloqueado || v.chave !== chave || ticket.current) return
    const novo = { chave, acao, dados }
    ticket.current = novo
    setPendente(novo)
  }
  const aceitar = (): T | null => {
    const v = atual.current
    if (
      !pendente ||
      ticket.current !== pendente ||
      !v.montado ||
      v.bloqueado ||
      v.chave !== chave ||
      pendente.chave !== chave
    )
      return null
    // Consome ANTES de chamar qualquer operação; duplo clique não reutiliza.
    cancelar()
    return pendente.acao
  }
  return {
    solicitar,
    aceitar,
    cancelar,
    dados: pendente && pendente.chave === chave && !bloqueado ? pendente.dados : null,
  }
}
