/**
 * Lib pura do Código de Segurança do Cliente (Protocolo) — código de três
 * palavras para comunicação escritório↔cliente (prevenção ao golpe do falso
 * advogado). Fonte única dos contratos usados pelo hook do servidor, pela UI
 * e pelos cenários (fixtures sintéticas, nunca registros reais).
 */

export const COLECAO_CODIGOS = 'codigos_seguranca_cliente'

export const SITUACAO_ATIVO = 'ativo'
export const SITUACAO_SUBSTITUIDO = 'substituido'
export type SituacaoCodigo = 'ativo' | 'substituido'

/** Status do protocolo que dispara a geração do código. */
export const STATUS_JUDICIAL = 'Protocolado Judicial'

/** Palavras simples, comuns e fáceis de pronunciar em português. */
export const BANCO_PALAVRAS: readonly string[] = [
  'ABACATE',
  'ABACAXI',
  'ABELHA',
  'ABRIGO',
  'ABÓBORA',
  'ACORDEON',
  'AGENDA',
  'AGULHA',
  'ALFACE',
  'ALHO',
  'ALMOFADA',
  'AMARELO',
  'AMENDOIM',
  'AMORA',
  'ANIMAL',
  'ANJO',
  'APITO',
  'AQUÁRIO',
  'AREIA',
  'ARMÁRIO',
  'ASA',
  'AVELÃ',
  'AZALEIA',
  'AZUL',
  'AÇÚCAR',
  'BACIA',
  'BAGAGEM',
  'BALDE',
  'BALEIA',
  'BALÃO',
  'BAMBU',
  'BANANA',
  'BANDEJA',
  'BARCO',
  'BARRIL',
  'BATATA',
  'BEBIDA',
  'BEIJA-FLOR',
  'BENGALA',
  'BIBLIOTECA',
  'BICICLETA',
  'BIGORNA',
  'BISCOITO',
  'BLUSA',
  'BOCEJO',
  'BOLACHA',
  'BOLSA',
  'BONECA',
  'BORBOLETA',
  'BORDADO',
  'BORRACHA',
  'BOTA',
  'BOTÃO',
  'BRANCO',
  'BRINQUEDO',
  'BUZINA',
  'BÚSSOLA',
  'CABELO',
  'CABO',
  'CADEADO',
  'CADEIRA',
  'CAFEZINHO',
  'CAIXA',
  'CAJU',
  'CALDEIRA',
  'CAMA',
  'CAMINHÃO',
  'CAMISA',
  'CAMPO',
  'CANETA',
  'CANOA',
  'CAPIM',
  'CARAMBOLA',
  'CARANGUEJO',
  'CARAVELA',
  'CARNE',
  'CARRO',
  'CARVALHO',
  'CASACA',
  'CASTANHA',
  'CAVALETE',
  'CAVALO',
  'CEBOLA',
  'CELEIRO',
  'CENOURA',
  'CERCA',
  'CHALEIRA',
  'CHAPÉU',
  'CHAVE',
  'CHOCOLATE',
  'CHURRASCO',
  'CHUVEIRO',
  'CIDADE',
  'CIGARRA',
  'CIMENTO',
  'CINEMA',
  'COALHO',
  'COBERTOR',
  'COCO',
  'COELHO',
  'COLAR',
  'COLHER',
  'COLMEIA',
  'COMETA',
  'COMPASSO',
  'CONCHA',
  'COPO',
  'CORDA',
  'CORTINA',
  'CORUJA',
  'COZINHA',
  'CRISTAL',
  'CUBO',
  'DADO',
  'DEDAL',
  'DENTE',
  'DIAMANTE',
  'DOCE',
  'ECLIPSE',
  'ENXADA',
  'ESCADA',
  'ESCOVA',
  'ESMERALDA',
  'ESPADA',
  'ESPELHO',
  'ESTRELA',
  'FACA',
  'FAIXA',
  'FARINHA',
  'FAROFA',
  'FAZENDA',
  'FEIJÃO',
  'FERRO',
  'FESTA',
  'FIGUEIRA',
  'FITA',
  'FLECHA',
  'FLOR',
  'FLORESTA',
  'FOGUETE',
  'FOLHA',
  'FONTE',
  'FORMIGA',
  'FORNO',
  'FRUTA',
  'FUNIL',
  'FÓSFORO',
  'GAIVOTA',
  'GALINHA',
  'GALO',
  'GANSO',
  'GARFO',
  'GARRA',
  'GARRAFA',
  'GATO',
  'GAVETA',
  'GEADA',
  'GELEIA',
  'GELO',
  'GIRASSOL',
  'GIZ',
  'GOIABA',
  'GRALHA',
  'GRAMA',
  'GUARDA-CHUVA',
  'GUITARRA',
  'HARPA',
  'HIPOPÓTAMO',
  'HORTA',
  'IGLU',
  'ILHA',
  'INSETO',
  'ISQUEIRO',
  'JABUTI',
  'JACA',
  'JACARANDÁ',
  'JANELA',
  'JANTAR',
  'JARDIM',
  'JASMIM',
  'JATO',
  'JIBOIA',
  'JOANINHA',
  'JOELHO',
  'JOGO',
  'JORNAL',
  'JUNCO',
  'KIWI',
  'LABIRINTO',
  'LAGO',
  'LAGOSTA',
  'LAMPIÃO',
  'LANCHA',
  'LANTEJOULA',
  'LARANJA',
  'LEITE',
  'LENÇOL',
  'LEQUE',
  'LETRAS',
  'LEÃO',
  'LIMOEIRO',
  'LIMÃO',
  'LIVRO',
  'LOUSA',
  'LUA',
  'LUAR',
  'LUVAS',
  'LUZ',
  'LÁPIS',
  'MACARRÃO',
  'MACHADO',
  'MACIEIRA',
  'MALA',
  'MAMUTE',
  'MAMÃO',
  'MANDIOCA',
  'MANGUEIRA',
  'MANTEIGA',
  'MAQUIAGEM',
  'MARACUJÁ',
  'MARFIM',
  'MAÇÃ',
  'MELANCIA',
  'MENINA',
  'MESA',
  'METEORO',
  'MIGALHA',
  'MILHO',
  'MOEDA',
  'MOENDA',
  'MOGNO',
  'MOLHO',
  'MONTE',
  'MORANGO',
  'NATAL',
  'NAVIO',
  'NEBLINA',
  'NEVE',
  'NINHO',
  'NOITE',
  'NORTE',
  'NUVEM',
  'OCEANO',
  'OLHO',
  'ONÇA',
  'ORELHA',
  'ORVALHO',
  'OSTRA',
  'OVO',
  'PADEIRO',
  'PALHA',
  'PALMEIRA',
  'PAMONHA',
  'PANDEIRO',
  'PANELA',
  'PANQUECA',
  'PAPAGAIO',
  'PAPEL',
  'PARAFUSO',
  'PARQUE',
  'PASSEIO',
  'PASTA',
  'PATO',
  'PAVÃO',
  'PAVÊ',
  'PEDRA',
  'PEIXE',
  'PEPINO',
  'PEROBA',
  'PESCADOR',
  'PIANO',
  'PILÃO',
  'PIMENTA',
  'PINHA',
  'PIPOCA',
  'PISCINA',
  'PLANTAÇÃO',
  'PNEU',
  'POMAR',
  'PONTE',
  'PORTA',
  'PORÃO',
  'POTE',
  'PRATO',
  'PREGO',
  'PRIMAVERA',
  'PUPUNHA',
  'PÉ',
  'PERA',
  'PÊSSEGO',
  'QUADRO',
  'QUEIJO',
  'QUINTAL',
  'QUIOSQUE',
  'RABANETE',
  'RAINHA',
  'RAIO',
  'RAMO',
  'REDE',
  'RELÓGIO',
  'RIBANCEIRA',
  'RIO',
  'ROCAMBOLE',
  'RODA',
  'RODOVIÁRIA',
  'ROLO',
  'ROSA',
  'RUBI',
  'SABIÁ',
  'SABONETE',
  'SACOLA',
  'SAL',
  'SALGADO',
  'SANFONA',
  'SAPATILHA',
  'SAPATO',
  'SAPO',
  'SARDINHA',
  'SAUDADE',
  'SELO',
  'SEMENTE',
  'SERENATA',
  'SERRA',
  'SINO',
  'SOBRADO',
  'SOFÁ',
  'SOL',
  'SORVETE',
  'SUCO',
  'SÍTIO',
  'TALHER',
  'TAMBOR',
  'TANGERINA',
  'TAPETE',
  'TAPEÇARIA',
  'TARDE',
  'TARTARUGA',
  'TATU',
  'TEIA',
  'TELA',
  'TELESCÓPIO',
  'TEMPORAL',
  'TERRA',
  'TIGELA',
  'TIGRE',
  'TIJOLO',
  'TOALHA',
  'TOBOGÃ',
  'TOMATE',
  'TORRE',
  'TORTA',
  'TOUCA',
  'TRATOR',
  'TREM',
  'TREVO',
  'TRIGO',
  'TROVÃO',
  'TUBARÃO',
  'TULIPA',
  'UVA',
  'VACA',
  'VAGALUME',
  'VARANDA',
  'VASO',
  'VELA',
  'VENTANIA',
  'VENTO',
  'VERBENA',
  'VERDE',
  'VESTIDO',
  'VIDRO',
  'VIOLA',
  'VIOLETA',
  'VIOLÃO',
  'VULCÃO',
  'XAROPE',
  'XÍCARA',
  'ZEBRA',
  'ZINCO',
  'ÁGUA',
  'ÁRVORE',
  'ÓCULOS',
]

