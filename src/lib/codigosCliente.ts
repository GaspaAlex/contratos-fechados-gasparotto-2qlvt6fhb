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
  'ABACAXI',
  'ACORDEON',
  'AGULHA',
  'ALFACE',
  'ALHO',
  'AMARELO',
  'ANJO',
  'ANIMAL',
  'AQUARIO',
  'ARDOSIA',
  'ARMARIO',
  'ARVORE',
  'AVELA',
  'AZALEIA',
  'BAGAGEM',
  'BALEIA',
  'BAMBÚ',
  'BANANA',
  'BANDEJA',
  'BARRIL',
  'BASILICO',
  'BEBIDA',
  'BENGALA',
  'BIBLIOTECA',
  'BIGORNA',
  'BOCEJO',
  'BOLACHA',
  'BONECA',
  'BORDADO',
  'BOTA',
  'BOULEVARD',
  'BRUXA',
  'BÚSSOLA',
  'CABELO',
  'CABO',
  'CAFEZINHO',
  'CAIPIRA',
  'CALDEIRA',
  'CAMISA',
  'CANETA',
  'CANOA',
  'CAPIM',
  'CARAVELA',
  'CARVALHO',
  'CASACA',
  'CASTANHA',
  'CAVALETE',
  'CEBOLA',
  'CELEIRO',
  'CHALEIRA',
  'CHARUTE',
  'CHUVEIRO',
  'CIGARRA',
  'CINZEIRO',
  'COALHO',
  'COBERTOR',
  'COELHO',
  'COLMEIA',
  'COMETA',
  'COMPASSO',
  'CONCHA',
  'CORDA',
  'CORUJA',
  'COVA',
  'CRISTAL',
  'CUPIM',
  'DAMASCENA',
  'DEDAL',
  'DIAMANTE',
  'DONZELA',
  'DORNAS',
  'ECLIPSE',
  'ENXADA',
  'EPIFANIA',
  'ESCADA',
  'ESCARAVELLO',
  'ESCORPION',
  'ESMERILDA',
  'ESPADA',
  'ESPELHO',
  'ESTRELA',
  'FARINHA',
  'FAROFA',
  'FEIJÃO',
  'FERRO',
  'FIGUEIRA',
  'FLECHA',
  'FLORESTA',
  'FOGUETE',
  'FONTE',
  'FORMIGA',
  'FORNO',
  'FÓSFORO',
  'FOGUEIRO',
  'FUNIL',
  'GAIVOTA',
  'GALO',
  'GARFO',
  'GARRAFA',
  'GASPAROTTO_X',
  'GATO',
  'GAVETA',
  'GEADA',
  'GELEIA',
  'GIRASSOL',
  'GOIABA',
  'GONDOLA',
  'GRALHA',
  'GRENÁ',
  'GUARDA-CHUVA',
  'GUITARRA',
  'HERVA',
  'HIPOPOTAMO',
  'HORTA',
  'IGLU',
  'ILHA',
  'INGAVEL',
  'ISQUEIRO',
  'JABUTI',
  'JACARANDA',
  'JANELA',
  'JANTAR',
  'JASMIM',
  'JATO',
  'JIBÓIA',
  'JOGO',
  'JORNAL',
  'JULIETA',
  'JUNCO',
  'KIWI',
  'LABIRINTO',
  'LAGOSTA',
  'LAMPIÃO',
  'LANCHA',
  'LANTEJOULA',
  'LARANJA',
  'LEQUE',
  'LETRAS',
  'LIMOEIRO',
  'LISIESTRATA',
  'LUAR',
  'LUA',
  'LUZ',
  'MACHADO',
  'MACIEIRA',
  'MAÇA',
  'MADREPÉROLA',
  'MAMONA',
  'MANDIOCA',
  'MANGUEIRA',
  'MANTEIGA',
  'MARACUJÁ',
  'MARFIM',
  'MELANCIA',
  'MENINA',
  'METEORO',
  'MILHO',
  'MOENDA',
  'MOEDA',
  'MOLHO',
  'MOLEJO',
  'MOSSA',
  'MURTA',
  'NEBLINA',
  'NEVE',
  'NOITE',
  'NORTE',
  'NOTURNO',
  'OBELISCO',
  'OCEANO',
  'OLHO',
  'ONÇA',
  'ORVALHO',
  'OVO',
  'PÁDUA',
  'PADEIRO',
  'PALMEIRA',
  'PAMONHA',
  'PANDEIRO',
  'PAPAGAIO',
  'PARAFUSO',
  'PASSEIO',
  'PATO',
  'PAVÃO',
  'PEDRA',
  'PEIXE',
  'PENATE',
  'PEREJA',
  'PEROBA',
  'PESCADOR',
  'PESSEGO',
  'PILÃO',
  'PIMENTA',
  'PINHA',
  'PIRATE',
  'PIRUÁ',
  'PIVETE',
  'PLANTAÇÃO',
  'POMAR',
  'PORÃO',
  'PORTA',
  'PRADARIA',
  'PREGO',
  'PRENDEIRO',
  'PRIMAVERA',
  'PRUNA',
  'PUPUNHA',
  'QUARTEL',
  'QUIOBE',
  'QUIOSQUE',
  'RABANETE',
  'RADIOLA',
  'RAINHA',
  'RELOGIO',
  'REMANSO',
  'RELOGIO_DE_SOL',
  'RIBANCEIRA',
  'ROCAMBOLE',
  'RODOVIARIA',
  'ROMA',
  'ROSETA',
  'RUBI',
  'SABIA',
  'SABONETE',
  'SAGITARIO',
  'SALGADO',
  'SAMBURÁ',
  'SANFONA',
  'SAPATILHA',
  'SARDINHA',
  'SAUDADE',
  'SERENATA',
  'SERRA',
  'SINO',
  'SOBRADO',
  'SOL',
  'SONETO',
  'SORVETE',
  'SUBURBANO',
  'TABACARIA',
  'TALHER',
  'TANGERINA',
  'TAPEÇARIA',
  'TARDE',
  'TAROT',
  'TEIA',
  'TELESCOPIO',
  'TELA',
  'TEMPORAL',
  'TERRA',
  'TIJOLO',
  'TOMATE',
  'TORRE',
  'TORTA',
  'TOUCA',
  'TREVO',
  'TROVÃO',
  'TULIPA',
  'URUBU',
  'VAGALUME',
  'VELA',
  'VENTANIA',
  'VERBENA',
  'VERDE',
  'VIDRO',
  'VIOLETA',
  'VIOLA',
  'VITORIA-RÉGIA',
  'VULCÃO',
  'XAROPE',
  'Xícara',
  'ZAGALHO',
  'ZELO',
  'ZINCO',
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
export type ResultadoNovoAjuizamento = {
  desativados: string[] // ids dos códigos desativados
  gerado: RegistroCodigoSintetico | null
}

