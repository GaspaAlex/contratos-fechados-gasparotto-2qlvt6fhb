/**
 * IMPRESSÃO / PDF — CONTRACHEQUE MENSAL (Build C2-C)
 * ========================================================================
 * Mecanismo idêntico ao de impressaoComissoes.ts / print-report.ts, já
 * validado nas abas Protocolo, Contratos Fechados, Comissões, RPV e
 * Perícias: nova janela com document.write + window.print() automático,
 * A4 retrato, margens adequadas, identidade visual do escritório.
 *
 * EXCLUSIVAMENTE APRESENTACIONAL: recebe os dados JÁ carregados do
 * demonstrativo SALVO (contracheque + lançamentos do serviço
 * ccContracheques) e o cálculo corrente da tela (calcularDemonstrativo) —
 * NENHUM valor é recalculado aqui e NADA é gravado no banco: imprimir não
 * altera o status do contracheque nem toca em qualquer coleção.
 *
 * C4-E3 — descrição do SALÁRIO-BASE proporcional/referência no PDF:
 *   • a descrição vem pronta em `descricaoSalarioBase` — gerada APENAS dos
 *     parâmetros GRAVADOS no snapshot (descricaoSalarioBaseImpressao,
 *     ccSalarioReferenciaUI.ts) —
 *     impressa na coluna Descrição da linha SALÁRIO-BASE em CAIXA ALTA
 *     (padrão das demais linhas, conversão pt-BR). null/vazio = apresentação
 *     atual (integral sem ajuste manual: célula de descrição vazia).
 *
 * C4-F2c — ORDEM GRAVADA dos lançamentos (migration 0122) no PDF:
 *   • `ordensGravadas` (id → posição 1..N DENTRO da seção) chega da TELA
 *     a partir do estado GRAVADO no banco (`banco`, nunca do rascunho de
 *     tela); as duas seções são ordenadas pela MESMA função da lib
 *     ccOrdemLancamentos (ordenarLancamentos) que a carga/ordenação da tela
 *     usa — nenhuma lógica de ordenação independente. Vencimentos e
 *     descontos continuam em tabelas separadas (nunca se misturam) e o
 *     salário-base segue fixo no TOPO dos vencimentos. Sem mapa / lançamento
 *     sem ordem gravada (registro antigo pré-0122) = sequência original,
 *     exatamente como sempre imprimiu (sem backfill).
 *
 * Duas funções:
 *   • podeImprimir / tipoBloqueioImpressao — regra de bloqueio (pura):
 *     só imprime com demonstrativo SALVO e sem alterações não salvas.
 *   • montarDocumentoContrachequeHtml — montador PURO do documento HTML
 *     (usado também pelos cenários do prebuild).
 *   • imprimirContracheque — abre a janela e imprime (único efeito colateral).
 *
 * Impresso somente o essencial: cabeçalho institucional, identificação
 * (colaborador, competência, emissão), vencimentos, descontos, resumo com
 * o líquido em destaque e rodapé discreto. Sem menus, botões, histórico
 * salarial, seletor de competência ou textos técnicos.
 */
import {
  formatarCentavos,
  type DemonstrativoCalculado,
  type LancamentoInput,
  rotuloNatureza,
} from '@/lib/ccContracheque'
import { ordenarLancamentos } from '@/lib/ccOrdemLancamentos'

/** Motivo do bloqueio da impressão (estado da tela). */
export type BloqueioImpressao = 'sem_demonstrativo' | 'alteracoes_nao_salvas'

/**
 * Regra PURA de bloqueio: a impressão usa os valores do demonstrativo SALVO.
 *   • sem demonstrativo salvo → bloqueia;
 *   • com alterações não salvas (a mesma sinalização do aviso da tela) →
 *     bloqueia, orientando salvar ou descartar antes de imprimir.
 */
export function tipoBloqueioImpressao(
  contrachequeSalvo: { id: string } | null,
  temAlteracoesNaoSalvas: boolean,
): BloqueioImpressao | null {
  if (!contrachequeSalvo) return 'sem_demonstrativo'
  if (temAlteracoesNaoSalvas) return 'alteracoes_nao_salvas'
  return null
}

