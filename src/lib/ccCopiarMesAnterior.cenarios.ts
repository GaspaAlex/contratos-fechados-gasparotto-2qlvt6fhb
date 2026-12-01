/**
 * CENÁRIOS — C2-B: COPIAR LANÇAMENTOS DO MÊS ANTERIOR (em memória)
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs).
 * Nada toca o banco — exercita src/lib/ccCopiarMesAnterior.ts com lançamentos
 * em memória no MESMO formato devolvido pelo serviço ccContracheques.
 *
 *   C2B-1  competência anterior simples (nov/2026 → out/2026)
 *   C2B-2  virada de ano (jan/2027 → dez/2026)
 *   C2B-3  filtro: só manuais — salário-base e origem comissao/dsr_comissao fora
 *   C2B-4  cópia out→nov/2026 dos 5 lançamentos do cenário Nataly
 *   C2B-5  seleção individual: só os marcados entram
 *   C2B-6  nenhum item selecionado → nada copiado, nada pulado
 *   C2B-7  origem inexistente → lista vazia (a UI avisa; a lib não copia nada)
 *   C2B-8  duplicidade: item idêntico (tipo+natureza+descrição+valor) é pulado
 *   C2B-9  contracheque de origem intocado (cópia não muta a lista de origem)
 *   C2B-10 edição dos itens copiados após a cópia (recalcula totais)
 *   C2B-11 salvamento e recuperação sem duplicar (planejarSyncLancamentos)
 *   C2B-12 totais corretos após cópia (vencimentos/descontos/líquido)
 *   C2B-13 parcela copiada LITERAL ("01/21" não vira "02/21")
 *   C2B-14 item repetido na mesma seleção entra uma vez
 *   (C4-F2d) C2B-15..21: ordem gravada na origem, seleção parcial, destino
 *   ocupado, registros antigos, salvar+reabrir e cópia em memória
 *
 * As coleções NÃO são tocadas (prévia e produção compartilham o banco);
 * nenhum registro fictício é gravado.
 */
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  competenciaAnterior,
  lancamentosManuaisOrigem,
  mensagemPulados,
  planejarCopia,
  type LancamentoOrigem,
} from '@/lib/ccCopiarMesAnterior'
import {
  calcularDemonstrativo,
  planejarSyncLancamentos,
  type LancamentoInput,
} from '@/lib/ccContracheque'
import {
  copiadosEmOrdem,
  ordenarLancamentos,
  planejarOrdensGravacao,
} from '@/lib/ccOrdemLancamentos'

/** Cenário de conferência: lançamentos manuais de Nataly em out/2026. */
const NATALY_OUT: LancamentoOrigem[] = [
  {
    id: 'l1',
    natureza_tipo: 'vencimento',
    natureza: 'Comissão',
    descricao: 'Comissões',
    valor: 880,
  },
  {
    id: 'l2',
    natureza_tipo: 'vencimento',
    natureza: 'DSR',
    descricao: 'DSR sobre comissões',
    valor: 169.23,
  },
  { id: 'l3', natureza_tipo: 'desconto', natureza: 'INSS', descricao: 'INSS', valor: 374.49 },
  {
    id: 'l4',
    natureza_tipo: 'desconto',
    natureza: 'Empréstimo',
    descricao: 'Empréstimo do trabalhador',
    valor: 788.02,
  },
  {
    id: 'l5',
    natureza_tipo: 'desconto',
    natureza: 'Parcela',
    descricao: 'Parcela iPhone',
    valor: 174.55,
  },
]