export const SEPARADOR_CODIGO = ' – '

/**
 * Escolhe uma palavra pelo vetor de índices aleatórios já sorteados
 * (injeção de aleatoriedade — a fonte criptográfica fica no chamador:
 * $security.randomStringWithAlphabet no servidor). Determinística para os
 * cenários.
 */
export function palavraPorIndice(banco: readonly string[], indice: number): string {
  const n = banco.length
  const i = ((indice % n) + n) % n
  return banco[i]
}

export function montarCodigo(
  banco: readonly string[],
  indices: readonly [number, number, number],
): string {
  return indices.map((i) => palavraPorIndice(banco, i)).join(SEPARADOR_CODIGO)
}

export type RegistroCodigoSintetico = {
  id?: string
  protocolo: string
  codigo: string
  gerado_em?: string
  enviado_em?: string
  enviado_por?: string
  situacao: SituacaoCodigo
}

/**
 * Contrato da janela individual: somente o código ativo do protocolo é
 * consultado; substituído é mostrado apenas como histórico cinza.
 */
export function selecionarCodigoAtual(
  registros: readonly RegistroCodigoSintetico[],
  protocoloId: string,
): RegistroCodigoSintetico | null {
  const ativos = registros.filter(
    (r) => r.protocolo === protocoloId && r.situacao === SITUACAO_ATIVO,
  )
  if (ativos.length === 0) return null
  // Mais recente gerado_em vence (defensivo: nunca deveria haver 2 ativos).
  return [...ativos]
    .sort((a, b) => (a.gerado_em || '').localeCompare(b.gerado_em || ''))
    .pop() as RegistroCodigoSintetico
}

