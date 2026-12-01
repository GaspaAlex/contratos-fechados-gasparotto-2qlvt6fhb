/**
 * CENÁRIOS — CONTRACHEQUES F2: ORDEM MANUAL DOS LANÇAMENTOS
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs).
 * Nada toca o banco — exercita as regras de ORDEM exatamente como a
 * ContrachequeMensal as usa, via src/lib/ccOrdemLancamentos.ts, e a ordem
 * que a IMPRESSÃO recebe (ccContrachequeImpressao recebe o demonstrativo já
 * na ordem calculada a partir das linhas ordenadas da tela):
 *
 *   F2-A  subida/descida de VENCIMENTO troca somente entre vencimentos
 *   F2-B  subida/descida de DESCONTO troca somente entre descontos
 *   F2-C  mover nunca mistura seções nem afeta o salário-base (fixo no topo)
 *   F2-D  numeração 1..N por seção (normalizarOrdens) e ordens a gravar
 *   F2-E  salvar→reabrir: ordem restaurada idêntica (ordenar no load)
 *   F2-F  registro ANTIGO (sem campo ordem) abre na ordem de criação intacto
 *   F2-G  cópia do mês anterior preserva a ordem original dos itens
 *   F2-H  impressão segue a ordem salva (vencimentos e descontos no PDF)
 *   F2-I  bordas: primeiro/último da seção não saem da seção
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  copiadosEmOrdem,
  moverParaBaixo,
  moverParaCima,
  normalizarOrdens,
  ordenarLancamentos,
  ordemDiferente,
  ordemParaNovo,
  planejarOrdens,
  type LancamentoComOrdem,
  type LinhaComOrdem,
} from './ccOrdemLancamentos'
import { calcularDemonstrativo } from './ccContracheque'

/** Linha da tela do cenário (valor em centavos, como na ContrachequeMensal). */
interface LinhaTela {
  id: string | null
  natureza_tipo: 'vencimento' | 'desconto'
  natureza: string
  descricao: string
  valorCentavos: number
  ordem: number | null
}

const linha = (
  id: string | null,
  tipo: 'vencimento' | 'desconto',
  natureza: string,
  valorCentavos: number,
  ordem: number | null = null,
): LinhaTela => ({
  id,
  natureza_tipo: tipo,
  natureza,
  descricao: '',
  valorCentavos,
  ordem,
})

const IDS = {
  grat: 'lanc-grat',
  extra: 'lanc-extra',
  comissao: 'lanc-comissao',
  inss: 'lanc-inss',
  adiant: 'lanc-adiant',
}

const BANCO: LancamentoComOrdem[] = [
  {
    id: IDS.grat,
    natureza_tipo: 'vencimento',
    natureza: 'Gratificação',
    descricao: 'Gratificação',
    valor: 500,
    ordem: 1,
  },
  {
    id: IDS.extra,
    natureza_tipo: 'vencimento',
    natureza: 'Horas extras',
    descricao: 'Horas extras',
    valor: 250,
    ordem: 2,
  },
  {
    id: IDS.comissao,
    natureza_tipo: 'vencimento',
    natureza: 'Comissão',
    descricao: 'Comissão',
    valor: 900,
    ordem: 3,
  },
  {
    id: IDS.inss,
    natureza_tipo: 'desconto',
    natureza: 'INSS',
    descricao: 'INSS',
    valor: 180,
    ordem: 1,
  },
  {
    id: IDS.adiant,
    natureza_tipo: 'desconto',
    natureza: 'Adiantamento salarial',
    descricao: 'Adiantamento salarial',
    valor: 400,
    ordem: 2,
  },
]

/** Do banco (reais) para a tela (centavos, ordem gravada) — como a carga. */
function carregar(banco: LancamentoComOrdem[]): LinhaTela[] {
  return ordenarLancamentos(banco).map((r) => ({
    id: r.id,
    natureza_tipo: r.natureza_tipo,
    natureza: r.natureza || r.descricao,
    descricao: r.descricao === (r.natureza || r.descricao) ? '' : r.descricao,
    valorCentavos: Math.round((Number(r.valor) || 0) * 100),
    ordem: typeof r.ordem === 'number' && r.ordem > 0 ? r.ordem : null,
  }))
}

