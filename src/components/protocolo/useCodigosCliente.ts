import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import pb from '@/lib/pocketbase/client'
import { privacyModeStore, usePrivacyMode } from '@/lib/privacyMode'
import { STATUS_JUDICIAL } from '@/lib/codigosCliente'
import {
  criarGuardaConsulta,
  sessaoCodigo,
  type FaseConsultaCodigo,
  type MetadadoCodigo,
} from '@/lib/codigosClienteUI'
import { clienteCodigos, sessaoCodigoAtual } from '@/services/codigosCliente'

type ConsultaCodigos = { fase: FaseConsultaCodigo; itens: Map<string, MetadadoCodigo> }
const vazia = (fase: FaseConsultaCodigo): ConsultaCodigos => ({ fase, itens: new Map() })

/** Uma listagem de metadados por tabela, independente de filtros e relatórios.
 * Nenhuma palavra ou nome chega à tabela. */
export function useCodigosCliente(data: readonly { id: string; status: string }[]) {
  const { user } = useAuth()
  const { enabled: privacy } = usePrivacyMode()
  const sessao = sessaoCodigo(user?.id, user?.perfil, pb.authStore.isValid)
  const [consulta, setConsulta] = useState<ConsultaCodigos>(() => vazia('carregando'))
  const [selecao, setSelecao] = useState<{ id: string; sessao: string } | null>(null)
  const selecionado = selecao?.sessao === sessao ? (selecao?.id ?? null) : null
  const guarda = useRef(criarGuardaConsulta())
  const montado = useRef(false)
  const permitido = () =>
    Boolean(sessao && !privacyModeStore.isEnabled() && sessao === sessaoCodigoAtual())
  const fechar = useCallback(() => setSelecao(null), [])

  const atualizar = useCallback(async () => {
    if (
      !montado.current ||
      !sessao ||
      privacyModeStore.isEnabled() ||
      sessao !== sessaoCodigoAtual()
    )
      return
    const ticket = guarda.current.iniciar()
    const vigente = () =>
      montado.current &&
      guarda.current.vigente(ticket) &&
      !privacyModeStore.isEnabled() &&
      sessao === sessaoCodigoAtual()
    setConsulta(vazia('carregando'))
    try {
      const itens = await clienteCodigos.listar()
      if (vigente()) setConsulta({ fase: 'pronta', itens })
    } catch {
      if (vigente()) setConsulta(vazia('erro'))
    }
  }, [sessao])

  useEffect(() => {
    montado.current = true
    // A invalidação é síncrona ao toggle/logout, não depende do próximo render.
    const invalidar = () => {
      guarda.current.invalidar()
      setConsulta(vazia('carregando'))
      fechar()
    }
    const offPrivacy = privacyModeStore.subscribe(() => {
      if (privacyModeStore.isEnabled()) invalidar()
      else void atualizar()
    })
    const offAuth = pb.authStore.onChange(() => {
      if (sessao !== sessaoCodigoAtual()) invalidar()
    })
    const foco = () => {
      void atualizar()
    }
    window.addEventListener('focus', foco)
    return () => {
      montado.current = false
      guarda.current.invalidar()
      offPrivacy()
      offAuth()
      window.removeEventListener('focus', foco)
    }
  }, [sessao, atualizar, fechar])

  useEffect(() => {
    if (privacyModeStore.isEnabled() || !sessao) {
      guarda.current.invalidar()
      setConsulta(vazia('carregando'))
      fechar()
      return
    }
    void atualizar()
  }, [data, sessao, atualizar, fechar])

  // Se o registro deixou de ser judicial, foi excluído ou saiu da sessão,
  // fechar sem guardar o segredo. Alterações de filtros não afetam a seleção.
  useEffect(() => {
    if (selecionado && !data.some((p) => p.id === selecionado && p.status === STATUS_JUDICIAL))
      fechar()
  }, [data, selecionado, fechar])

  return {
    consulta,
    selecionado:
      !privacy && sessao && data.some((p) => p.id === selecionado && p.status === STATUS_JUDICIAL)
        ? selecionado
        : null,
    sessao,
    gestor: Boolean(sessao && user?.perfil === 'gestor'),
    bloqueado: privacy || !sessao,
    fechar,
    atualizar,
    abrir: (id: string) => {
      if (permitido() && data.some((p) => p.id === id && p.status === STATUS_JUDICIAL))
        setSelecao({ id, sessao })
    },
  }
}