export function runCenariosCopiarMesAnterior(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // C2B-1 — competência anterior simples.
  {
    const ant = competenciaAnterior(11, 2026)
    push(
      'C2B-1 competência anterior de nov/2026 = out/2026',
      `${ant.mes}/${ant.ano}`,
      ant.mes === 10 && ant.ano === 2026,
    )
  }

  // C2B-2 — virada de ano.
  {
    const ant = competenciaAnterior(1, 2027)
    push(
      'C2B-2 virada de ano: anterior de jan/2027 = dez/2026',
      `${ant.mes}/${ant.ano}`,
      ant.mes === 12 && ant.ano === 2026,
    )
  }

  // C2B-3 — filtro de manuais: salário-base e rubricas automáticas fora.
  {
    const lista = lancamentosManuaisOrigem([
      {
        id: 'a',
        natureza_tipo: 'vencimento',
        natureza: 'Salário-base',
        descricao: 'Salário-base',
        valor: 1800,
        origem: 'manual',
      },
      {
        id: 'b',
        natureza_tipo: 'vencimento',
        natureza: 'Comissão',
        descricao: 'Comissão calculada',
        valor: 500,
        origem: 'comissao',
      },
      {
        id: 'c',
        natureza_tipo: 'vencimento',
        natureza: 'DSR',
        descricao: 'DSR calculado',
        valor: 96.15,
        origem: 'dsr_comissao',
      },
      {
        id: 'd',
        natureza_tipo: 'desconto',
        natureza: 'INSS',
        descricao: 'INSS manual',
        valor: 100,
      },
    ])
    push(
      'C2B-3 filtro: só lançamentos manuais (sem salário-base, sem comissao/dsr_comissao)',
      `${lista.length} itens (esperado 1)`,
      lista.length === 1 && lista[0].descricao === 'INSS manual',
    )
  }

  // C2B-4 — cópia out→nov/2026 dos 5 lançamentos de Nataly, todos selecionados.
  {
    const itens = lancamentosManuaisOrigem(NATALY_OUT)
    const res = planejarCopia(itens, [])
    const somaOk =
      itens.reduce((s, i) => s + i.valorCentavos, 0) === 88000 + 16923 + 37449 + 78802 + 17455
    push(
      'C2B-4 cópia out→nov/2026 traz os 5 lançamentos de Nataly',
      `${res.copiados.length} copiados, ${res.pulados.length} pulados, soma ${somaOk ? 'exata' : 'ERRADA'}`,
      res.copiados.length === 5 && res.pulados.length === 0 && somaOk,
    )
  }

  // C2B-5 — seleção individual: só os marcados entram.
  {
    const itens = lancamentosManuaisOrigem(NATALY_OUT)
    const marcados = itens.filter((i) => i.id === 'l1' || i.id === 'l3')
    const res = planejarCopia(marcados, [])
    push(
      'C2B-5 seleção individual: só Comissões e INSS entram',
      `${res.copiados.length} copiados (${res.copiados.map((c) => c.natureza).join(', ')})`,
      res.copiados.length === 2 && res.copiados.every((c) => c.id === 'l1' || c.id === 'l3'),
    )
  }

  // C2B-6 — nenhum item selecionado.
  {
    const res = planejarCopia([], [])
    push(
      'C2B-6 nenhum item selecionado → nada copiado e nada pulado',
      `${res.copiados.length} copiados, ${res.pulados.length} pulados`,
      res.copiados.length === 0 && res.pulados.length === 0,
    )
  }

  // C2B-7 — origem inexistente (nenhum lançamento no mês anterior).
  {
    const itens = lancamentosManuaisOrigem([])
    push(
      'C2B-7 origem inexistente → lista vazia (UI avisa, nada a copiar)',
      `${itens.length} itens`,
      itens.length === 0,
    )
  }

  // C2B-8 — duplicidade: item idêntico no destino é pulado.
  {
    const itens = lancamentosManuaisOrigem(NATALY_OUT)
    const destino = lancamentosManuaisOrigem([
      { id: 'd1', natureza_tipo: 'desconto', natureza: 'INSS', descricao: 'INSS', valor: 374.49 },
    ])
    const res = planejarCopia(itens, destino)
    push(
      'C2B-8 duplicidade: INSS 374,49 idêntico no destino é pulado; demais 4 copiados',
      `${res.copiados.length} copiados, pulado: ${mensagemPulados(res.pulados)}`,
      res.copiados.length === 4 && res.pulados.length === 1 && res.pulados[0].id === 'l3',
    )
  }

  // C2B-9 — contracheque de origem intocado (cópia não muta a origem).
  {
    const origem = lancamentosManuaisOrigem(NATALY_OUT)
    const instantaneo = JSON.stringify(origem)
    planejarCopia(origem, [])
    planejarCopia(origem, [])
    push(
      'C2B-9 origem intocado: cópia não altera os lançamentos de outubro',
      JSON.stringify(origem) === instantaneo
        ? 'lista idêntica após 2 cópias'
        : 'MUDOU (não deveria!)',
      JSON.stringify(origem) === instantaneo,
    )
  }

  // C2B-10 — edição de um item copiado após a cópia (totais recalculam).
  {
    const res = planejarCopia(lancamentosManuaisOrigem(NATALY_OUT), [])
    const linhas = res.copiados.map((c) => ({ ...c, id: null as string | null }))
    linhas[0] = { ...linhas[0], valorCentavos: 100000 } // Comissões editada p/ 1.000,00
    const calc = calcularDemonstrativo({ valor: 1800 }, linhas.map(toLancamentoInput))
    push(
      'C2B-10 edição pós-cópia: Comissões 880→1.000,00 recalcula vencimentos',
      `vencimentos ${(calc.totalVencimentosCentavos / 100).toLocaleString('pt-BR')}`,
      calc.totalVencimentosCentavos === 180000 + 100000 + 16923,
    )
  }

  // C2B-11 — salvamento e recuperação sem duplicar (plano de sincronização).
  {
    const res = planejarCopia(lancamentosManuaisOrigem(NATALY_OUT), [])
    const linhasTela = res.copiados.map((c) => ({ ...c, id: null as string | null }))
    const banco: LancamentoInput[] = []
    const plano1 = planejarSyncLancamentos(linhasTela.map(toLancamentoInput), banco)
    // Simula o banco após o 1º salvar: ids fictícios para as linhas criadas.
    const bancoAposSalvar = linhasTela.map((l, i) => ({ ...toLancamentoInput(l), id: `novo-${i}` }))
    const plano2 = planejarSyncLancamentos(bancoAposSalvar, bancoAposSalvar)
    push(
      'C2B-11 salvar cria 5 linhas novas; salvar de novo sem mudança não duplica',
      `plano1: ${plano1.criar.length} criar/${plano1.atualizar.length} atualizar/${plano1.excluir.length} excluir; plano2 idem`,
      plano1.criar.length === 5 &&
        plano1.atualizar.length === 0 &&
        plano1.excluir.length === 0 &&
        plano2.criar.length === 0 &&
        plano2.atualizar.length === 0 &&
        plano2.excluir.length === 0,
    )
  }

  // C2B-12 — totais corretos após cópia completa (cenário de conferência).
  {
    const res = planejarCopia(lancamentosManuaisOrigem(NATALY_OUT), [])
    const calc = calcularDemonstrativo({ valor: 1800 }, res.copiados.map(toLancamentoInput))
    const vencOk = calc.totalVencimentosCentavos === 180000 + 88000 + 16923
    const descOk = calc.totalDescontosCentavos === 37449 + 78802 + 17455
    const liquidoEsperado = 180000 + 88000 + 16923 - (37449 + 78802 + 17455)
    push(
      'C2B-12 totais pós-cópia (salário 1.800 + copiados): venc. 2.849,23 / desc. 1.337,06 / líquido 1.512,17',
      `venc ${(calc.totalVencimentosCentavos / 100).toLocaleString('pt-BR')} · desc ${(calc.totalDescontosCentavos / 100).toLocaleString('pt-BR')} · liq ${(calc.liquidoCentavos / 100).toLocaleString('pt-BR')}`,
      vencOk && descOk && calc.liquidoCentavos === liquidoEsperado,
    )
  }

  // C2B-13 — parcela copiada LITERAL ("01/21" permanece "01/21").
  {
    const origem: LancamentoOrigem[] = [
      {
        id: 'p1',
        natureza_tipo: 'desconto',
        natureza: 'Parcela de empréstimo',
        descricao: 'Parcela 01/21',
        valor: 174.55,
      },
    ]
    const res = planejarCopia(lancamentosManuaisOrigem(origem), [])
    push(
      'C2B-13 parcela copiada LITERAL: "Parcela 01/21" não vira "02/21"',
      res.copiados[0]?.descricao ?? '—',
      res.copiados.length === 1 && res.copiados[0].descricao === 'Parcela 01/21',
    )
  }

  // C2B-14 — o mesmo item duas vezes na MESMA seleção: entra uma vez.
  {
    const itens = lancamentosManuaisOrigem(NATALY_OUT)
    const res = planejarCopia([itens[0], itens[0]], [])
    push(
      'C2B-14 item repetido na mesma seleção: entra uma vez, a segunda via é pulada',
      `${res.copiados.length} copiado(s), ${res.pulados.length} pulado(s)`,
      res.copiados.length === 1 && res.pulados.length === 1,
    )
  }

  // ====== C4-F2d — ORDEM NA CÓPIA DO MÊS ANTERIOR ==========================

  // C2B-15 — diálogo lista os itens NA ORDEM GRAVADA na origem (vencimentos e
  // descontos separados; a lib de cópia usa a MESMA ordenarLancamentos).
  {
    // Origem REORDENADA: DSR ficou ANTES de Comissão entre os vencimentos; o
    // 2º desconto (Empréstimo) ficou antes do 1º (INSS) — ordem fora de criação.
    const origem: LancamentoOrigem[] = [
      {
        id: 'l2',
        natureza_tipo: 'vencimento',
        natureza: 'DSR',
        descricao: 'DSR s/ comissões',
        valor: 169.23,
        ordem: 1,
      },
      {
        id: 'l1',
        natureza_tipo: 'vencimento',
        natureza: 'Comissão',
        descricao: 'Comissões',
        valor: 880,
        ordem: 2,
      },
      {
        id: 'l4',
        natureza_tipo: 'desconto',
        natureza: 'Empréstimo',
        descricao: 'Empréstimo do trabalhador',
        valor: 788.02,
        ordem: 1,
      },
      {
        id: 'l3',
        natureza_tipo: 'desconto',
        natureza: 'INSS',
        descricao: 'INSS',
        valor: 374.49,
        ordem: 2,
      },
    ]
    const itens = lancamentosManuaisOrigem(origem)
    const ordemOk = itens.map((i) => i.id).join(',') === 'l2,l1,l4,l3' // venc. 1,2 → desc. 1,2 (ordem gravada)
    const res = planejarCopia(itens, [])
    push(
      'C2B-15 diálogo na ordem GRAVADA da origem (venc. e desc. separados); copiar todos mantém a sequência',
      `${itens.map((i) => i.id).join(', ')} → copiados: ${res.copiados.map((c) => c.id).join(', ')}`,
      ordemOk && res.copiados.map((c) => c.id).join(',') === 'l2,l1,l4,l3',
    )
  }

  // C2B-16 — seleção PARCIAL preserva a ordem RELATIVA (subconjunto na mesma
  // sequência da origem — copiadosEmOrdem, a mesma função que a tela chama).
  {
    const origem: LancamentoOrigem[] = [
      {
        id: 'l2',
        natureza_tipo: 'vencimento',
        natureza: 'DSR',
        descricao: 'DSR s/ comissões',
        valor: 169.23,
        ordem: 1,
      },
      {
        id: 'l1',
        natureza_tipo: 'vencimento',
        natureza: 'Comissão',
        descricao: 'Comissões',
        valor: 880,
        ordem: 2,
      },
      {
        id: 'l4',
        natureza_tipo: 'desconto',
        natureza: 'Empréstimo',
        descricao: 'Empréstimo do trabalhador',
        valor: 788.02,
        ordem: 1,
      },
      {
        id: 'l3',
        natureza_tipo: 'desconto',
        natureza: 'INSS',
        descricao: 'INSS',
        valor: 374.49,
        ordem: 2,
      },
    ]
    const itens = lancamentosManuaisOrigem(origem)
    // Usuário marca apenas Comissão (2º venc.), Empréstimo (1º desc.) e INSS (2º desc.).
    const selecionados = itens.filter((i) => i.id === 'l1' || i.id === 'l4' || i.id === 'l3')
    const copiados = copiadosEmOrdem(selecionados)
    push(
      'C2B-16 seleção parcial: subconjunto chega ao destino na MESMA ordem relativa da origem',
      copiados.map((c) => c.id).join(', '),
      copiados.map((c) => c.id).join(',') === 'l1,l4,l3',
    )
  }

  // C2B-17 — destino com lançamentos EXISTENTES: copiados entram APÓS os da
  // mesma seção, e a numeração 1..N (planejarOrdensGravacao da lib, a mesma
  // que o "Salvar rascunho" grava) não sobrescreve nem duplica posições.
  {
    // Estado da TELA: 2 vencimentos + 1 desconto JÁ no destino (id gravado).
    const tela = [
      {
        id: 'e1' as string | null,
        natureza_tipo: 'vencimento' as const,
        natureza: 'Gratificação',
        ordem: 1 as number | null,
      },
      {
        id: 'e2' as string | null,
        natureza_tipo: 'vencimento' as const,
        natureza: 'Comissão',
        ordem: 2 as number | null,
      },
      {
        id: 'e3' as string | null,
        natureza_tipo: 'desconto' as const,
        natureza: 'INSS',
        ordem: 1 as number | null,
      },
    ]
    // Cópias do mês anterior: 1 vencimento + 2 descontos (id null, ordem null).
    const copiados = [
      {
        id: null,
        natureza_tipo: 'vencimento' as const,
        natureza: 'DSR',
        ordem: null as number | null,
      },
      {
        id: null,
        natureza_tipo: 'desconto' as const,
        natureza: 'Empréstimo',
        ordem: null as number | null,
      },
      {
        id: null,
        natureza_tipo: 'desconto' as const,
        natureza: 'Parcela',
        ordem: null as number | null,
      },
    ]
    const telaAposCopia = [...tela, ...copiados]
    const gravacao = planejarOrdensGravacao(telaAposCopia)
    // e1=1, e2=2 (venc.) e e3=1 (desc.) mantêm a posição; as cópias entram
    // DEPOIS delas na seção (venc. novo = 3º; descontos novos = 2º e 3º).
    const descontosOk =
      gravacao.porId.get('e3') === 1 && // existente NÃO sobrescrito: segue 1º
      gravacao.novos.join(',') === '3,2,3' // na ordem da tela: venc novo, 2 cópias
    const vencOk = gravacao.porId.get('e1') === 1 && gravacao.porId.get('e2') === 2
    // Posições únicas DENTRO de cada seção (vencimentos e descontos numeram
    // independentemente — repetir 3 entre seções não é duplicidade).
    const posicoesUnicas = ['vencimento', 'desconto'].every((tipo) => {
      const sec = planejarOrdensGravacao(telaAposCopia.filter((l) => l.natureza_tipo === tipo))
      return new Set(sec.novos).size === sec.novos.length
    })
    push(
      'C2B-17 destino ocupado: cópias após os existentes da seção, posições únicas 1..N sem duplicar',
      `venc gravados: ${[...gravacao.porId]
        .filter(([id]) => tela.some((t) => t.id === id))
        .map(([id, o]) => `${id}=${o}`)
        .join(', ')}; novos: ${gravacao.novos.join(', ')}`,
      vencOk && descontosOk && posicoesUnicas,
    )
  }

  // C2B-18 — ordem dos EXISTENTES no destino não muda com a cópia (a cópia só
  // acrescenta ao fim; nada é reordenado nem sobrescrito).
  {
    const tela = [
      {
        id: 'e1' as string | null,
        natureza_tipo: 'vencimento' as const,
        ordem: 3 as number | null,
      },
      {
        id: 'e2' as string | null,
        natureza_tipo: 'vencimento' as const,
        ordem: 1 as number | null,
      },
      { id: 'e3' as string | null, natureza_tipo: 'desconto' as const, ordem: 2 as number | null },
    ]
    // Na TELA a ordem da LISTA é a verdade: a carga aplica ordenarLancamentos
    // (e2, ordem 1, vem antes de e1, ordem 3) e o salvar renumera 1..N pela
    // posição atual — os números antigos do banco não são reutilizados.
    const copiados = [
      { id: null, natureza_tipo: 'vencimento' as const, ordem: null as number | null },
      { id: null, natureza_tipo: 'desconto' as const, ordem: null as number | null },
    ]
    const telaOrdenada = ordenarLancamentos(tela)
    const gravacao = planejarOrdensGravacao([...telaOrdenada, ...copiados])
    const ordemRelativaOk =
      telaOrdenada.findIndex((l) => l.id === 'e2') < telaOrdenada.findIndex((l) => l.id === 'e1')
    push(
      'C2B-18 ordem prévia do destino preservada: cópia só acrescenta ao fim, sem sobrescrever',
      `tela ordenada: ${telaOrdenada.map((l) => l.id).join(', ')} · gravados: e2=${gravacao.porId.get('e2')}, e1=${gravacao.porId.get('e1')}, e3=${gravacao.porId.get('e3')} · novos: ${gravacao.novos.join(',')}`,
      ordemRelativaOk &&
        gravacao.porId.get('e2') === 1 &&
        gravacao.porId.get('e1') === 2 &&
        gravacao.porId.get('e3') === 1 &&
        gravacao.novos.join(',') === '3,2',
    )
  }

  // C2B-19 — registros ANTIGOS sem `ordem` (pré-0122): a sequência de criação
  // é preservada na lista do diálogo (sort estável da lib de ordem) e na cópia.
  {
    const origem: LancamentoOrigem[] = [
      {
        id: 'a2',
        natureza_tipo: 'vencimento',
        natureza: 'Comissão',
        descricao: 'Comissões',
        valor: 880,
      },
      {
        id: 'a1',
        natureza_tipo: 'vencimento',
        natureza: 'DSR',
        descricao: 'DSR s/ comissões',
        valor: 169.23,
      },
      { id: 'a3', natureza_tipo: 'desconto', natureza: 'INSS', descricao: 'INSS', valor: 374.49 },
    ]
    const itens = lancamentosManuaisOrigem(origem)
    const res = planejarCopia(itens, [])
    push(
      'C2B-19 registros antigos sem ordem: sequência de criação preservada (sem atualização em massa)',
      itens.map((i) => i.id).join(', ') +
        ` → copiados: ${res.copiados.map((c) => c.id).join(', ')}`,
      itens.map((i) => i.id).join(',') === 'a2,a1,a3' &&
        res.copiados.map((c) => c.id).join(',') === 'a2,a1,a3',
    )
  }

  // C2B-20 — salvar + reabrir: as cópias (id null) viram registros com a
  // posição planejada (novos alinhados com plano.criar); reabrir devolve a
  // MESMA ordem exibida antes de salvar (ordenarLancamentos na leitura).
  {
    const telaAposCopia = [
      {
        id: 'e1' as string | null,
        natureza_tipo: 'vencimento' as const,
        ordem: 1 as number | null,
      },
      {
        id: 'e2' as string | null,
        natureza_tipo: 'vencimento' as const,
        ordem: 2 as number | null,
      },
      { id: null, natureza_tipo: 'vencimento' as const, ordem: null as number | null },
      { id: 'd1' as string | null, natureza_tipo: 'desconto' as const, ordem: 1 as number | null },
      { id: null, natureza_tipo: 'desconto' as const, ordem: null as number | null },
      { id: null, natureza_tipo: 'desconto' as const, ordem: null as number | null },
      { id: null, natureza_tipo: 'desconto' as const, ordem: null as number | null },
    ]
    const gravacao = planejarOrdensGravacao(telaAposCopia)
    // "Banco após salvar": existentes recebem a posição gravada (update) e as
    // cópias ganham id fictício + a posição de `novos` (create), ALINHADA com
    // plano.criar — mesma ordem da tela.
    let proximoNovo = 0
    const reaberto = telaAposCopia.map((l, i) => {
      if (l.id) return { ...l, id: l.id, ordem: gravacao.porId.get(l.id) ?? null }
      const id = `novo-${i}`
      const ordem = gravacao.novos[proximoNovo++] ?? null
      return { ...l, id, ordem }
    })
    const ordemReaberta = ordenarLancamentos(reaberto).map((l) => l.id)
    push(
      'C2B-20 salvar+reabrir: ordem idêntica (venc 2 gravados + cópia; desc existente + 2 cópias)',
      ordemReaberta.join(', '),
      ordemReaberta.join(',') === 'e1,e2,novo-2,d1,novo-4,novo-5,novo-6',
    )
  }

  // C2B-21 — CÓPIA COMPLETA EM MEMÓRIA: selecionar todos + copiar NÃO grava
  // nada no banco — o estado da tela acumula as linhas (id null) e o plano de
  // sincronização só cria/exclui/atualiza quando o "Salvar rascunho" roda.
  {
    const itens = lancamentosManuaisOrigem(NATALY_OUT)
    const destinoAntes: LancamentoInput[] = []
    // A cópia devolve os itens na ordem do diálogo; a tela os acumula com id null.
    const copiados = copiadosEmOrdem(planejarCopia(itens, []).copiados)
    const telaAposCopia = copiados.map((c) => ({ ...c, id: null as string | null }))
    // Antes de salvar: o "banco" continua vazio — nada foi gravado pela cópia.
    const planoAntesDeSalvar = planejarSyncLancamentos(
      telaAposCopia.map(toLancamentoInput),
      destinoAntes.map((l) => l),
    )
    const semGravacao = planoAntesDeSalvar.criar.length === telaAposCopia.length // só o salvar criaria
    // Ao salvar: cria exatamente as linhas da tela, na mesma ordem.
    const planoSalvar = planejarSyncLancamentos(telaAposCopia.map(toLancamentoInput), [])
    // Reabrir: o serviço devolve os registros ORDENADOS (mesma ordem do diálogo).
    const bancoAposSalvar = telaAposCopia.map((l, i) => ({
      ...toLancamentoInput(l),
      id: `novo-${i}`,
      ordem: i + 1,
    }))
    const reaberto = ordenarLancamentos(bancoAposSalvar).map((l) => l.natureza)
    push(
      'C2B-21 cópia em memória: nada gravado antes do salvar; após salvar+reabrir, a ordem do diálogo é reproduzida',
      `pré-salvar: ${planoAntesDeSalvar.criar.length} criar (plano, não banco); reaberto: ${reaberto.join(', ')}`,
      semGravacao &&
        planoSalvar.criar.length === 5 &&
        reaberto.join(',') === 'Comissão,DSR,INSS,Empréstimo,Parcela',
    )
  }

  // C2B-22 — DESCONTO INFORMATIVO R$ 0,00 percorre o fluxo de cópia: aparece
  // na lista da origem, é copiado literalmente (natureza + descrição +
  // 0,00), entra como linha nova no estado da tela e o plano de gravação
  // o cria com o valor zero preservado.
  {
    const itens = lancamentosManuaisOrigem([
      {
        id: 'z1',
        natureza_tipo: 'desconto',
        natureza: 'Desconto informativo',
        descricao: 'Linha apenas informativa',
        valor: 0,
      },
      {
        id: 'z2',
        natureza_tipo: 'desconto',
        natureza: 'INSS',
        descricao: 'INSS',
        valor: 374.49,
      },
    ])
    const alvo = planejarCopia(itens, []).copiados.find((c) => c.id === 'z1')
    const tela = copiadosEmOrdem(itens).map((c) => ({ ...c, id: null as string | null }))
    const plano = planejarSyncLancamentos(
      tela.map((l) => ({
        id: l.id ?? undefined,
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza,
        descricao: l.descricao,
        valor: l.valorCentavos / 100,
      })),
      [],
    )
    const criadoZerado = plano.criar.find((c) => c.natureza === 'Desconto informativo')
    push(
      'C2B-22 desconto R$ 0,00 copiado literalmente e planejado para gravação com valor 0',
      `cópia: ${alvo ? alvo.valorCentavos + ' centavos' : 'AUSENTE'}; criar: ${
        criadoZerado ? 'valor ' + criadoZerado.valor : 'AUSENTE'
      }`,
      !!alvo &&
        alvo.valorCentavos === 0 &&
        alvo.natureza === 'Desconto informativo' &&
        alvo.descricao === 'Linha apenas informativa' &&
        !!criadoZerado &&
        criadoZerado.valor === 0,
    )
  }

  return cenarios
}

/** Item da lib → LancamentoInput (mesma conversão da tela). */
function toLancamentoInput(l: {
  natureza_tipo: 'vencimento' | 'desconto'
  natureza: string
  descricao: string
  valorCentavos: number
  id?: string | null
}): LancamentoInput {
  return {
    id: l.id ?? undefined,
    natureza_tipo: l.natureza_tipo,
    natureza: l.natureza,
    descricao: l.descricao || l.natureza || 'Lançamento',
    valor: l.valorCentavos / 100,
  }
}