export function runCenariosOrdemLancamentos(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // F2-A — mover VENCIMENTO para cima/baixo: só entre vencimentos.
  {
    const tela = carregar(BANCO) // Grat, Extra, Comissão | INSS, Adiant.
    const cima = moverParaCima(tela, 1) // Extra → 1º vencimento
    const baixo = moverParaBaixo(tela, 1) // Extra → 3º vencimento
    const nomes = (ls: LinhaTela[]) => ls.map((l) => l.natureza).join(' > ')
    const okCima = nomes(cima.slice(0, 3)) === 'Horas extras > Gratificação > Comissão'
    const okBaixo = nomes(baixo.slice(0, 3)) === 'Gratificação > Comissão > Horas extras'
    push(
      'F2-A mover vencimento para cima/baixo reordena somente vencimentos',
      `cima=[${nomes(cima)}]; baixo=[${nomes(baixo)}]`,
      okCima && okBaixo,
    )
  }

  // F2-B — mover DESCONTO para cima/baixo: só entre descontos.
  {
    const tela = carregar(BANCO)
    const baixo = moverParaBaixo(tela, 3) // INSS (1º desconto) → baixo
    const cima = moverParaCima(tela, 4) // Adiantamento (2º desconto) → cima
    const descontos = (ls: LinhaTela[]) =>
      ls
        .filter((l) => l.natureza_tipo === 'desconto')
        .map((l) => l.natureza)
        .join(' > ')
    push(
      'F2-B mover desconto para cima/baixo reordena somente descontos',
      `baixo=[${descontos(baixo)}]; cima=[${descontos(cima)}]`,
      descontos(baixo) === 'Adiantamento salarial > INSS' &&
        descontos(cima) === 'Adiantamento salarial > INSS',
    )
  }

  // F2-C — seções nunca se misturam e salário-base segue no topo.
  {
    const tela = carregar(BANCO)
    const misturada = moverParaCima(tela, 3) // 1º DESCONTO para cima
    const vencIntactos = misturada
      .filter((l) => l.natureza_tipo === 'vencimento')
      .map((l) => l.natureza)
      .join(' > ')
    push(
      'F2-C mover 1º desconto para cima não o sobe para os vencimentos',
      `vencimentos=[${vencIntactos}]`,
      vencIntactos === 'Gratificação > Horas extras > Comissão',
    )
    // Salário-base: calcularDemonstrativo lista os vencimentos APÓS o salário —
    // a impressão desenha o salário fixo no topo; mover não o remove.
    const calc = calcularDemonstrativo(
      { valor: 2350.5 },
      moverParaCima(tela, 1).map((l) => ({
        id: l.id ?? undefined,
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza,
        descricao: l.descricao,
        valor: l.valorCentavos / 100,
      })),
    )
    const totalComOrdem = calc.totalVencimentosCentavos
    push(
      'F2-C salário-base fixo: totais idênticos após reordenar (ordem não altera valor)',
      `total=${totalComOrdem} (235050+500+250+900=400050)`,
      totalComOrdem === 235050 + 50000 + 25000 + 90000,
    )
  }

  // F2-D — numeração 1..N por seção e ordens a gravar por id.
  {
    const movida = normalizarOrdens(moverParaCima(carregar(BANCO), 1))
    const ordensVenc = movida
      .filter((l) => l.natureza_tipo === 'vencimento')
      .map((l) => `${l.natureza}:${l.ordem}`)
      .join(',')
    const ordens = planejarOrdens(movida)
    push(
      'F2-D numeração 1..N por seção após mover',
      `venc=[${ordensVenc}]; gravar=${JSON.stringify([...ordens.entries()])}`,
      ordensVenc === 'Horas extras:1,Gratificação:2,Comissão:3' &&
        ordens.get(IDS.extra) === 1 &&
        ordens.get(IDS.grat) === 2 &&
        ordens.get(IDS.comissao) === 3 &&
        ordens.get(IDS.inss) === 1 &&
        ordens.get(IDS.adiant) === 2,
    )
    // Linha NOVA (id null) recebe a ordem no create: 4º vencimento.
    // Contrato da lib: ordemParaNovo recebe a lista ATUAL (sem a nova linha) e
    // devolve a posição que a nova ocupará — nº de itens da seção + 1.
    push(
      'F2-D lançamento novo recebe a próxima ordem da seção',
      `proxima=${ordemParaNovo(movida, 'vencimento')} (esperado 4)`,
      ordemParaNovo(movida, 'vencimento') === 4,
    )
  }

  // F2-E — salvar → reabrir: a ordem escolhida é a mesma.
  {
    const tela = normalizarOrdens(moverParaBaixo(carregar(BANCO), 0)) // Grat → 2º
    const ordensGravadas = planejarOrdens(tela)
    // Simula a leitura do banco após salvar: registros com as ordens gravadas.
    const aposSalvar: LancamentoComOrdem[] = BANCO.map((r) => ({
      ...r,
      ordem: ordensGravadas.get(r.id) ?? r.ordem,
    }))
    const reaberto = carregar(aposSalvar)
    const esperado = tela.map((l) => l.natureza).join(' > ')
    const obtido = reaberto.map((l) => l.natureza).join(' > ')
    push(
      'F2-E salvar e reabrir restaura exatamente a ordem escolhida',
      `salvo=[${esperado}]; reaberto=[${obtido}]`,
      esperado === obtido && !ordemDiferente(planejarOrdens(reaberto), ordensGravadas),
    )
  }

  // F2-F — registro antigo (pré-0122, sem ordem): abre intacto, sem erro.
  {
    const antigos: LancamentoComOrdem[] = BANCO.map(({ ordem: _ordem, ...r }) => r)
    const tela = carregar(antigos)
    const nomes = tela.map((l) => l.natureza).join(' > ')
    push(
      'F2-F contracheque antigo sem ordem abre na ordem de criação (venc., desc.)',
      `[${nomes}]`,
      nomes === 'Gratificação > Horas extras > Comissão > INSS > Adiantamento salarial',
    )
  }

  // F2-G — cópia do mês anterior preserva a ordem original.
  {
    const origem = carregar(BANCO)
    const selecionados = [origem[2], origem[0], origem[3]] // Comissão, Grat, INSS
    const copiados = copiadosEmOrdem(selecionados)
    push(
      'F2-G cópia do mês anterior preserva a ordem original dos itens',
      `copiados=[${copiados.map((c) => c.natureza).join(' > ')}]`,
      copiados.map((c) => c.natureza).join(' > ') === 'Comissão > Gratificação > INSS',
    )
  }

  // F2-H — impressão segue a ordem salva no contracheque.
  {
    const tela = normalizarOrdens(moverParaBaixo(carregar(BANCO), 0)) // Grat → 2º
    const calc = calcularDemonstrativo(
      { valor: 2350.5 },
      tela.map((l) => ({
        id: l.id ?? undefined,
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza,
        descricao: l.descricao,
        valor: l.valorCentavos / 100,
      })),
    )
    const vencPdf = calc.vencimentos.map((v) => v.natureza).join(' > ')
    const descPdf = calc.descontos.map((c) => c.natureza).join(' > ')
    push(
      'F2-H PDF na ordem salva (salário fixo no topo + vencimentos + descontos)',
      `venc=[${vencPdf}]; desc=[${descPdf}]`,
      vencPdf === 'Horas extras > Gratificação > Comissão' &&
        descPdf === 'INSS > Adiantamento salarial',
    )
  }

  // F2-I — bordas: mover além do limite devolve a lista inalterada.
  {
    const tela = carregar(BANCO)
    const primeiro = moverParaCima(tela, 0)
    const ultimo = moverParaBaixo(tela, tela.length - 1)
    const igual = (a: LinhaTela[], b: LinhaTela[]) =>
      a.map((l) => l.natureza).join('|') === b.map((l) => l.natureza).join('|')
    push(
      'F2-I mover o primeiro para cima / último para baixo não muda nada',
      'listas idênticas às de entrada',
      igual(primeiro, tela) && igual(ultimo, tela),
    )
  }

  return cenarios
}
