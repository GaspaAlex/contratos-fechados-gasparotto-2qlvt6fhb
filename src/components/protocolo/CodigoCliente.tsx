import { useCallback, useEffect, useRef, useState } from 'react'
import { Shield, ShieldCheck, Copy, Check, RefreshCw, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { privacyModeStore } from '@/lib/privacyMode'
import pb from '@/lib/pocketbase/client'
import {
  copiarCodigoVerificado,
  criarGuardaConsulta,
  descricaoEscudo,
  statusErroCodigo,
  type CodigoRevelado,
  type FaseConsultaCodigo,
  type MetadadoCodigo,
} from '@/lib/codigosClienteUI'
import { clienteCodigos, sessaoCodigoAtual } from '@/services/codigosCliente'
import { cn } from '@/lib/utils'

type EscudoProps = {
  metadado?: MetadadoCodigo
  fase: FaseConsultaCodigo
  bloqueado: boolean
  onAbrir: () => void
}

/** Ícone pequeno na célula existente, inclusive nas linhas arquivadas. */
export function CodigoClienteEscudo({ metadado, fase, bloqueado, onAbrir }: EscudoProps) {
  const estado = fase === 'pronta' && !bloqueado ? metadado?.estado : undefined
  const rotulo = bloqueado
    ? 'Código de segurança — consulta bloqueada'
    : descricaoEscudo(metadado, fase)
  const Icone = estado === 'enviado' ? ShieldCheck : Shield
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex shrink-0">
          <button
            type="button"
            disabled={bloqueado}
            aria-label={rotulo}
            onClick={(e) => {
              e.stopPropagation()
              onAbrir()
            }}
            className={cn(
              'inline-flex items-center justify-center h-6 w-6 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-muted disabled:cursor-not-allowed',
              estado === 'aguardando'
                ? 'text-[#C9922A] dark:text-amber-400'
                : estado === 'enviado'
                  ? 'text-[#3E8E5A] dark:text-green-400'
                  : 'text-[#78818E] dark:text-muted-foreground',
            )}
          >
            <Icone className="h-4 w-4" aria-hidden="true" />
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-xs">{rotulo}</p>
      </TooltipContent>
    </Tooltip>
  )
}

function useGuardaJanela(sessao: string, fechar: () => void) {
  const guarda = useRef(criarGuardaConsulta())
  const montado = useRef(false)
  const permitido = useCallback(
    () =>
      montado.current &&
      Boolean(sessao) &&
      !privacyModeStore.isEnabled() &&
      sessao === sessaoCodigoAtual(),
    [sessao],
  )
  const encerrar = useCallback(() => {
    guarda.current.invalidar()
    fechar()
  }, [fechar])
  useEffect(() => {
    montado.current = true
    const offPrivacy = privacyModeStore.subscribe(() => {
      if (privacyModeStore.isEnabled()) encerrar()
    })
    const offAuth = pb.authStore.onChange(() => {
      if (sessao !== sessaoCodigoAtual()) encerrar()
    })
    return () => {
      montado.current = false
      guarda.current.invalidar()
      offPrivacy()
      offAuth()
    }
  }, [sessao, encerrar])
  const vigente = useCallback(
    (ticket: number) => permitido() && guarda.current.vigente(ticket),
    [permitido],
  )
  return { guarda, montado, permitido, encerrar, vigente }
}

type DialogProps = {
  protocolo: string
  metadado?: MetadadoCodigo
  sessao: string
  gestor: boolean
  onFechar: () => void
  onAtualizar: () => Promise<void>
}
type FaseJanela = 'carregando' | 'pronta' | 'indisponivel' | 'erro'

/** Montada somente para o protocolo selecionado. O segredo nunca vai para
 * estado da tabela, cache compartilhado, relatórios, URL, logs ou storage. */
