/**
 * CENÁRIOS — IMPRESSÃO / PDF DO CONTRACHEQUE (Build C2-C)
 * ========================================================================
 * Suíte executada pelo runner (scripts/run-cenarios.mjs) no build: monta o
 * documento HTML do contracheque EM MEMÓRIA e confere cabeçalho, rubricas,
 * resumo, formato dos valores, rodapé de recibo, admissão, ausência de
 * elementos administrativos e a regra de bloqueio (rascunho salvo /
 * alterações não salvas). Desde o Build C4-C4 as asserções C2C-2, C2C-3,
 * C2C-4 e C2C-11 conferem textos em CAIXA ALTA.
 *
 * DESCONTO INFORMATIVO (build atual): C2C-24 confere que um desconto de
 * R$ 0,00 é impresso como linha "0,00" com natureza/descrição, sem alterar
 * os totais nem o líquido do resumo.
 *
 * Referência de conferência (rascunho real Nataly nov/2026, da tarefa — NÃO
 * fixado no app; aqui é somente teste): salário-base R$ 3.000,00; Comissões
 * R$ 1.000,00; DSR R$ 304,35; INSS R$ 405,11; Empréstimo R$ 788,02; Parcela
 * iPhone 02/21 R$ 174,55; Empréstimo parcela 08/10 R$ 445,10.
 * NÃO acessa o banco e NÃO abre janela — apenas funções puras.
 */
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  calcularDemonstrativo,
  formatarCentavos,
  type DemonstrativoCalculado,
  type LancamentoInput,
} from '@/lib/ccContracheque'
import { ordenarLancamentos } from '@/lib/ccOrdemLancamentos'
import { normalizarSalarioSnapshot } from '@/lib/ccSalarioProporcionalPersistencia'
import { descricaoSalarioBaseImpressao } from '@/lib/ccSalarioReferenciaUI'
import {
  montarDocumentoContrachequeHtml,
  podeImprimir,
  tipoBloqueioImpressao,
} from '@/lib/ccContrachequeImpressao'

/** Lançamentos do rascunho de conferência (valores da tarefa). */
const NATALY_LANCAMENTOS: LancamentoInput[] = [
  { natureza_tipo: 'vencimento', natureza: 'Comissões', descricao: 'Comissões', valor: 1000 },
  {
    natureza_tipo: 'vencimento',
    natureza: 'DSR',
    descricao: 'DSR sobre comissões',
    valor: 304.35,
  },
  { natureza_tipo: 'desconto', natureza: 'INSS', descricao: 'INSS', valor: 405.11 },
  {
    natureza_tipo: 'desconto',
    natureza: 'Empréstimo',
    descricao: 'Empréstimo do trabalhador',
    valor: 788.02,
  },
  {
    natureza_tipo: 'desconto',
    natureza: 'Parcela',
    descricao: 'Parcela iPhone 02/21',
    valor: 174.55,
  },
  {
    natureza_tipo: 'desconto',
    natureza: 'Empréstimo',
    descricao: 'Empréstimo parcela 08/10',
    valor: 445.1,
  },
]

interface DadosCenario {
  colaboradorNome: string
  mes: number
  ano: number
  dataEmissao: Date
  salarioBaseCentavos: number | null
  admissao?: string | null
  demonstrativo: DemonstrativoCalculado
  descricaoSalarioBase?: string | null
}

/** Dados de entrada do cenário (nome fictício de teste apenas aqui). */
function dados(
  lancamentos: LancamentoInput[],
  salarioBaseCentavos: number | null,
  admissao?: string | null,
  descricaoSalarioBase?: string | null,
): DadosCenario {
  return {
    colaboradorNome: 'Nataly',
    mes: 11,
    ano: 2026,
    dataEmissao: new Date(2026, 10, 29, 10, 30),
    salarioBaseCentavos,
    admissao,
    descricaoSalarioBase,
    demonstrativo: calcularDemonstrativo({ valor: (salarioBaseCentavos ?? 0) / 100 }, lancamentos),
  }
}

