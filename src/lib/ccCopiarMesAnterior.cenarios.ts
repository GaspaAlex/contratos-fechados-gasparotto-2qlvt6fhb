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
