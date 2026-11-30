/**
 * 13º SALÁRIO — PRAZOS E PARCELAS PAGAS (Build Funcional)
 * ========================================================================
 * Regras puras (sem banco). PRAZOS LEGAIS GERAIS (Lei 4.090/62):
 *   • 1ª parcela: entre fevereiro e 30 de novembro (pagamento a critério do
 *     empregador, de fev a 30/11) — o alerta usa o limite de 30/11;
 *   • 2ª parcela: até 20 de dezembro.
 * A confirmação de pagamento é MANUAL (record 13o_pagamentos) — quando a
 * parcela está registrada como paga no ano, o alerta correspondente NÃO é
 * gerado. NENHUM valor de 13º é calculado aqui.
 */
import { dataBR } from './ccFerias'

export interface Parcela13oRecord {
  id: string | null
  participanteId: string
  ano: number
  parcela: 1 | 2
  pagaEm: string // YYYY-MM-DD
  created?: string
}

/** Último dia para a 1ª parcela (30 de novembro) e para a 2ª (20 de dezembro). */
export const PRAZO_PRIMEIRA_PARCELA = (ano: number) => `${ano}-11-30`
export const PRAZO_SEGUNDA_PARCELA = (ano: number) => `${ano}-12-20`

/** Dias restantes até um prazo YMD (negativo = já passou). */
function diasAte(prazo: string, hoje: string): number {
  const [ya, ma] = prazo.split('-').map(Number)
  const [yb, mb, db] = hoje.split('-').map(Number)
  return Math.round((Date.UTC(ya, ma - 1, 30 - 0, 0, 0, 0) - Date.UTC(yb, mb - 1, db)) / 86400000)
}

/** Janelas de antecedência dos alertas de 13º (mesma lógica de férias). */
const JANELAS_13 = [90, 60, 30]

export type Alerta13o = {
  colaborador: string
  parcela: 1 | 2
  mensagem: string
  diasRestantes: number
  urgencia: 'informativo' | 'critico'
}

/**
 * Alertas do 13º do ANO CORRENTE. Só o colaborador com admissão cadastrada
 * entra (sem admissão não há vínculo a alertar). Quando a parcela já está
 * paga (registro manual), o alerta não aparece.
 */
export function alertasDecimoTerceiro(
  colaborador: string,
  participanteId: string,
  pagos: Parcela13oRecord[],
  hojeYmdOverride?: string,
): Alerta13o[] {
  const hoje = hojeYmdOverride ?? hojeYMD()
  const ano = Number(hoje.slice(0, 4))
  const saida: Alerta13o[] = []
  const itens: Array<{ parcela: 1 | 2; prazo: string; rotulo: string }> = [
    {
      parcela: 1,
      prazo: PRAZO_PRIMEIRA_PARCELA(ano),
      rotulo: '1ª parcela do 13º',
    },
    { parcela: 2, prazo: PRAZO_SEGUNDA_PARCELA(ano), rotulo: '2ª parcela do 13º' },
  ]
  for (const it of itens) {
    const pago = pagos.some(
      (p) => p.participanteId === participanteId && p.ano === ano && p.parcela === it.parcela,
    )
    if (pago) continue
    const dias = diasAte(it.prazo, hoje)
    if (dias < 0 || dias > 90) continue
    const urgencia: Alerta13o['urgencia'] = dias <= 30 ? 'critico' : 'informativo'
    saida.push({
      colaborador,
      parcela: it.parcela,
      mensagem:
        it.rotulo +
        ' — vence em ' +
        dataBR(it.prazo) +
        (dias === 0 ? ' (hoje).' : ` (${dias} dia(s)).`),
      diasRestantes: dias,
      urgencia,
    })
  }
  return saida
}

function hojeYMD(): string {
  const d = new Date()
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}

/** Validação do registro manual de pagamento (mensagem ou null = ok). */
export function validarPagamento13o(
  parcela: 1 | 2,
  pagaEm: string,
  anoAtual: number,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pagaEm)) return 'Informe a data do pagamento.'
  if (Number(pagaEm.slice(0, 4)) !== anoAtual) {
    return 'O pagamento deve ser do ano corrente (' + anoAtual + ').'
  }
  if (parcela === 1 && pagaEm > PRAZO_PRIMEIRA_PARCELA(anoAtual)) {
    return 'A 1ª parcela não pode ter sido paga depois de 30/11.'
  }
  if (parcela === 2 && pagaEm > PRAZO_SEGUNDA_PARCELA(anoAtual)) {
    return 'A 2ª parcela não pode ter sido paga depois de 20/12.'
  }
  return null
}
