/** Testes dos contratos reais usados pela interface (somente fixtures sintéticas).
 * O runner geral suporta asserções assíncronas; nenhum acesso PocketBase real. */
import {
  caminhoCodigo,
  copiarCodigoVerificado,
  criarClienteCodigos,
  criarGuardaConsulta,
  descricaoEscudo,
  formatarEnvioCodigo,
  lerCodigoRevelado,
  lerListaCodigos,
  lerMetadadoCodigo,
  sessaoCodigo,
  statusErroCodigo,
  type CodigoRevelado,
} from './codigosClienteUI'

type ResultadoCenario = { cenario: string; ok: boolean; detalhe: string }
const P = 'protocolo-ficticio'
const V = 'codigo-versao-1'
const DATA = '2026-12-17 02:15:00.000Z'
const PENDENTE = { protocolo: P, codigoId: V, estado: 'aguardando', enviado_em: '' } as const
const ENVIADO = { ...PENDENTE, estado: 'enviado', enviado_em: DATA } as const
const ORIGINAL: CodigoRevelado = {
  ...PENDENTE,
  nome: 'Fulano de Tal',
  codigo: 'ARMÁRIO – GIRASSOL – LUA',
}
const NOVO: CodigoRevelado = {
  ...ORIGINAL,
  codigoId: 'codigo-versao-2',
  codigo: 'MESA – UVA – BOLA',
}
const ABRE = '/backend/v1/gasparotto/codigos-cliente/'
function falha(fn: () => unknown) {
  try {
    fn()
    return false
  } catch {
    return true
  }
}
async function falhaAsync(fn: () => Promise<unknown>) {
  try {
    await fn()
    return false
  } catch {
    return true
  }
}
function fake(respostas: Record<string, unknown>) {
  const chamadas: string[] = []
  const api = criarClienteCodigos(async (url) => {
    chamadas.push(url)
    if (!(url in respostas)) throw new Error('rota fictícia inexistente')
    return respostas[url]
  })
  return { chamadas, api }
}