export function CodigoClienteDialog({
  protocolo,
  metadado,
  sessao,
  gestor,
  onFechar,
  onAtualizar,
}: DialogProps) {
  const [detalhe, setDetalhe] = useState<CodigoRevelado | null>(null)
  const [fase, setFase] = useState<FaseJanela>('carregando')
  const [ocupado, setOcupado] = useState(false)
  const [confirmarTroca, setConfirmarTroca] = useState(false)
  const trava = useRef(false)
  const limparFechar = useCallback(() => {
    setDetalhe(null)
    setConfirmarTroca(false)
    onFechar()
  }, [onFechar])
  const { guarda, permitido, encerrar, vigente } = useGuardaJanela(sessao, limparFechar)

  const carregar = useCallback(async () => {
    if (!permitido()) return
    const ticket = guarda.current.iniciar()
    setDetalhe(null)
    setFase('carregando')
    setConfirmarTroca(false)
    try {
      const novo = await clienteCodigos.revelar(protocolo)
      if (!vigente(ticket)) return
      setDetalhe(novo)
      setFase('pronta')
    } catch (erro) {
      if (!vigente(ticket)) return
      setFase(statusErroCodigo(erro) === 409 ? 'indisponivel' : 'erro')
    } finally {
      if (vigente(ticket)) void onAtualizar()
    }
  }, [protocolo, permitido, guarda, vigente, onAtualizar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function iniciarAcao() {
    if (trava.current || !permitido() || !detalhe) return null
    trava.current = true
    setOcupado(true)
    return guarda.current.iniciar()
  }
  function finalizarAcao(ticket: number) {
    trava.current = false
    if (vigente(ticket)) setOcupado(false)
  }
  function indisponivel() {
    setDetalhe(null)
    setConfirmarTroca(false)
    setFase('indisponivel')
  }

  async function copiar() {
    const atual = detalhe
    if (!atual) return
    const ticket = iniciarAcao()
    if (ticket === null) return
    try {
      const r = await copiarCodigoVerificado(
        atual,
        clienteCodigos.revelar,
        () => vigente(ticket),
        (texto) => navigator.clipboard.writeText(texto),
      )
      if (!vigente(ticket)) return
      if (r.atualizado) setDetalhe(r.atualizado)
      if (r.estado === 'copiado')
        toast.success('Código copiado. Envie ao cliente pelo canal oficial.')
      if (r.estado === 'alterado')
        toast.info('Código ou nome atualizado. Confira antes de copiar novamente.')
    } catch (erro) {
      if (!vigente(ticket)) return
      if (statusErroCodigo(erro) === 409) indisponivel()
      toast.error('Não foi possível copiar o código. Confira e tente novamente.')
    } finally {
      if (vigente(ticket)) void onAtualizar()
      finalizarAcao(ticket)
    }
  }

  async function marcar() {
    const atual = detalhe
    if (!atual || atual.estado !== 'aguardando') return
    const ticket = iniciarAcao()
    if (ticket === null) return
    try {
      const m = await clienteCodigos.marcar(protocolo, atual.codigoId)
      if (!vigente(ticket)) return
      setDetalhe({ ...atual, ...m, codigoId: atual.codigoId })
      toast.success('Envio registrado.')
    } catch (erro) {
      if (!vigente(ticket)) return
      if (statusErroCodigo(erro) === 409) indisponivel()
      toast.error(
        'Não foi possível confirmar o envio. Consulte o código antes de tentar novamente.',
      )
    } finally {
      // Mesmo se a janela foi fechada, uma gravação confirmada pelo servidor
      // precisa refletir na tabela. A atualização não revela palavras.
      void onAtualizar()
      finalizarAcao(ticket)
    }
  }

  async function substituir() {
    const atual = detalhe
    if (!gestor || !confirmarTroca || !atual) return
    const ticket = iniciarAcao()
    if (ticket === null) return
    setDetalhe(null) // jamais manter as palavras antigas durante a substituição
    setFase('carregando')
    setConfirmarTroca(false)
    try {
      await clienteCodigos.substituir(protocolo, atual.codigoId)
      if (!vigente(ticket)) return
      const novo = await clienteCodigos.revelar(protocolo)
      if (!vigente(ticket)) return
      setDetalhe(novo)
      setFase('pronta')
      toast.success('Código substituído. Envie o novo código ao cliente.')
    } catch (erro) {
      if (!vigente(ticket)) return
      setFase(statusErroCodigo(erro) === 409 ? 'indisponivel' : 'erro')
      toast.error('Não foi possível confirmar a substituição. Consulte o código novamente.')
    } finally {
      void onAtualizar()
      finalizarAcao(ticket)
    }
  }

  // Não usar PrivacyText para código: ele preserva o valor anterior em memória.
  // Em privacidade, a janela inteira é desmontada, inclusive seu estado.
  if (privacyModeStore.isEnabled() || sessao !== sessaoCodigoAtual()) return null

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) encerrar()
      }}
    >
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg print:hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[#C9922A]" /> Código de Segurança
          </DialogTitle>
          <DialogDescription>
            Confirmação de identidade na comunicação com o cliente.
          </DialogDescription>
        </DialogHeader>

        {fase === 'carregando' && (
          <p role="status" className="py-5 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {ocupado ? 'Processando substituição…' : 'Consultando código…'}
          </p>
        )}
        {fase === 'indisponivel' && (
          <div className="space-y-3 text-sm">
            <p>
              {metadado?.estado === 'substituido'
                ? 'Código substituído. Utilize o código vigente do novo ajuizamento.'
                : 'Código indisponível neste protocolo. Se ainda não foi gerado, solicite ao gestor a geração dos pendentes.'}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void carregar()}>
              Consultar novamente
            </Button>
          </div>
        )}
        {fase === 'erro' && (
          <div className="space-y-3 text-sm">
            <p role="alert">Não foi possível consultar o código de segurança.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void carregar()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {fase === 'pronta' && detalhe && (
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground">Cliente</p>
              <p className="font-semibold text-sm break-words">{detalhe.nome}</p>
            </div>
            <div className="rounded-md border border-[#C9922A]/30 bg-[#C9922A]/[0.07] p-4 text-center">
              <p className="text-base font-bold tracking-wide whitespace-normal break-words">
                {detalhe.codigo}
              </p>
              <p
                className={cn(
                  'mt-2 text-xs font-medium',
                  detalhe.estado === 'enviado'
                    ? 'text-[#3E8E5A] dark:text-green-400'
                    : 'text-[#A16D16] dark:text-amber-400',
                )}
              >
                {descricaoEscudo(detalhe, 'pronta')}
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={ocupado || confirmarTroca}
                onClick={() => void copiar()}
              >
                <Copy className="h-4 w-4" /> Copiar código
              </Button>
              {detalhe.estado === 'aguardando' ? (
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#3E8E5A] hover:bg-[#33774B] text-white"
                  disabled={ocupado || confirmarTroca}
                  onClick={() => void marcar()}
                >
                  <Check className="h-4 w-4" /> Marcar como enviado
                </Button>
              ) : (
                <div className="flex items-center gap-1.5 justify-center text-xs text-[#3E8E5A] dark:text-green-400">
                  <Check className="h-4 w-4" /> Envio registrado
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Envie somente ao cliente pelo canal oficial. Marque como enviado após o envio efetivo.
              O cliente deve pedir essas palavras e nunca informá-las a terceiros.
            </p>
            {gestor && (
              <div className="border-t pt-3">
                {confirmarTroca ? (
                  <div className="space-y-2">
                    <p className="text-sm">
                      Substituir o código? As palavras anteriores deixarão de valer. Será necessário
                      enviar as novas palavras ao cliente.
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={ocupado}
                        onClick={() => setConfirmarTroca(false)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={ocupado}
                        onClick={() => void substituir()}
                      >
                        Confirmar substituição
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    disabled={ocupado}
                    onClick={() => setConfirmarTroca(true)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Substituir código
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

type LoteProps = { sessao: string; bloqueado: boolean; onAtualizar: () => Promise<void> }

/** A geração retrospectiva exige uma ação deliberada do gestor.
 * Montar ou atualizar a tela nunca dispara lote. */
export function CodigoClienteLote({ sessao, bloqueado, onAtualizar }: LoteProps) {
  const [aberto, setAberto] = useState(false)
  const [executando, setExecutando] = useState(false)
  const trava = useRef(false)
  const fechar = useCallback(() => setAberto(false), [])
  const { guarda, montado, permitido, encerrar, vigente } = useGuardaJanela(sessao, fechar)

  async function gerar() {
    if (trava.current || !aberto || bloqueado || !permitido() || !sessao.endsWith(':gestor')) return
    trava.current = true
    setExecutando(true)
    const ticket = guarda.current.iniciar()
    try {
      const r = await clienteCodigos.lote()
      if (vigente(ticket)) {
        toast.success(`${r.gerados} código(s) gerado(s); ${r.revogados} substituído(s).`)
        fechar()
      }
    } catch {
      if (vigente(ticket))
        toast.error(
          'Não foi possível confirmar a geração. Consulte os códigos antes de tentar novamente.',
        )
    } finally {
      void onAtualizar()
      trava.current = false
      if (montado.current) setExecutando(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 gap-1.5 text-xs text-[#A16D16] dark:text-amber-400"
        disabled={bloqueado || executando}
        onClick={() => {
          if (permitido()) setAberto(true)
        }}
      >
        <Shield className="h-4 w-4" /> Gerar códigos pendentes
      </Button>
      {aberto && !bloqueado && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !trava.current) encerrar()
          }}
        >
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg print:hidden">
            <DialogHeader>
              <DialogTitle>Gerar códigos pendentes</DialogTitle>
              <DialogDescription>
                Serão gerados códigos para os protocolos judiciais elegíveis de toda a base,
                independentemente dos filtros atuais. Códigos vigentes não serão recriados; o
                histórico dos casos continuados será respeitado. Nenhuma mensagem será enviada
                automaticamente.
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm">Confirma a geração dos códigos na base real?</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={executando}
                onClick={encerrar}
              >
                Cancelar
              </Button>
              <Button type="button" size="sm" disabled={executando} onClick={() => void gerar()}>
                {executando && <Loader2 className="h-4 w-4 animate-spin" />}
                {executando ? 'Gerando…' : 'Confirmar geração'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