/** Atalho booleano da mesma regra (true = pode imprimir). */
export function podeImprimir(
  contrachequeSalvo: { id: string } | null,
  temAlteracoesNaoSalvas: boolean,
): boolean {
  return tipoBloqueioImpressao(contrachequeSalvo, temAlteracoesNaoSalvas) === null
}

/** Texto do aviso exibido quando a impressão é bloqueada. */
export function mensagemBloqueioImpressao(bloqueio: BloqueioImpressao): string {
  if (bloqueio === 'sem_demonstrativo') {
    return 'Não há contracheque salvo para esta competência. Salve o rascunho antes de imprimir.'
  }
  return 'Existem alterações não salvas no contracheque. Salve ou descarte as alterações antes de imprimir — a impressão usa os valores do demonstrativo salvo.'
}

function esc(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

/** Caixa ALTA preservando acentos e caracteres especiais (pt-BR) — apenas
 * APRESENTACIONAL: registros antigos em minúsculas continuam como estão no
 * banco; a conversão acontece só na montagem do documento. */
const caixaAlta = (texto: string): string => texto.toLocaleUpperCase('pt-BR')

/** Linha da tabela de vencimentos/descontos (Descrição só quando informada). */
function linhaLancamento(natureza: string, descricao: string, valorCentavos: number): string {
  const descCell =
    descricao && descricao.trim() !== '' ? `<td>${esc(caixaAlta(descricao))}</td>` : '<td></td>'
  return `<tr><td>${esc(caixaAlta(rotuloNatureza(natureza)))}</td>${descCell}<td class="valor">${esc(formatarCentavos(valorCentavos))}</td></tr>`
}

function tabelaRubricas(titulo: string, linhas: string[]): string {
  const corpo =
    linhas.length === 0
      ? '<tr><td colspan="3" class="vazio">Nenhum lançamento.</td></tr>'
      : linhas.join('\n')
  return `
  <div class="section-title">${esc(titulo)}</div>
  <table>
    <thead>
      <tr>
        <th style="text-align: left;">Natureza</th>
        <th style="text-align: left;">Descrição</th>
        <th style="text-align: right; width: 130px;">Valor</th>
      </tr>
    </thead>
    <tbody>
      ${corpo}
    </tbody>
  </table>`
}

/** Campos que a impressão usa — todos já calculados/carregados pela tela. */
export interface DadosImpressaoContracheque {
  /** Nome do colaborador (do demonstrativo salvo). */
  colaboradorNome: string
  /** Competência (mês 1–12 / ano). */
  mes: number
  ano: number
  /** Data de emissão (impressa como DD/MM/AAAA). */
  dataEmissao: Date
  /** Salário-base em centavos (null = não cadastrado — impresso como "—"). */
  salarioBaseCentavos: number | null
  /** C4-E3: descrição do SALÁRIO-BASE (gerada dos parâmetros GRAVADOS do
   * snapshot — descricaoSalarioBaseImpressao). null/vazio = sem descrição
   * (apresentação atual do salário integral sem ajuste manual). */
  descricaoSalarioBase?: string | null
  /** Data de admissão do colaborador (null = sem fonte cadastrada — impressa
   * como "—"; nada é inventado, nada é presumido). */
  admissao?: string | null
  /** Cálculo corrente do demonstrativo (MESMO objeto da tela). */
  demonstrativo: DemonstrativoCalculado
  /** C4-F2c: ordem GRAVADA no banco (campo `ordem`, migration 0122) —
   * id do lançamento → posição 1..N DENTRO da sua seção. A impressão usa
   * SOMENTE esta ordem (nunca uma reorganização em tela não salva). Sem
   * mapa / id fora do mapa (registro antigo pré-0122) = sequência original. */
  ordensGravadas?: Map<string, number>
}

/**
 * Montador PURO do documento HTML do contracheque (sem banco, sem janela).
 * Usado por imprimirContracheque e pelos cenários do prebuild.
 */
export function montarDocumentoContrachequeHtml(d: DadosImpressaoContracheque): string {
  const descricaoSalarioBase = (d.descricaoSalarioBase ?? '').trim()
  // Competência chega no formato 1–12 (selMes usa getMonth()+1) — por isso o
  // ajuste de índice para o array 0-based.
  // C4-F2c: cada lançamento recebe a ordem GRAVADA do seu id (quando existir)
  // e a seção é ordenada pela lib ccOrdemLancamentos — a MESMA função da tela.
  // Lançamento sem ordem (registro antigo) fica na sequência original (a sort
  // é estável); vencimentos e descontos são ordenados SEPARADAMENTE.
  const ordemDe = (id: string | undefined): number | undefined =>
    id && d.ordensGravadas ? d.ordensGravadas.get(id) : undefined
  const vencimentosEmOrdem = ordenarLancamentos(
    d.demonstrativo.vencimentos.map((v) => ({ ...v, ordem: ordemDe(v.id) })),
  )
  const descontosEmOrdem = ordenarLancamentos(
    d.demonstrativo.descontos.map((c) => ({ ...c, ordem: ordemDe(c.id) })),
  )
  const nomeMes = MESES[d.mes - 1] || String(d.mes)
  const competencia = `${nomeMes}/${d.ano}`
  // Formatação manual DD/MM/AAAA: determinística (sem depender de ICU do
  // ambiente — navegadores e Node produzem o mesmo resultado).
  const emissao = [
    String(d.dataEmissao.getDate()).padStart(2, '0'),
    String(d.dataEmissao.getMonth() + 1).padStart(2, '0'),
    String(d.dataEmissao.getFullYear()),
  ].join('/')

  // Vencimentos: salário-base PRIMEIRO, UMA única vez, depois os lançamentos.
  // C4-E3: a descrição do SALÁRIO-BASE vem pronta (parâmetros gravados) e a
  // impressão apenas a converte para CAIXA ALTA, como nas demais linhas.
  const linhasVenc: string[] = []
  if (d.salarioBaseCentavos === null) {
    linhasVenc.push(
      '<tr><td>Salário-base</td><td>Não cadastrado nesta competência</td><td class="valor">—</td></tr>',
    )
  } else {
    linhasVenc.push(linhaLancamento('Salário-base', descricaoSalarioBase, d.salarioBaseCentavos))
  }
  // C4-F2c: vencimentos na ORDEM GRAVADA — o salário-base já foi empurrado
  // acima (sempre o primeiro vencimento, lançamento nenhum o desloca).
  for (const v of vencimentosEmOrdem) {
    linhasVenc.push(linhaLancamento(v.natureza, v.descricao, v.valorCentavos))
  }

  const linhasDesc = descontosEmOrdem.map((c) =>
    linhaLancamento(c.natureza, c.descricao, c.valorCentavos),
  )
  // Título da janela/aba de impressão: "Contracheque — COMPETÊNCIA", só no
  // <title> (o texto NÃO aparece no corpo da folha). O cabeçalho/rodapé
  // automáticos do navegador (data/hora e título/URL no papel) são próprios
  // do navegador e não são reconstruídos nem driblados.
  const TITULO_DOCUMENTO = `Contracheque - ${competencia}`

  const html = `<!DOCTYPE html>
 <html lang="pt-BR">
 <head>
  <meta charset="UTF-8">
  <title>${TITULO_DOCUMENTO}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 1.6cm 1.4cm 1.4cm 1.4cm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      margin: 0;
      padding: 16px;
      color: #1f2937;
      background-color: #ffffff;
      font-size: 11px;
      line-height: 1.45;
    }

    .header-container {
      border-bottom: 2px solid #C9922A;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }

    .brand-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #78716c;
      margin: 0 0 2px 0;
    }

    .main-title {
      font-size: 20px;
      font-weight: 800;
      color: #C9922A;
      margin: 0;
      letter-spacing: -0.01em;
      text-transform: uppercase;
    }

    .subtitulo {
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #6b7280;
      margin-top: 3px;
    }

    .identificacao {
      background-color: #FAF8F2;
      border: 1px solid #E8DFCE;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 11px;
      color: #4b5563;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }

    .identificacao strong {
      color: #1f2937;
    }

    .section-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #374151;
      margin: 14px 0 6px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #E5E1D8;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      margin-top: 2px;
    }

    th {
      background-color: #F6F3EB !important;
      color: #374151;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.03em;
      border: 1px solid #E5E1D8;
      padding: 6px 8px;
      text-align: left;
    }

    td {
      border: 1px solid #E5E7EB;
      padding: 5px 8px;
      vertical-align: middle;
    }

    td.valor { text-align: right; font-variant-numeric: tabular-nums; }
    td.vazio { text-align: center; padding: 12px; color: #666; font-style: italic; }

    tr:nth-child(even) td { background-color: #FAFAFA !important; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }

    .resumo {
      margin-top: 16px;
      border: 1px solid #E5E1D8;
      border-radius: 6px;
      overflow: hidden;
    }

    .resumo table { margin-top: 0; }

    .resumo td {
      border: none;
      border-bottom: 1px solid #EFEAE0;
      padding: 7px 10px;
    }

    .resumo tr:last-child td { border-bottom: none; }

    .resumo .rotulo {
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.04em;
      color: #4b5563;
      font-weight: 700;
    }

    .resumo .valor-cell {
      text-align: right;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .resumo .liquido td {
      background-color: #F6F3EB !important;
      border-top: 2px solid #C9922A;
      font-size: 12.5px;
      padding: 10px;
    }

    .resumo .liquido .rotulo { color: #1f2937; font-size: 10.5px; }
    .resumo .liquido .valor-cell { color: #1f2937; font-weight: 800; }

    .declaracao-recebimento {
      margin-top: 24px;
      font-size: 10.5px;
      color: #1f2937;
      line-height: 1.6;
      text-align: center;
    }

    .linha-assinatura {
      margin-top: 36px;
      text-align: center;
    }

    .linha-assinatura .traco {
      border-top: 1px solid #374151;
      width: 340px;
      margin: 0 auto;
    }

    .linha-assinatura .nome-linha {
      margin-top: 5px;
      font-size: 11px;
      font-weight: 700;
      color: #1f2937;
      text-align: center;
      letter-spacing: 0.02em;
    }

    .linha-assinatura .assinatura-data {
      margin-top: 2px;
      font-size: 9.5px;
      color: #6b7280;
      text-align: center;
    }

    @media print {
      body { margin: 0; padding: 0; }
    }
  </style>
</head>
<body>
 <div class="header-container">
 <div class="brand-title">ADVOCACIA GASPAROTTO</div>
 <h1 class="main-title">CONTRACHEQUE</h1>
 <div class="subtitulo">DEMONSTRATIVO INTERNO</div>
</div>

  <div class="identificacao">
    <div><strong>Colaborador:</strong> ${esc(d.colaboradorNome)}</div>
    <div><strong>Admissão:</strong> ${d.admissao && d.admissao.trim() !== '' ? esc(d.admissao.trim()) : '—'}</div>
    <div><strong>Competência:</strong> ${esc(competencia)}</div>
  </div>

  ${tabelaRubricas('Vencimentos', linhasVenc)}

  ${tabelaRubricas('Descontos', linhasDesc)}

  <div class="resumo">
    <table>
      <tbody>
        <tr>
          <td class="rotulo">Total de vencimentos</td>
          <td class="valor-cell">${esc(formatarCentavos(d.demonstrativo.totalVencimentosCentavos))}</td>
        </tr>
        <tr>
          <td class="rotulo">Total de descontos</td>
          <td class="valor-cell">${esc(formatarCentavos(d.demonstrativo.totalDescontosCentavos))}</td>
        </tr>
        <tr class="liquido">
          <td class="rotulo">Valor líquido</td>
          <td class="valor-cell">${esc(formatarCentavos(d.demonstrativo.liquidoCentavos))}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="declaracao-recebimento">
   Declaro ter recebido a importância líquida discriminada neste recibo.
 </div>

 <div class="linha-assinatura">
   <div class="traco"></div>
   <div class="nome-linha">${esc(d.colaboradorNome)}</div>
   <div class="assinatura-data">Assinatura do Funcionário - data ${esc(emissao)}</div>
 </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 250);
    };
  </script>
</body>
</html>`

  return html
}

/**
 * Abre a janela de impressão do navegador (impressora ou "Salvar como PDF")
 * com o CONTRACHEQUE do colaborador/competência. APRESENTACIONAL: nada é
 * gravado, nada é recalculado, o status do contracheque não muda.
 */
export function imprimirContracheque(d: DadosImpressaoContracheque): void {
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    throw new Error(
      'Não foi possível abrir a janela de impressão. Verifique se os pop-ups estão bloqueados.',
    )
  }
  const html = montarDocumentoContrachequeHtml(d)
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}
