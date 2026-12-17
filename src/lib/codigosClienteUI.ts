/** Contrato da rota CSC-1. Nenhum acesso ao banco ou estado persistente aqui. */
import { mensagemParaAreaTransferencia, SEPARADOR_CODIGO } from './codigosCliente'

export type EstadoCodigoCliente = 'aguardando' | 'enviado' | 'substituido' | 'indisponivel'
export type FaseConsultaCodigo = 'carregando' | 'pronta' | 'erro'
export type MetadadoCodigo = {
  protocolo: string
  estado: EstadoCodigoCliente
  codigoId?: string
  enviado_em?: string
}
export type CodigoRevelado = MetadadoCodigo & { codigoId: string; nome: string; codigo: string }
export type ResultadoLoteCodigo = { gerados: number; revogados: number }

function objeto(valor: unknown): Record<string, unknown> {
  if (valor === null || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new Error('Resposta CSC inválida.')
  }
  return valor as Record<string, unknown>
}

function texto(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) throw new Error('Resposta CSC inválida.')
  return valor
}

/** Projeta exclusivamente os campos permitidos na listagem (jamais nome/código). */
export function lerMetadadoCodigo(valor: unknown, esperado?: string): MetadadoCodigo {
  const r = objeto(valor)
  const protocolo = texto(r.protocolo)
  if (esperado !== undefined && protocolo !== esperado) throw new Error('Resposta CSC inválida.')
  const estado = r.estado
  if (estado === 'substituido' || estado === 'indisponivel') return { protocolo, estado }
  if (estado !== 'aguardando' && estado !== 'enviado') throw new Error('Resposta CSC inválida.')
  const codigoId = texto(r.codigoId)
  const enviado_em = estado === 'enviado' ? texto(r.enviado_em) : ''
  if (estado === 'enviado' && !formatarEnvioCodigo(enviado_em))
    throw new Error('Resposta CSC inválida.')
  return { protocolo, estado, codigoId, enviado_em }
}

export function lerListaCodigos(valor: unknown): Map<string, MetadadoCodigo> {
  const r = objeto(valor)
  if (!Array.isArray(r.itens)) throw new Error('Resposta CSC inválida.')
  const mapa = new Map<string, MetadadoCodigo>()
  for (const item of r.itens) {
    const m = lerMetadadoCodigo(item)
    if (mapa.has(m.protocolo)) throw new Error('Resposta CSC inválida.')
    mapa.set(m.protocolo, m)
  }
  return mapa
}

export function lerCodigoRevelado(valor: unknown, protocolo: string): CodigoRevelado {
  const r = objeto(valor)
  const m = lerMetadadoCodigo(r, protocolo)
  if (!m.codigoId || (m.estado !== 'aguardando' && m.estado !== 'enviado')) {
    throw new Error('Resposta CSC inválida.')
  }
  const codigo = texto(r.codigo)
  const palavras = codigo.split(SEPARADOR_CODIGO)
  if (
    palavras.length !== 3 ||
    new Set(palavras).size !== 3 ||
    !palavras.every((p) => /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÜÇ-]+$/.test(p))
  ) {
    throw new Error('Resposta CSC inválida.')
  }
  return { ...m, codigoId: m.codigoId, nome: texto(r.nome), codigo }
}

export function formatarEnvioCodigo(valor?: string): string {
  if (!valor) return ''
  // Datas do PocketBase são UTC; normaliza a forma "YYYY-MM-DD HH:mm:ss.SSSZ".
  const iso = valor.replace(' ', 'T')
  if (!/Z$|[+-]\d{2}:?\d{2}$/.test(iso)) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(data)
}

export function descricaoEscudo(m: MetadadoCodigo | undefined, fase: FaseConsultaCodigo): string {
  if (fase === 'carregando') return 'Consultando código de segurança…'
  if (fase === 'erro') return 'Não foi possível consultar o código. Clique para tentar.'
  if (m?.estado === 'aguardando') return 'Aguardando envio do código'
  if (m?.estado === 'enviado') return 'Código enviado em ' + formatarEnvioCodigo(m.enviado_em)
  if (m?.estado === 'substituido') return 'Código substituído'
  return 'Código indisponível'
}