/** Monta o documento EM MEMÓRIA (sem janela, sem banco). */
function montarDoc(dados_: DadosCenario): string {
  return montarDocumentoContrachequeHtml({
    colaboradorNome: dados_.colaboradorNome,
    mes: dados_.mes,
    ano: dados_.ano,
    dataEmissao: dados_.dataEmissao,
    salarioBaseCentavos: dados_.salarioBaseCentavos,
    admissao: dados_.admissao,
    demonstrativo: dados_.demonstrativo,
    descricaoSalarioBase: dados_.descricaoSalarioBase,
  })
}

function check(cenario: string, cond: boolean, detalhe: string): ResultadoCenario {
  return { cenario: cenario, ok: cond, detalhe: detalhe }
}

export function runCenariosImpressaoContracheque(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []

  // C2C-1 — conferência Nataly nov/2026: totais batem com a tarefa.
  const calc1 = calcularDemonstrativo({ valor: 3000 }, NATALY_LANCAMENTOS)
  const doc1 = montarDoc(dados(NATALY_LANCAMENTOS, calc1.salarioBaseCentavos))
  const ok1 =
    calc1.totalVencimentosCentavos === 430435 &&
    calc1.totalDescontosCentavos === 181278 &&
    calc1.liquidoCentavos === 249157 &&
    doc1.includes(formatarCentavos(430435)) &&
    doc1.includes(formatarCentavos(181278)) &&
    doc1.includes(formatarCentavos(249157))
  out.push(
    check(
      'C2C-1 conferência Nataly nov/2026: venc. R$ 4.304,35, desc. R$ 1.812,78, líquido R$ 2.491,57',
      ok1,
      'venc=' +
        formatarCentavos(calc1.totalVencimentosCentavos) +
        ', desc=' +
        formatarCentavos(calc1.totalDescontosCentavos) +
        ', líquido=' +
        formatarCentavos(calc1.liquidoCentavos),
    ),
  )

  // C2C-2 — salário-base UMA única vez.
  const doc2 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  // A linha imprime em CAIXA ALTA (Build C4-C4) — conta "SALÁRIO-BASE".
  const nBase = doc2.split('SALÁRIO-BASE').length - 1
  out.push(
    check(
      'C2C-2 salário-base aparece UMA única vez',
      nBase === 1,
      'ocorrências de "Salário-base": ' + String(nBase),
    ),
  )

  // C2C-2b — o valor do salário-base aparece só na própria linha (um pequeno
  // vencimento extra evita que o "Total de vencimentos" colida com o valor).
  const doc2b = montarDoc(
    dados(
      [
        {
          natureza_tipo: 'vencimento',
          natureza: 'Bônus',
          descricao: '',
          valor: 0.5,
        },
      ],
      100000,
    ),
  )
  const nValor = doc2b.split(formatarCentavos(100000)).length - 1
  out.push(
    check(
      'C2C-2b valor do salário-base R$ 1.000,00 impresso uma vez',
      nValor === 1,
      'ocorrências do valor: ' + String(nValor),
    ),
  )

  // C2C-3 — vencimentos e descontos completos.
  const calc3 = calcularDemonstrativo({ valor: 3000 }, NATALY_LANCAMENTOS)
  const doc3 = montarDoc(dados(NATALY_LANCAMENTOS, calc3.salarioBaseCentavos))
  const descricoes = calc3.vencimentos
    .map(function (v) {
      return v.descricao
    })
    .concat(
      calc3.descontos.map(function (d) {
        return d.descricao
      }),
    )
  // A impressão agora converte naturezas/descrições para CAIXA ALTA
  // (preservando acentos) — a conferência compara em caixa alta também.
  const faltando = descricoes.filter(function (desc) {
    return !doc3.toLocaleUpperCase('pt-BR').includes(desc.toLocaleUpperCase('pt-BR'))
  })
  out.push(
    check(
      'C2C-3 vencimentos e descontos completos (todas as linhas)',
      faltando.length === 0,
      faltando.length === 0 ? '6 lançamentos impressos' : 'faltando: ' + faltando.join('; '),
    ),
  )

  // C2C-4 — descrição presente quando informada; vazia quando não.
  const doc4 = montarDoc(
    dados(
      [
        { natureza_tipo: 'vencimento', natureza: 'Gratificação', descricao: '', valor: 200 },
        { natureza_tipo: 'desconto', natureza: 'Falta', descricao: 'Falta em 05/11', valor: 100 },
      ],
      300000,
    ),
  )
  // Textos impressos em CAIXA ALTA (Build C4-C4) — acentos preservados.
  const gratSemDesc = doc4.includes('GRATIFICAÇÃO</td><td></td>') && !doc4.includes('<td>—</td>')
  out.push(
    check(
      'C2C-4 descrição: presente quando informada, vazia quando não (caixa alta)',
      gratSemDesc && doc4.includes('FALTA EM 05/11') && doc4.includes('GRATIFICAÇÃO'),
      'GRATIFICAÇÃO sem descrição; FALTA EM 05/11',
    ),
  )

  // C2C-5 — cabeçalho: nome, competência (mês CERTO — era off-by-one) e
  // admissão. SEM data/hora no topo, SEM "Emissão:" no corpo. O texto
  // "CONTRACHEQUE" é parte do cabeçalho do documento (C2C-17).
  const doc5 = montarDoc(dados(NATALY_LANCAMENTOS, 300000, '01/03/2024'))
  out.push(
    check(
      'C2C-5 cabeçalho: colaborador, competência NOVEMBRO/2026 (não dezembro), admissão',
      doc5.includes('Nataly') &&
        doc5.includes('Novembro/2026') &&
        !doc5.includes('Dezembro/2026') &&
        doc5.includes('01/03/2024') &&
        doc5.includes('ADVOCACIA GASPAROTTO'),
      'nome + Novembro/2026 + admissão 01/03/2024 + marca',
    ),
  )

  // C2C-5b — a admissão vai no bloco de identificação (cabeçalho cadastral).
  const doc5b = montarDoc(dados(NATALY_LANCAMENTOS, 300000, '15/06/2023'))
  out.push(
    check(
      'C2C-5b data de admissão no cabeçalho cadastral, padrão visual do recibo',
      doc5b.includes('<strong>Admissão:</strong> 15/06/2023'),
      'bloco "identificacao" com Admissão 15/06/2023',
    ),
  )

  // C2C-5c — sem fonte de admissão: nada inventado (traço, como salário-base
  // sem cadastro).
  const doc5c = montarDoc(dados(NATALY_LANCAMENTOS, 300000, null))
  out.push(
    check(
      'C2C-5c sem admissão cadastrada: campo impresso como traço (nada inventado)',
      doc5c.includes('<strong>Admissão:</strong> —'),
      'Admissão —',
    ),
  )

  // C2C-6 — resumo com os três totais.
  const doc6 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  out.push(
    check(
      'C2C-6 resumo: Total de vencimentos, Total de descontos, Valor líquido',
      doc6.includes('Total de vencimentos') &&
        doc6.includes('Total de descontos') &&
        doc6.includes('Valor líquido'),
      'três rótulos presentes',
    ),
  )

  // C2C-7 — valores em R$ padrão brasileiro.
  const doc7 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  out.push(
    check(
      'C2C-7 valores em R$ padrão brasileiro',
      doc7.includes(formatarCentavos(430435)) && formatarCentavos(430435).startsWith('R$'),
      'formato moeda pt-BR (' + formatarCentavos(430435) + ')',
    ),
  )

  // C2C-8 — rodapé: bloco de recibo centralizado, exatamente como o modelo da
  // planilha: frase do recibo, linha horizontal, NOME do colaborador sob a
  // linha e a data automática de emissão (DD/MM/AAAA).
  const doc8 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const temBloco =
    doc8.includes('Declaro ter recebido a importância líquida discriminada neste recibo.') &&
    doc8.includes('Assinatura do Funcionário - data 29/11/2026')
  const temLinha =
    doc8.includes('class="linha-assinatura"') &&
    doc8.includes('class="traco"') &&
    doc8.includes('class="nome-linha">Nataly</div>') &&
    doc8.includes('text-align: center')
  out.push(
    check(
      'C2C-8 rodapé: declaração + linha centralizada + nome do colaborador + data automática',
      temBloco && temLinha,
      'bloco do recibo: frase, traço, nome (Nataly) e data da emissão (29/11/2026), centralizado',
    ),
  )

  // C2C-8b — o rodapé antigo saiu de vez.
  const doc8b = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  out.push(
    check(
      'C2C-8b rodapé antigo "valores sujeitos à conferência" removido',
      !doc8b.includes('valores sujeitos à conferência'),
      'texto antigo ausente',
    ),
  )

  // C2C-9 — nenhum elemento administrativo.
  const doc9 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const proibidos9 = [
    'Salvar rascunho',
    'Gerenciar participantes',
    'Copiar lançamentos',
    'Adicionar',
    'Editar',
    'Excluir',
    'Descartar',
    'alterações não salvas',
    'mês anterior',
    'Salário não cadastrado',
    'duplicados',
    'natureza e valor repetidos',
    '<button',
    'Histórico de vigências',
    'Cadastrar salário',
    'Encerrar',
    'Competência do contracheque',
    'rascunho',
    'status',
  ]
  const achados9 = proibidos9.filter(function (p) {
    return doc9.includes(p)
  })
  out.push(
    check(
      'C2C-9 nenhum elemento administrativo no documento',
      achados9.length === 0,
      achados9.length === 0 ? 'nenhum termo administrativo' : 'encontrado: ' + achados9.join('; '),
    ),
  )

  // C2C-10b — sem data/hora no topo (a data de emissão só aparece no rodapé,
  // no bloco de recibo). "Emissão:" segue REMOVIDO do topo do corpo (pedido
  // do proprietário) — o texto "CONTRACHEQUE" voltou como título do
  // documento (C2C-17) e aqui só se confere que não voltou como linha de
  // emissão.
  const doc10b = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const corpo10b = doc10b.slice(doc10b.indexOf('<body>'))
  out.push(
    check(
      'C2C-10b sem data/hora nem "Emissão:" no topo do corpo',
      !corpo10b.includes('Emissão:') &&
        doc10b.includes('Assinatura do Funcionário - data 29/11/2026'),
      'corpo sem "Emissão:"; data só no rodapé do recibo',
    ),
  )

  // C2C-10 — sem declaração de pagamento/quitação ANTES do bloco de recibo
  // (palavras que agora são legítimas APENAS na declaração final).
  const doc10 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const indiceDeclaracao = doc10.indexOf('Declaro ter recebido')
  const antesDaDeclaracao = doc10.slice(0, indiceDeclaracao)
  const proibidos10 = ['quitad', 'pagamento recebido', 'recebido', 'pago em', 'liquidad']
  const achados10 = proibidos10.filter(function (p) {
    return antesDaDeclaracao.toLowerCase().includes(p)
  })
  out.push(
    check(
      'C2C-10 sem declaração de pagamento/quitação antes do bloco de recibo',
      achados10.length === 0,
      achados10.length === 0
        ? 'nenhuma declaração antes do recibo'
        : 'encontrado: ' + achados10.join('; '),
    ),
  )

  // C2C-11 — escape de HTML.
  const doc11 = montarDoc(
    dados(
      [
        {
          natureza_tipo: 'vencimento',
          natureza: '<b>Bônus</b>',
          descricao: 'Teste & <script>alert(1)</script>',
          valor: 100,
        },
      ],
      300000,
    ),
  )
  out.push(
    check(
      'C2C-11 escape de HTML (nome/natureza/descrição)',
      doc11.includes('&lt;SCRIPT&gt;') && !doc11.includes('<script>alert(1)'),
      'HTML escapado no corpo do documento',
    ),
  )

  // C2C-12 — sem demonstrativo salvo → bloqueio.
  out.push(
    check(
      'C2C-12 sem contracheque salvo → impressão bloqueada',
      !podeImprimir(null, false) && tipoBloqueioImpressao(null, false) === 'sem_demonstrativo',
      'sem demonstrativo salvo',
    ),
  )

  // C2C-13 — rascunho com alterações não salvas → bloqueio.
  out.push(
    check(
      'C2C-13 alterações não salvas → impressão bloqueada',
      !podeImprimir({ id: 'rascunho-qualquer' }, true) &&
        tipoBloqueioImpressao({ id: 'rascunho-qualquer' }, true) === 'alteracoes_nao_salvas',
      'alterações pendentes',
    ),
  )

  // C2C-14 — rascunho salvo → impressão permitida.
  out.push(
    check(
      'C2C-14 rascunho salvo → impressão permitida',
      podeImprimir({ id: 'rascunho-qualquer' }, false) &&
        tipoBloqueioImpressao({ id: 'rascunho-qualquer' }, false) === null,
      'sem pendências',
    ),
  )

  // C2C-15 — documento compacto (cabe em 1 página): tabelas com quebra
  // controlada e cabeçalho repetido por página quando houver mais de uma.
  const doc15 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  out.push(
    check(
      'C2C-15 quebra de página controlada (linhas inteiras, cabeçalho de tabela repetido)',
      doc15.includes('page-break-inside: avoid') && doc15.includes('display: table-header-group'),
      'CSS de página presente',
    ),
  )

  // C2C-16 — o <title> mantém "Contracheque - {competência}" (navegador);
  // a linha "Emissão:" segue removida do corpo inteiro; o título do
  // documento voltou ao topo do papel como <h1 class="main-title">
  // (cabeçalho restaurado — C2C-17), em DESTAQUE ÂMBAR. A cor âmbar fica no
  // CSS do <head>, por isso é conferida no documento INTEIRO.
  const doc16 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const corpo16 = doc16.slice(doc16.indexOf('<body>'))
  out.push(
    check(
      'C2C-16 <title> com competência; "Emissão:" removida do corpo; título âmbar no papel',
      doc16.includes('<title>Contracheque - Novembro/2026</title>') &&
        !doc16.includes('Emissão:') &&
        corpo16.includes('<h1 class="main-title">CONTRACHEQUE</h1>') &&
        doc16.includes('color: #C9922A'),
      '<title>Contracheque - Novembro/2026</title>; título âmbar no corpo',
    ),
  )

  // C2C-17 — CABEÇALHO ORIGINAL RESTAURADO (v0.0.1158): "ADVOCACIA
  // GASPAROTTO" / "CONTRACHEQUE" (destaque âmbar) / "DEMONSTRATIVO INTERNO"
  // (texto menor), sobre a linha decorativa âmbar. Textos fazem parte DO
  // DOCUMENTO e aparecem na impressão/PDF.
  const doc17 = montarDoc(dados(NATALY_LANCAMENTOS, 300000))
  const corpo17 = doc17.slice(doc17.indexOf('<body>'))
  const idxMarca = corpo17.indexOf('ADVOCACIA GASPAROTTO')
  const idxTitulo = corpo17.indexOf('CONTRACHEQUE')
  const idxSub = corpo17.indexOf('DEMONSTRATIVO INTERNO')
  const ordem17 = idxMarca >= 0 && idxMarca < idxTitulo && idxTitulo < idxSub
  out.push(
    check(
      'C2C-17 cabeçalho do documento restaurado: marca + CONTRACHEQUE âmbar + DEMONSTRATIVO INTERNO',
      corpo17.includes('<h1 class="main-title">CONTRACHEQUE</h1>') &&
        corpo17.includes('<div class="subtitulo">DEMONSTRATIVO INTERNO</div>') &&
        doc17.includes('color: #C9922A') &&
        ordem17,
      'marca, título âmbar (.main-title #C9922A) e subtítulo menor na ordem',
    ),
  )

  // ========================================================================
  // C4-F2c — ORDEM GRAVADA dos lançamentos no PDF (migration 0122)
  // ========================================================================
  // A impressão ordena as duas seções com ordenarLancamentos (lib
  // ccOrdemLancamentos — a MESMA da tela), a partir do mapa ordensGravadas
  // (id → posição 1..N DENTRO da seção). O salário-base segue fixo no topo
  // dos vencimentos; registro sem ordem = sequência original.

  // Lançamentos COM id (a ordem gravada casa tela↔PDF por id do registro).
  const LANC_COM_ID: LancamentoInput[] = NATALY_LANCAMENTOS.map(function (l, i) {
    return { ...l, id: 'lanc-' + String(i + 1) }
  })

  // C2C-18 — vencimentos REORDENADOS e salvos saem na ordem gravada.
  // NATALY_LANCAMENTOS tem Comissões antes de DSR; a ordem gravada inverte
  // (DSR=1, Comissões=2) — o PDF deve refletir a inversão.
  const calc18 = calcularDemonstrativo({ valor: 3000 }, LANC_COM_ID)
  const doc18 = montarDocComOrdem(
    LANC_COM_ID,
    calc18.salarioBaseCentavos,
    new Map([
      [calc18.vencimentos[0].id as string, 2], // Comissões
      [calc18.vencimentos[1].id as string, 1], // DSR
    ]),
  )
  const posComissao = doc18.indexOf('COMISSÕES</td>')
  const posDsr = doc18.indexOf('DSR</td>')
  out.push(
    check(
      'C2C-18 vencimentos na ordem GRAVADA (DSR antes de Comissões)',
      posDsr >= 0 && posComissao >= 0 && posDsr < posComissao,
      'índice DSR=' + String(posDsr) + ' < índice Comissões=' + String(posComissao),
    ),
  )

  // C2C-19 — descontos REORDENADOS e salvos saem na ordem gravada.
  // No rascunho a ordem é INSS, Empréstimo, Parcela, Empréstimo 08/10; a
  // gravada põe a última parcela em primeiro.
  const doc19 = montarDocComOrdem(
    LANC_COM_ID,
    calc18.salarioBaseCentavos,
    new Map(calc18.descontos.map((d, i) => [d.id as string, calc18.descontos.length - i])),
  )
  const idxParcela = doc19.indexOf('PARCELA IPHONE 02/21')
  const idxEmprestimo1 = doc19.indexOf('EMPRÉSTIMO DO TRABALHADOR')
  out.push(
    check(
      'C2C-19 descontos na ordem GRAVADA (parcela 08/10 antes das demais)',
      idxParcela >= 0 && idxEmprestimo1 >= 0 && idxParcela < idxEmprestimo1,
      'índice Parcela 08/10=' +
        String(idxParcela) +
        ' < índice Empréstimo=' +
        String(idxEmprestimo1),
    ),
  )

  // C2C-20 — salário-base CONTINUA como primeiro vencimento, mesmo com
  // ordens gravadas; vencimentos nunca se misturam com descontos.
  const doc20 = montarDocComOrdem(
    LANC_COM_ID,
    calc18.salarioBaseCentavos,
    new Map([
      [calc18.vencimentos[0].id as string, 2],
      [calc18.vencimentos[1].id as string, 1],
    ]),
  )
  const posBase = doc20.indexOf('SALÁRIO-BASE')
  const primeiroVenc = doc20.indexOf('Vencimentos')
  const primeiroDesc = doc20.indexOf('Descontos')
  const vencimentosEntre = doc20.slice(posBase, primeiroDesc)
  out.push(
    check(
      'C2C-20 salário-base primeiro; seções separadas (sem mistura)',
      posBase > primeiroVenc && posBase < primeiroDesc && vencimentosEntre.indexOf('INSS') === -1,
      'SALÁRIO-BASE após o título Vencimentos e antes da seção Descontos, sem desconto intercalado',
    ),
  )

  // C2C-21 — registro ANTIGO sem ordem definida: sequência original
  // (sem backfill) — sem mapa, o PDF sai exatamente como sempre saiu.
  const doc21 = montarDoc(dados(NATALY_LANCAMENTOS, calc18.salarioBaseCentavos))
  const posComissao21 = doc21.indexOf('COMISSÕES</td>')
  const posDsr21 = doc21.indexOf('DSR</td>')
  const descricoes21 = [
    'INSS</td>',
    'EMPRÉSTIMO DO TRABALHADOR',
    'PARCELA IPHONE 02/21',
    'EMPRÉSTIMO PARCELA 08/10',
  ]
  const idx21 = descricoes21.map(function (t) {
    return doc21.indexOf(t)
  })
  const crescente21 = idx21.every(function (v, i) {
    return i === 0 || v > idx21[i - 1]
  })
  out.push(
    check(
      'C2C-21 sem ordem gravada: sequência ORIGINAL (Comissões antes de DSR; descontos na ordem de criação)',
      posComissao21 >= 0 && posDsr21 > posComissao21 && crescente21,
      'vencimentos e descontos na sequência de criação, como sempre',
    ),
  )

  // C2C-22 — ordem gravada NÃO muda valores, descrições nem totalizações:
  // totais idênticos aos do mesmo demonstrativo sem ordem.
  const doc22 = montarDocComOrdem(
    NATALY_LANCAMENTOS,
    calc18.salarioBaseCentavos,
    new Map([
      [calc18.vencimentos[0].id as string, 2],
      [calc18.vencimentos[1].id as string, 1],
    ]),
  )
  out.push(
    check(
      'C2C-22 totais e valores idênticos com ordem gravada',
      doc22.includes(formatarCentavos(calc18.totalVencimentosCentavos)) &&
        doc22.includes(formatarCentavos(calc18.totalDescontosCentavos)) &&
        doc22.includes(formatarCentavos(calc18.liquidoCentavos)) &&
        doc22.split('SALÁRIO-BASE').length - 1 === 1,
      'venc=' +
        formatarCentavos(calc18.totalVencimentosCentavos) +
        ', desc=' +
        formatarCentavos(calc18.totalDescontosCentavos) +
        ', líquido=' +
        formatarCentavos(calc18.liquidoCentavos),
    ),
  )

  // C2C-23 — id FORA do mapa (lançamento sem ordem gravada para ele): fica
  // DEPOIS dos posicionados, sem quebrar a seção.
  const calc23 = calcularDemonstrativo({ valor: 3000 }, LANC_COM_ID)
  const doc23 = montarDocComOrdem(
    LANC_COM_ID,
    calc23.salarioBaseCentavos,
    new Map([
      [calc23.vencimentos[1].id as string, 1], // só DSR posicionado
    ]),
  )
  const posDsr23 = doc23.indexOf('DSR</td>')
  const posComissao23 = doc23.indexOf('COMISSÕES</td>')
  out.push(
    check(
      'C2C-23 lançamento sem ordem no mapa fica depois do posicionado',
      posDsr23 >= 0 && posComissao23 >= 0 && posDsr23 < posComissao23,
      'DSR (ordem 1) antes de Comissões (sem posição)',
    ),
  )

  // ========================================================================
  // DESCONTO INFORMATIVO R$ 0,00 no PDF (build atual)
  // ========================================================================

  // C2C-24 — desconto zerado é impresso como linha "0,00" com natureza e
  // descrição, e NÃO altera os totais nem o líquido do resumo.
  {
    const LANC_COM_ZERO: LancamentoInput[] = [
      ...NATALY_LANCAMENTOS,
      {
        natureza_tipo: 'desconto',
        natureza: 'Desconto informativo',
        descricao: 'Linha apenas informativa',
        valor: 0,
      },
    ]
    const calcZero = calcularDemonstrativo({ valor: 3000 }, LANC_COM_ZERO)
    const doc24 = montarDoc(dados(LANC_COM_ZERO, calcZero.salarioBaseCentavos))
    const fmtZero = formatarCentavos(0)
    const linhasZero = doc24.split(fmtZero).length - 1
    out.push(
      check(
        'C2C-24 desconto R$ 0,00 impresso com natureza/descrição e sem alterar totais',
        doc24.includes('DESCONTO INFORMATIVO') &&
          doc24.includes('LINHA APENAS INFORMATIVA') &&
          linhasZero === 1 &&
          calcZero.totalDescontosCentavos === 181278 &&
          calcZero.liquidoCentavos === 249157,
        'linha "0,00" presente (' +
          linhasZero +
          '×); desc=' +
          formatarCentavos(calcZero.totalDescontosCentavos) +
          '; líquido=' +
          formatarCentavos(calcZero.liquidoCentavos),
      ),
    )
  }

  // ========================================================================
  // DESCRIÇÃO DO SALÁRIO-BASE NO PDF (C4-E3, build atual) — 4 casos. A
  // cadeia é a MESMA da tela: campos brutos do banco → normalizarSalarioSnapshot
  // → descricaoSalarioBaseImpressao → montador (que converte para CAIXA ALTA).
  // ========================================================================

  // C2C-25 — proporcional COM referência manual: descrição dos parâmetros
  // salvos, em CAIXA ALTA, na linha do salário-base.
  {
    const snap25 = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 15,
      sal_divisor: 30,
      salario_base: 1500,
      sal_referencia_manual: 3000,
    })
    const desc25 = descricaoSalarioBaseImpressao(snap25)
    const doc25 = montarDoc(dados(NATALY_LANCAMENTOS, calc1.salarioBaseCentavos, null, desc25))
    out.push(
      check(
        'C2C-25 proporcional com referência manual: descrição dos parâmetros salvos em caixa alta',
        doc25.includes('PROPORCIONAL SOBRE A REFERÊNCIA INFORMADA (15 DIAS ÷ 30)'),
        desc25 === null
          ? 'descrição nula (inesperado)'
          : 'impresso: ' + desc25.toLocaleUpperCase('pt-BR'),
      ),
    )
  }

  // C2C-26 — proporcional SEM referência manual: descrição dos dias
  // proporcionais, em CAIXA ALTA.
  {
    const snap26 = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 20,
      sal_divisor: 30,
      salario_base: 2000,
      sal_referencia_manual: null,
    })
    const desc26 = descricaoSalarioBaseImpressao(snap26)
    const doc26 = montarDoc(dados(NATALY_LANCAMENTOS, calc1.salarioBaseCentavos, null, desc26))
    out.push(
      check(
        'C2C-26 proporcional sem referência manual: descrição dos dias proporcionais em caixa alta',
        doc26.includes('PROPORCIONAL (20 DIAS ÷ 30)'),
        desc26 === null ? 'descrição nula (inesperado)' : 'impresso: ' + desc26,
      ),
    )
  }

  // C2C-27 — integral COM ajuste de referência: descrição da referência
  // informada, em CAIXA ALTA.
  {
    const snap27 = normalizarSalarioSnapshot({
      sal_modalidade: 'integral',
      salario_base: 3000,
      sal_referencia_manual: 1621,
    })
    const desc27 = descricaoSalarioBaseImpressao(snap27)
    const doc27 = montarDoc(dados(NATALY_LANCAMENTOS, calc1.salarioBaseCentavos, null, desc27))
    out.push(
      check(
        'C2C-27 integral com ajuste: descrição da referência informada em caixa alta',
        doc27.includes('SALÁRIO DE REFERÊNCIA INFORMADO'),
        desc27 === null ? 'descrição nula (inesperado)' : 'impresso: ' + desc27,
      ),
    )
  }

  // C2C-28 — integral SEM ajuste: descrição nula → linha do salário-base
  // impressa exatamente como antes, SEM texto adicional.
  {
    const snap28 = normalizarSalarioSnapshot({ salario_base: 3000 })
    const desc28 = descricaoSalarioBaseImpressao(snap28)
    const doc28 = montarDoc(dados(NATALY_LANCAMENTOS, calc1.salarioBaseCentavos, null, desc28))
    out.push(
      check(
        'C2C-28 integral sem ajuste: descrição nula mantém a apresentação atual',
        desc28 === null &&
          doc28.includes('<td>SALÁRIO-BASE</td><td></td>') &&
          !doc28.includes('PROPORCIONAL') &&
          !doc28.includes('SALÁRIO DE REFERÊNCIA'),
        'descrição nula; linha do salário-base sem texto adicional',
      ),
    )
  }

  return out
}

/** C4-F2c: como montarDoc, acrescentando o mapa de ordens GRAVADAS. */
function montarDocComOrdem(
  lancamentos: LancamentoInput[],
  salarioBaseCentavos: number | null,
  ordens: Map<string, number>,
): string {
  const d = dados(lancamentos, salarioBaseCentavos)
  return montarDocumentoContrachequeHtml({
    colaboradorNome: d.colaboradorNome,
    mes: d.mes,
    ano: d.ano,
    dataEmissao: d.dataEmissao,
    salarioBaseCentavos: d.salarioBaseCentavos,
    admissao: d.admissao,
    demonstrativo: d.demonstrativo,
    ordensGravadas: ordens,
  })
}