export async function runCenariosCodigosClienteUI(): Promise<ResultadoCenario[]> {
  const resultados: ResultadoCenario[] = []
  const t = (cenario: string, ok: boolean) => resultados.push({ cenario, ok, detalhe: '' })

  const m = lerListaCodigos({ itens: [ORIGINAL] }).get(P)
  t(
    'CSC-UI-01 lista projeta somente metadados e não retém palavras/nome',
    m !== undefined &&
      Object.keys(m).length === 4 &&
      m.protocolo === P &&
      m.codigoId === V &&
      m.estado === 'aguardando' &&
      m.enviado_em === '' &&
      !('nome' in m) &&
      !('codigo' in m),
  )
  t(
    'CSC-UI-02 lista aceita estado indisponível e substituído sem código',
    lerListaCodigos({
      itens: [
        { protocolo: P, estado: 'indisponivel' },
        { protocolo: 'p2', estado: 'substituido' },
      ],
    }).size === 2,
  )
  t(
    'CSC-UI-03 lista rejeita protocolo duplicado',
    falha(() => lerListaCodigos({ itens: [PENDENTE, PENDENTE] })),
  )
  t(
    'CSC-UI-04 lista rejeita resposta malformada',
    falha(() => lerListaCodigos({ itens: null })),
  )
  t(
    'CSC-UI-05 ativo sem versão é inválido',
    falha(() => lerMetadadoCodigo({ ...PENDENTE, codigoId: '' })),
  )
  t(
    'CSC-UI-06 enviado sem data válida é inválido',
    falha(() => lerMetadadoCodigo({ ...ENVIADO, enviado_em: '' })) &&
      falha(() => lerMetadadoCodigo({ ...ENVIADO, enviado_em: 'invalido' })),
  )
  t(
    'CSC-UI-07 versão e dados secretos nunca retidos para substituído',
    JSON.stringify(lerMetadadoCodigo({ ...ORIGINAL, estado: 'substituido' })) ===
      JSON.stringify({ protocolo: P, estado: 'substituido' }),
  )
  t(
    'CSC-UI-08 data UTC apresenta corretamente o dia anterior em Brasília',
    formatarEnvioCodigo(DATA).includes('16/12/2026') && formatarEnvioCodigo(DATA).includes('23:15'),
  )
  t(
    'CSC-UI-09 descrição diferencia ausente, substituído, falha e carga',
    descricaoEscudo(undefined, 'pronta') === 'Código indisponível' &&
      descricaoEscudo({ protocolo: P, estado: 'substituido' }, 'pronta') === 'Código substituído' &&
      descricaoEscudo(undefined, 'erro').includes('Não foi possível') &&
      descricaoEscudo(undefined, 'carregando').includes('Consultando'),
  )
  t(
    'CSC-UI-10 descrição de pendente e enviado',
    descricaoEscudo(PENDENTE, 'pronta') === 'Aguardando envio do código' &&
      descricaoEscudo(ENVIADO, 'pronta').startsWith('Código enviado em 16/12/2026'),
  )
  const revelado = lerCodigoRevelado(ORIGINAL, P)
  t(
    'CSC-UI-11 revelar usa nome retornado pelo servidor e três palavras',
    revelado.protocolo === P &&
      revelado.codigoId === V &&
      revelado.nome === ORIGINAL.nome &&
      revelado.codigo === ORIGINAL.codigo &&
      revelado.estado === 'aguardando',
  )
  t(
    'CSC-UI-12 impede revelar outro protocolo',
    falha(() => lerCodigoRevelado(ORIGINAL, 'outro')),
  )
  t(
    'CSC-UI-13 impede revelar substituído, ausente, palavras inválidas ou repetidas',
    falha(() => lerCodigoRevelado({ ...ORIGINAL, estado: 'substituido' }, P)) &&
      falha(() => lerCodigoRevelado({ ...ORIGINAL, codigo: 'ARMÁRIO – ARMÁRIO – LUA' }, P)) &&
      falha(() => lerCodigoRevelado({ ...ORIGINAL, codigo: 'LUA' }, P)),
  )
  t(
    'CSC-UI-14 sessão exige perfil permitido e login',
    sessaoCodigo('u', 'gestor', true) === 'u:gestor' &&
      sessaoCodigo('u', 'colaborador', true) === 'u:colaborador' &&
      !sessaoCodigo('u', 'gestor', false) &&
      !sessaoCodigo('u', 'outro', true) &&
      !sessaoCodigo('', 'gestor', true),
  )
  t(
    'CSC-UI-15 segmentos da rota codificados',
    caminhoCodigo('marcar', 'p/a', 'v b') === ABRE + 'marcar/p%2Fa/v%20b',
  )
  t(
    'CSC-UI-16 status HTTP lido sem reapresentar erro bruto',
    statusErroCodigo({ status: 409, message: 'dado sigiloso fictício' }) === 409 &&
      statusErroCodigo(null) === 0 &&
      statusErroCodigo({ status: '409' }) === 0,
  )

  const guarda = criarGuardaConsulta()
  const primeiro = guarda.iniciar()
  const segundo = guarda.iniciar()
  t(
    'CSC-UI-17 consulta antiga perde validade ao iniciar nova',
    !guarda.vigente(primeiro) && guarda.vigente(segundo),
  )
  guarda.invalidar()
  t('CSC-UI-18 fechar/privacidade/logout invalidam tickets pendentes', !guarda.vigente(segundo))
  const terceiro = guarda.iniciar()
  t(
    'CSC-UI-19 reabrir/desligar privacidade não revalida ticket antigo',
    guarda.vigente(terceiro) && !guarda.vigente(segundo),
  )

  const { chamadas, api } = fake({
    [ABRE + 'listar/-/-']: { itens: [ORIGINAL] },
    [ABRE + 'revelar/' + P + '/-']: ORIGINAL,
    [ABRE + 'marcar/' + P + '/' + V]: ENVIADO,
    [ABRE + 'substituir/' + P + '/' + V]: NOVO,
    [ABRE + 'lote/-/confirmar']: { gerados: 5, revogados: 1, codigo: 'não propagar' },
  })
  await api.listar()
  t(
    'CSC-UI-20 listagem usa apenas rota listar, sem revelar ou escrever',
    chamadas.join() === ABRE + 'listar/-/-',
  )
  let area = ''
  const copiado = await copiarCodigoVerificado(
    ORIGINAL,
    api.revelar,
    () => true,
    async (texto) => {
      area = texto
    },
  )
  t(
    'CSC-UI-21 cópia exata aprovada e sem marcar enviado',
    copiado.estado === 'copiado' &&
      area === '*Código de Segurança do cliente Fulano de Tal*\n\n*ARMÁRIO – GIRASSOL – LUA*' &&
      chamadas.length === 2 &&
      chamadas[1] === ABRE + 'revelar/' + P + '/-',
  )
  const enviado = await api.marcar(P, V)
  t(
    'CSC-UI-22 marcar usa versão revelada e data devolvida pelo servidor',
    enviado.estado === 'enviado' &&
      enviado.enviado_em === DATA &&
      chamadas.at(-1) === ABRE + 'marcar/' + P + '/' + V,
  )
  const trocado = await api.substituir(P, V)
  t(
    'CSC-UI-23 substituir usa versão antiga e retorna somente novo metadado',
    trocado.codigoId === NOVO.codigoId &&
      !('codigo' in trocado) &&
      !('nome' in trocado) &&
      chamadas.at(-1) === ABRE + 'substituir/' + P + '/' + V,
  )
  const lote = await api.lote()
  t(
    'CSC-UI-24 lote só quando chamado explicitamente, com confirmação na rota e contagens',
    chamadas.length === 5 &&
      chamadas.at(-1) === ABRE + 'lote/-/confirmar' &&
      JSON.stringify(lote) === JSON.stringify({ gerados: 5, revogados: 1 }),
  )
  t(
    'CSC-UI-25 rejeita confirmação de versão diferente',
    await falhaAsync(() =>
      fake({ [ABRE + 'marcar/' + P + '/' + V]: { ...ENVIADO, codigoId: 'diferente' } }).api.marcar(
        P,
        V,
      ),
    ),
  )
  t(
    'CSC-UI-26 rejeita substituição que não gerou versão nova',
    await falhaAsync(() =>
      fake({ [ABRE + 'substituir/' + P + '/' + V]: PENDENTE }).api.substituir(P, V),
    ),
  )
  t(
    'CSC-UI-27 rejeita contagens inválidas',
    await falhaAsync(() =>
      fake({ [ABRE + 'lote/-/confirmar']: { gerados: -1, revogados: 1 } }).api.lote(),
    ),
  )

  area = ''
  const rotacionado = await copiarCodigoVerificado(
    ORIGINAL,
    async () => NOVO,
    () => true,
    async (texto) => {
      area = texto
    },
  )
  t(
    'CSC-UI-28 rotação concorrente não copia código antigo ou novo automaticamente',
    rotacionado.estado === 'alterado' &&
      rotacionado.atualizado?.codigoId === NOVO.codigoId &&
      !area,
  )
  const nomeAlterado = await copiarCodigoVerificado(
    ORIGINAL,
    async () => ({ ...ORIGINAL, nome: 'Nome atualizado' }),
    () => true,
    async (texto) => {
      area = texto
    },
  )
  t(
    'CSC-UI-29 nome alterado também exige nova confirmação',
    nomeAlterado.estado === 'alterado' && !area,
  )
  let requisitou = false
  const bloqueado = await copiarCodigoVerificado(
    ORIGINAL,
    async () => {
      requisitou = true
      return ORIGINAL
    },
    () => false,
    async (texto) => {
      area = texto
    },
  )
  t(
    'CSC-UI-30 privacidade/bloqueio antes do clique não requisita nem copia',
    bloqueado.estado === 'cancelado' && !requisitou && !area,
  )
  const ticket = guarda.iniciar()
  let resolver!: (v: CodigoRevelado) => void
  const emCurso = copiarCodigoVerificado(
    ORIGINAL,
    () =>
      new Promise((resolve) => {
        resolver = resolve
      }),
    () => guarda.vigente(ticket),
    async (texto) => {
      area = texto
    },
  )
  guarda.invalidar()
  guarda.iniciar()
  resolver(ORIGINAL)
  const cancelado = await emCurso
  t(
    'CSC-UI-31 toggle privacidade on/off com resposta atrasada não copia nem devolve segredo',
    cancelado.estado === 'cancelado' && !cancelado.atualizado && !area,
  )
  t(
    'CSC-UI-32 falha da área de transferência não vira sucesso',
    await falhaAsync(() =>
      copiarCodigoVerificado(
        ORIGINAL,
        async () => ORIGINAL,
        () => true,
        async () => {
          throw new Error('clipboard indisponível')
        },
      ),
    ),
  )
  t(
    'CSC-UI-33 falha HTTP 409 na reconsulta não invoca área de transferência',
    (await falhaAsync(() =>
      copiarCodigoVerificado(
        ORIGINAL,
        async () => {
          throw { status: 409 }
        },
        () => true,
        async (texto) => {
          area = texto
        },
      ),
    )) && !area,
  )
  t(
    'CSC-UI-34 rejeita protocolo discordante na cópia',
    (await falhaAsync(() =>
      copiarCodigoVerificado(
        ORIGINAL,
        async () => ({ ...ORIGINAL, protocolo: 'outro' }),
        () => true,
        async (texto) => {
          area = texto
        },
      ),
    )) && !area,
  )
  return resultados
}