/** Estado do escudo na tabela: dourado (aguardando), verde (enviado), cinza. */
export type EstadoEscudo = 'aguardando' | 'enviado' | 'substituido'

export function estadoEscudo(
  registros: readonly RegistroCodigoSintetico[],
  protocoloId: string,
): EstadoEscudo {
  const atual = selecionarCodigoAtual(registros, protocoloId)
  if (!atual) return 'substituido'
  return atual.enviado_em ? 'enviado' : 'aguardando'
}

export type MensagemCodigo = { assunto: string; corpo: string }

/**
 * Contrato da cópia: asteriscos inclusos (negrito no WhatsApp), nome real do
 * cliente, três palavras separadas por – e UMA quebra dupla entre o título e
 * o corpo. Copiar NÃO marca como enviado.
 */
export function montarMensagemCopia(nomeCliente: string, codigo: string): MensagemCodigo {
  return {
    assunto: `*Código de Segurança do cliente ${nomeCliente}*`,
    corpo: `*${codigo}*`,
  }
}

export function mensagemParaAreaTransferencia(nomeCliente: string, codigo: string): string {
  const m = montarMensagemCopia(nomeCliente, codigo)
  return `${m.assunto}\n\n${m.corpo}`
}

/**
 * Substituição de código comprometido (gestor): o anterior vira substituido
 * preservando histórico; o novo nasce ativo e aguardando envio.
 */
