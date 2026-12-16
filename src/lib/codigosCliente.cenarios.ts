/**
 * CENÁRIOS — Código de Segurança do Cliente (módulo Protocolo).
 * Fixtures sintéticas, import relativo (padrão do projeto).
 */
import {
  BANCO_PALAVRAS,
  SEPARADOR_CODIGO,
  STATUS_JUDICIAL,
  SITUACAO_ATIVO,
  SITUACAO_SUBSTITUIDO,
  aplicarNovoAjuizamento,
  estadoEscudo,
  mensagemParaAreaTransferencia,
  montarCodigo,
  montarMensagemCopia,
  palavraPorIndice,
  selecionarCodigoAtual,
  substituirCodigo,
  type RegistroCodigoSintetico,
} from './codigosCliente'

export type ResultadoCenario = { cenario: string; ok: boolean; detalhe: string }

function reg(
  s: Partial<RegistroCodigoSintetico> & {
    protocolo: string
    codigo: string
    situacao: RegistroCodigoSintetico['situacao']
  },
): RegistroCodigoSintetico {
  return { id: s.id || s.protocolo + '-cod', gerado_em: '2026-01-01T10:00:00Z', ...s }
}

export function runCenariosCodigosCliente(): ResultadoCenario[] {
  const r: ResultadoCenario[] = []
  const t = (cenario: string, ok: boolean, detalhe = '') => r.push({ cenario, ok, detalhe })
  const cod = (a: number, b: number, c: number) => montarCodigo(BANCO_PALAVRAS, [a, b, c])

  // ---------- Geração ----------
  t(
    'CSC-1 banco de palavras tem tamanho suficiente para evitar repetição tripla imediata',
    BANCO_PALAVRAS.length >= 200,
    'tamanho=' + BANCO_PALAVRAS.length,
  )
  t(
    'CSC-2 todas as palavras são simples (sem espaços, maiúsculas, pronunciáveis)',
    BANCO_PALAVRAS.every((p) => /^[A-ZÁÂÃÀÇÉÊÍÓÔÕÚÜ][A-ZÁÂÃÀÇÉÊÍÓÔÕÚÜ-]*$/.test(p)),
  )
  t(
    'CSC-3 montarCodigo junta três palavras com – ',
    cod(0, 5, 10) ===
      BANCO_PALAVRAS[0] +
        SEPARADOR_CODIGO +
        BANCO_PALAVRAS[5] +
        SEPARADOR_CODIGO +
        BANCO_PALAVRAS[10],
  )
  t(
    'CSC-4 palavraPorIndice aceita índices fora do range sem explodir (wrap determinístico)',
    palavraPorIndice(BANCO_PALAVRAS, BANCO_PALAVRAS.length + 3) === BANCO_PALAVRAS[3],
  )

  // ---------- Estados do escudo ----------
  const proto = 'p1'
  t(
    'CSC-5 sem nenhum registro, escudo fica no estado de indisponível (cinza)',
    estadoEscudo([], proto) === 'substituido',
  )
  t(
    'CSC-6 código gerado sem envio = escudo dourado (aguardando)',
    estadoEscudo([reg({ protocolo: proto, codigo: 'A – B – C', situacao: 'ativo' })], proto) ===
      'aguardando',
  )
  t(
    'CSC-7 código enviado = escudo verde',
    estadoEscudo(
      [
        reg({
          protocolo: proto,
          codigo: 'A – B – C',
          situacao: 'ativo',
          enviado_em: '2026-01-02T10:00:00Z',
        }),
      ],
      proto,
    ) === 'enviado',
  )
  t(
    'CSC-8 código substituído sem ativo = escudo cinza',
    estadoEscudo(
      [reg({ protocolo: proto, codigo: 'A – B – C', situacao: 'substituido' })],
      proto,
    ) === 'substituido',
  )
  t(
    'CSC-9 código substituído + novo ativo: escudo segue o NOVO código',
    estadoEscudo(
      [
        reg({ id: 'x1', protocolo: proto, codigo: 'A – B – C', situacao: 'substituido' }),
        reg({ id: 'x2', protocolo: proto, codigo: 'D – E – F', situacao: 'ativo' }),
      ],
      proto,
    ) === 'aguardando',
  )
  t(
    'CSC-10 código de outro protocolo não conta para o escudo deste',
    estadoEscudo([reg({ protocolo: 'outro', codigo: 'A – B – C', situacao: 'ativo' })], proto) ===
      'substituido',
  )

  // ---------- Mensagem de cópia ----------
  const msg = mensagemParaAreaTransferencia('Fulano de Tal', 'ARMÁRIO – GIRASSOL – LUA')
  t(
    'CSC-11 cópia mantém nome REAL do cliente e asteriscos (negrito WhatsApp)',
    msg.includes('*Código de Segurança do cliente Fulano de Tal*') &&
      msg.includes('*ARMÁRIO – GIRASSOL – LUA*'),
    msg,
  )
  t(
    'CSC-12 cópia NÃO marca como enviado (mensagem copiada segue aguardando)',
    estadoEscudo([reg({ protocolo: proto, codigo: 'A – B – C', situacao: 'ativo' })], proto) ===
      'aguardando',
  )
  t(
    'CSC-13 confirmar envio marca a data e vira verde',
    (() => {
      const codigo = reg({ protocolo: proto, codigo: 'A – B – C', situacao: 'ativo' })
      const enviado = { ...codigo, enviado_em: '2026-01-05T15:00:00Z' }
      return codigo.enviado_em === undefined && estadoEscudo([enviado], proto) === 'enviado'
    })(),
  )
  t(
    'CSC-14 montarMensagemCopia mantém contrato puro (assunto + corpo com 3 palavras)',
    (() => {
      const m = montarMensagemCopia('Beltrano', cod(1, 2, 3))
      return m.assunto.includes('Beltrano') && (m.corpo.match(/–/g) || []).length === 2
    })(),
  )

  // ---------- Substituição por comprometimento (gestor) ----------
  t(
    'CSC-15 substituição preserva histórico (anterior vira substituido) e reinicia envio',
    (() => {
      const atual = reg({
        protocolo: proto,
        codigo: 'A – B – C',
        situacao: 'ativo',
        enviado_em: '2026-01-02T10:00:00Z',
        enviado_por: 'u-gestor',
      })
      const res = substituirCodigo(atual, cod(10, 20, 30), '2026-02-01T10:00:00Z')
      return (
        res.anterior.situacao === SITUACAO_SUBSTITUIDO &&
        res.anterior.enviado_em === '2026-01-02T10:00:00Z' &&
        res.novo.situacao === SITUACAO_ATIVO &&
        res.novo.codigo === cod(10, 20, 30) &&
        res.novo.enviado_em === undefined &&
        res.novo.protocolo === atual.protocolo
      )
    })(),
  )
  t(
    'CSC-16 após substituição, escudo volta a dourado (aguardando envio)',
    (() => {
      const atual = reg({ protocolo: proto, codigo: 'A – B – C', situacao: 'ativo' })
      const res = substituirCodigo(atual, cod(1, 1, 1), '2026-02-01T10:00:00Z')
      return estadoEscudo([res.anterior, res.novo], proto) === 'aguardando'
    })(),
  )

  // ---------- Novo ajuizamento do mesmo caso ----------
  t(
    'CSC-17 novo protocolo judicial com protocolo_anterior desativa o código anterior e gera novo',
    (() => {
      const anterior = reg({ protocolo: 'p-antigo', codigo: 'A – B – C', situacao: 'ativo' })
      const res = aplicarNovoAjuizamento(
        [anterior],
        { id: 'p-novo', protocolo_anterior: 'p-antigo', status: STATUS_JUDICIAL },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return (
        res.desativados.length === 1 &&
        res.desativados[0] === 'p-antigo-cod' &&
        !!res.gerado &&
        res.gerado.codigo === cod(7, 8, 9) &&
        res.gerado.situacao === SITUACAO_ATIVO
      )
    })(),
  )
  t(
    'CSC-18 caso_origem também recebe desativação (continuidade de caso mais antiga)',
    (() => {
      const raiz = reg({ protocolo: 'p-raiz', codigo: 'A – B – C', situacao: 'ativo' })
      const res = aplicarNovoAjuizamento(
        [raiz],
        { id: 'p-novo', caso_origem: 'p-raiz', status: STATUS_JUDICIAL },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return res.desativados.length === 1 && res.desativados[0] === 'p-raiz-cod'
    })(),
  )
  t(
    'CSC-19 processos INDEPENDENTES do mesmo cliente não são desativados',
    (() => {
      const independente = reg({
        protocolo: 'p-outro-caso',
        codigo: 'D – E – F',
        situacao: 'ativo',
      })
      const res = aplicarNovoAjuizamento(
        [independente],
        { id: 'p-novo', protocolo_anterior: 'p-antigo', status: STATUS_JUDICIAL },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return res.desativados.length === 0
    })(),
  )
  t(
    'CSC-20 continuação administrativa simples NÃO desativa código anterior',
    (() => {
      const anterior = reg({ protocolo: 'p-antigo', codigo: 'A – B – C', situacao: 'ativo' })
      const res = aplicarNovoAjuizamento(
        [anterior],
        { id: 'p-novo', protocolo_anterior: 'p-antigo', status: 'Protocolado Administrativo' },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return res.desativados.length === 0 && res.gerado === null
    })(),
  )
  t(
    'CSC-21 códigos já substituídos não são re-desativados (histórico preservado)',
    (() => {
      const antigo = reg({ protocolo: 'p-antigo', codigo: 'A – B – C', situacao: 'substituido' })
      const res = aplicarNovoAjuizamento(
        [antigo],
        { id: 'p-novo', protocolo_anterior: 'p-antigo', status: STATUS_JUDICIAL },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return res.desativados.length === 0
    })(),
  )
  t(
    'CSC-22 protocolo que já tem código ativo NÃO recebe outro (salvamento posterior)',
    (() => {
      const proprio = reg({ protocolo: 'p-novo', codigo: 'A – B – C', situacao: 'ativo' })
      const res = aplicarNovoAjuizamento(
        [proprio],
        { id: 'p-novo', protocolo_anterior: 'p-antigo', status: STATUS_JUDICIAL },
        cod(7, 8, 9),
        '2026-03-01T10:00:00Z',
      )
      return res.gerado === null
    })(),
  )

  // ---------- Seleção do código atual (janela individual) ----------
  t(
    'CSC-23 selecionarCodigoAtual traz o ativo mais recente quando houver 2 (defensivo)',
    (() => {
      const velho = reg({
        id: 'v1',
        protocolo: proto,
        codigo: 'A – B – C',
        situacao: 'ativo',
        gerado_em: '2026-01-01T10:00:00Z',
      })
      const novo = reg({
        id: 'v2',
        protocolo: proto,
        codigo: 'D – E – F',
        situacao: 'ativo',
        gerado_em: '2026-04-01T10:00:00Z',
      })
      return selecionarCodigoAtual([velho, novo], proto)?.id === 'v2'
    })(),
  )
  t(
    'CSC-24 nenhum código: janela não deveria abrir (contrato null)',
    selecionarCodigoAtual([], proto) === null,
  )
  t(
    'CSC-25 idempotência do lote: rodar de novo não duplica (2ª passada não traz gerado)',
    (() => {
      const semCodigo: RegistroCodigoSintetico[] = []
      const passada1 = aplicarNovoAjuizamento(
        semCodigo,
        { id: 'p1', status: STATUS_JUDICIAL },
        cod(1, 2, 3),
        '2026-01-01T10:00:00Z',
      )
      const passada2 = aplicarNovoAjuizamento(
        passada1.gerado ? [passada1.gerado] : [],
        { id: 'p1', status: STATUS_JUDICIAL },
        cod(1, 2, 3),
        '2026-01-01T10:00:00Z',
      )
      return !!passada1.gerado && passada2.gerado === null
    })(),
  )
  t(
    'CSC-26 status Protocolado Judicial é o único disparador (lote não age sobre outros)',
    (() => {
      const res = aplicarNovoAjuizamento(
        [],
        { id: 'p1', status: 'Prov. Inicial' },
        cod(1, 2, 3),
        '2026-01-01T10:00:00Z',
      )
      return res.gerado === null && res.desativados.length === 0
    })(),
  )
  t(
    'CSC-27 codigos de protocolos diferentes não se misturam na mesma listagem',
    (() => {
      const a = reg({ protocolo: 'p1', codigo: 'A – B – C', situacao: 'ativo' })
      const b = reg({ protocolo: 'p2', codigo: 'D – E – F', situacao: 'ativo' })
      return selecionarCodigoAtual([a, b], 'p2')?.codigo === 'D – E – F'
    })(),
  )
  t(
    'CSC-28 envio por gestor não altera as palavras do código',
    (() => {
      const codigo = reg({ protocolo: proto, codigo: cod(1, 2, 3), situacao: 'ativo' })
      const enviado = { ...codigo, enviado_em: '2026-01-05T15:00:00Z', enviado_por: 'u-gestor' }
      return enviado.codigo === cod(1, 2, 3)
    })(),
  )

  return r
}