export function aplicarNovoAjuizamento(
  registros: readonly RegistroCodigoSintetico[],
  novoProtocolo: {
    id: string
    protocolo_anterior?: string
    caso_origem?: string
    status: string
  },
  novasPalavras: string,
  agora: string,
): ResultadoNovoAjuizamento {
  if (novoProtocolo.status !== STATUS_JUDICIAL) {
    return { desativados: [], gerado: null }
  }
  const jaTemAtivo = registros.some(
    (r) => r.protocolo === novoProtocolo.id && r.situacao === SITUACAO_ATIVO,
  )
  const desativados: string[] = []
  // Anterior direto (protocolo_anterior) e raiz do caso (caso_origem) —
  // NUNCA todos os processos do mesmo cliente.
  const vinculados = new Set<string>()
  if (novoProtocolo.protocolo_anterior) vinculados.add(novoProtocolo.protocolo_anterior)
  if (novoProtocolo.caso_origem) vinculados.add(novoProtocolo.caso_origem)

  for (const r of registros) {
    if (r.situacao !== SITUACAO_ATIVO) continue
    if (r.protocolo === novoProtocolo.id) continue
    if (vinculados.has(r.protocolo)) {
      desativados.push(r.id || r.protocolo)
    }
  }
  const gerado = jaTemAtivo
    ? null
    : {
        protocolo: novoProtocolo.id,
        codigo: novasPalavras,
        gerado_em: agora,
        situacao: SITUACAO_ATIVO as SituacaoCodigo,
      }
  return { desativados, gerado }
}