export function substituirCodigo(
  atual: RegistroCodigoSintetico,
  novoCodigo: string,
  agora: string,
): {
  anterior: RegistroCodigoSintetico
  novo: RegistroCodigoSintetico
} {
  return {
    anterior: { ...atual, situacao: SITUACAO_SUBSTITUIDO },
    novo: {
      protocolo: atual.protocolo,
      codigo: novoCodigo,
      gerado_em: agora,
      situacao: SITUACAO_ATIVO,
      enviado_em: undefined,
      enviado_por: undefined,
    },
  }
}

/**
 * Novo ajuizamento do mesmo caso: o código do processo anterior substituído
 * (extinto sem resolução do mérito) é desativado; processos INDEPENDENTES do
 * mesmo cliente não são tocados. Continuação administrativa simples NÃO
 * desativa — a desativação só acontece quando o novo registro atinge
 * "Protocolado Judicial".
 */
export const DECISAO_EXTINTO = 'Extinto sem resolução do mérito'
export type ProtocoloCodigo = {
  id: string
  status: string
  decisao?: string
  protocolo_anterior?: string
  caso_origem?: string
  contratos?: readonly string[]
  tipo_continuidade?: string
}

/** Antecessor judicial mais próximo, somente se extinto e a cadeia for comprovada.
 * A referência direta tem prioridade; caso_origem é fallback quando ela não existe.
 * Uma cadeia administrativa intermediária é percorrida sem revogar códigos nela.
 * Contratos compartilhados e raiz coerente evitam inferências por nome/telefone.
 * Dados incompletos, ciclo, raiz divergente ou judicial não extinto: não revogar. */
export function resolverSubstituicoes(
  protocolos: readonly ProtocoloCodigo[],
): Record<string, string[]> {
  const porId: Record<string, ProtocoloCodigo> = Object.create(null)
  for (const p of protocolos) porId[p.id] = p
  const resultado: Record<string, string[]> = Object.create(null)
  function raiz(id: string): string {
    const visitados: Record<string, boolean> = Object.create(null)
    let atual = porId[id]
    while (atual) {
      if (visitados[atual.id]) return ''
      visitados[atual.id] = true
      if (!atual.caso_origem) return atual.id
      atual = porId[atual.caso_origem]
    }
    return ''
  }
  for (const novo of protocolos) {
    if (novo.status !== 'Protocolado Judicial') continue
    const raizNovo = raiz(novo.id)
    if (!raizNovo) continue
    const visitados: Record<string, boolean> = Object.create(null)
    visitados[novo.id] = true
    let filho = novo
    while (filho.protocolo_anterior || filho.caso_origem) {
      const pai = porId[filho.protocolo_anterior || filho.caso_origem || '']
      if (!pai || visitados[pai.id] || raiz(pai.id) !== raizNovo) break
      const compartilhados = (filho.contratos || []).some(
        (id) => !!id && (pai.contratos || []).indexOf(id) >= 0,
      )
      if (!compartilhados) break
      visitados[pai.id] = true
      if (pai.status === 'Protocolado Judicial') {
        if (pai.decisao === 'Extinto sem resolução do mérito') {
          if (!resultado[pai.id]) resultado[pai.id] = []
          resultado[pai.id].push(novo.id)
        }
        break
      }
      filho = pai
    }
  }
  return resultado
}

export type ResultadoNovoAjuizamento = {
  desativados: string[]
  gerado: RegistroCodigoSintetico | null
}

export function aplicarNovoAjuizamento(
  registros: readonly RegistroCodigoSintetico[],
  novoProtocolo: ProtocoloCodigo,
  novasPalavras: string,
  agora: string,
  protocolos: readonly ProtocoloCodigo[],
): ResultadoNovoAjuizamento {
  if (novoProtocolo.status !== STATUS_JUDICIAL) return { desativados: [], gerado: null }
  const substituidos = resolverSubstituicoes(protocolos)
  if (substituidos[novoProtocolo.id]) return { desativados: [], gerado: null }
  const jaTemHistorico = registros.some((r) => r.protocolo === novoProtocolo.id)
  const desativados = registros
    .filter(
      (r) =>
        r.situacao === SITUACAO_ATIVO &&
        (substituidos[r.protocolo] || []).includes(novoProtocolo.id),
    )
    .map((r) => r.id || r.protocolo)
  return {
    desativados,
    gerado: jaTemHistorico
      ? null
      : {
          protocolo: novoProtocolo.id,
          codigo: novasPalavras,
          gerado_em: agora,
          situacao: SITUACAO_ATIVO,
        },
  }
}