export type AcaoCodigoCliente = 'listar' | 'revelar' | 'marcar' | 'substituir' | 'lote'
export function caminhoCodigo(acao: AcaoCodigoCliente, protocolo = '-', versao = '-'): string {
  return (
    '/backend/v1/gasparotto/codigos-cliente/' +
    [acao, protocolo, versao].map(encodeURIComponent).join('/')
  )
}

type TransporteCodigo = (caminho: string) => Promise<unknown>

/** Todos os usos da rota, permitindo teste com transporte fictício. */
export function criarClienteCodigos(enviar: TransporteCodigo) {
  return {
    async listar() {
      return lerListaCodigos(await enviar(caminhoCodigo('listar')))
    },
    async revelar(id: string) {
      return lerCodigoRevelado(await enviar(caminhoCodigo('revelar', id)), id)
    },
    async marcar(id: string, versao: string) {
      const m = lerMetadadoCodigo(await enviar(caminhoCodigo('marcar', id, versao)), id)
      if (m.estado !== 'enviado' || m.codigoId !== versao) throw new Error('Resposta CSC inválida.')
      return m
    },
    async substituir(id: string, versao: string) {
      const m = lerMetadadoCodigo(await enviar(caminhoCodigo('substituir', id, versao)), id)
      if (m.estado !== 'aguardando' || !m.codigoId || m.codigoId === versao)
        throw new Error('Resposta CSC inválida.')
      return m
    },
    async lote(): Promise<ResultadoLoteCodigo> {
      const r = objeto(await enviar(caminhoCodigo('lote', '-', 'confirmar')))
      const gerados = r.gerados
      const revogados = r.revogados
      if (
        typeof gerados !== 'number' ||
        !Number.isSafeInteger(gerados) ||
        gerados < 0 ||
        typeof revogados !== 'number' ||
        !Number.isSafeInteger(revogados) ||
        revogados < 0
      ) {
        throw new Error('Resposta CSC inválida.')
      }
      return { gerados, revogados }
    },
  }
}

/** Invalida respostas atrasadas inclusive se a privacidade for ligada e desligada
 * antes da resposta. Uma guarda por janela/listagem, sem estado global de dados. */
export function criarGuardaConsulta() {
  let geracao = 0
  return {
    iniciar: () => ++geracao,
    invalidar: () => {
      geracao++
    },
    vigente: (ticket: number) => ticket === geracao,
  }
}

export function sessaoCodigo(id: unknown, perfil: unknown, autenticado: boolean): string {
  if (
    !autenticado ||
    typeof id !== 'string' ||
    !id ||
    (perfil !== 'gestor' && perfil !== 'colaborador')
  )
    return ''
  return id + ':' + perfil
}

export function statusErroCodigo(erro: unknown): number {
  if (
    typeof erro === 'object' &&
    erro !== null &&
    'status' in erro &&
    typeof erro.status === 'number'
  )
    return erro.status
  return 0
}

/** Reconsulta o código APENAS dentro da janela aberta antes de copiar.
 * Se outro operador rotacionou o código, não copia nem o antigo nem o novo
 * automaticamente. Exige que o usuário veja e confirme o novo primeiro. */
export async function copiarCodigoVerificado(
  atual: CodigoRevelado,
  revelar: (id: string) => Promise<CodigoRevelado>,
  vigente: () => boolean,
  copiar: (texto: string) => Promise<void>,
): Promise<{ estado: 'copiado' | 'alterado' | 'cancelado'; atualizado?: CodigoRevelado }> {
  if (!vigente()) return { estado: 'cancelado' }
  const novo = await revelar(atual.protocolo)
  if (!vigente()) return { estado: 'cancelado' }
  if (novo.protocolo !== atual.protocolo) throw new Error('Resposta CSC inválida.')
  if (
    novo.codigoId !== atual.codigoId ||
    novo.codigo !== atual.codigo ||
    novo.nome !== atual.nome
  ) {
    return { estado: 'alterado', atualizado: novo }
  }
  await copiar(mensagemParaAreaTransferencia(novo.nome, novo.codigo))
  if (!vigente()) return { estado: 'cancelado' }
  return { estado: 'copiado', atualizado: novo }
}
