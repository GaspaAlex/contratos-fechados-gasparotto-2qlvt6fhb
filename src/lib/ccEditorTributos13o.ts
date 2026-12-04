/** B2c.3B.2 — conversão explícita do formulário e conferência prévia, sem I/O. */
import type { TabelaTributos13o } from './ccTributosDecimo'
import { validarCatalogoTributos13o, validarTabelaTributos13o } from './ccTabelasTributos13o'
import type { EdicaoCatalogo13o } from '@/services/ccTabelasTributos13o'

const moeda = (n: number) => (n / 100).toFixed(2).replace('.', ',')
const taxa = (n: number) => (n / 10).toFixed(1).replace('.', ',')
// Texto brasileiro: vazio é inválido, não zero. Não arredondar precisão excedente.
export function lerDecimal(v: string, casas: 1 | 2): number {
  const regex = casas === 2 ? /^\d+(?:,\d{1,2})?$/ : /^\d+(?:,\d)?$/
  if (!regex.test(v)) return NaN
  const [i, d = ''] = v.split(',')
  const n = Number(i + d.padEnd(casas, '0'))
  return Number.isSafeInteger(n) ? n : NaN
}
const inteiro = (v: string) =>
  /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : NaN
export interface FormTabela13o {
  id: string
  versao: string
  inicio: string
  fim: string
  referencias: string
  teto: string
  inss: { limite: string; taxa: string; aberto: boolean }[]
  isencao: string
  dependente: string
  simplificado: string
  irrf: { limite: string; taxa: string; deducao: string; aberto: boolean }[]
  reducao1: string
  maximo1: string
  reducao2: string
  parcela2: string
  numerador: string
  denominador: string
}
export function abrirFormTabela13o(t?: TabelaTributos13o, nova = false): FormTabela13o {
  return {
    id: '',
    versao: '',
    inicio: nova ? '' : (t?.competenciaInicio ?? ''),
    fim: nova ? '' : (t?.competenciaFim ?? ''),
    referencias: nova ? '' : (t?.referencias.join('\n') ?? ''),
    teto: t ? moeda(t.inss.tetoCentavos) : '',
    inss: t
      ? t.inss.faixas.map((f) => ({
          limite: f.limiteCentavos === null ? '' : moeda(f.limiteCentavos),
          taxa: taxa(f.aliquotaPermil),
          aberto: f.limiteCentavos === null,
        }))
      : [{ limite: '', taxa: '', aberto: false }],
    isencao: t ? moeda(t.irrf.isencaoAteCentavos) : '',
    dependente: t ? moeda(t.irrf.valorDependenteCentavos) : '',
    simplificado: t ? moeda(t.irrf.descontoSimplificadoCentavos) : '',
    irrf: t
      ? t.irrf.faixas.map((f) => ({
          limite: f.limiteCentavos === null ? '' : moeda(f.limiteCentavos),
          taxa: taxa(f.aliquotaPermil),
          deducao: moeda(f.parcelaDeduzirCentavos),
          aberto: f.limiteCentavos === null,
        }))
      : [{ limite: '', taxa: '', deducao: '', aberto: true }],
    reducao1: t ? moeda(t.reducao.faixa1AteCentavos) : '',
    maximo1: t ? moeda(t.reducao.faixa1MaximoCentavos) : '',
    reducao2: t ? moeda(t.reducao.faixa2AteCentavos) : '',
    parcela2: t ? moeda(t.reducao.faixa2ParcelaCentavos) : '',
    numerador: t ? String(t.reducao.faixa2CoeficienteNumerador) : '',
    denominador: t ? String(t.reducao.faixa2CoeficienteDenominador) : '',
  }
}
export function converterFormTabela13o(f: FormTabela13o) {
  const m = (v: string) => lerDecimal(v, 2)
  return validarTabelaTributos13o({
    id: f.id.trim(),
    versao: f.versao.trim(),
    competenciaInicio: f.inicio,
    competenciaFim: f.fim,
    referencias: f.referencias
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean),
    inss: {
      tetoCentavos: m(f.teto),
      faixas: f.inss.map((x) => ({
        limiteCentavos: x.aberto ? null : m(x.limite),
        aliquotaPermil: lerDecimal(x.taxa, 1),
      })),
    },
    irrf: {
      isencaoAteCentavos: m(f.isencao),
      valorDependenteCentavos: m(f.dependente),
      descontoSimplificadoCentavos: m(f.simplificado),
      faixas: f.irrf.map((x) => ({
        limiteCentavos: x.aberto ? null : m(x.limite),
        aliquotaPermil: lerDecimal(x.taxa, 1),
        parcelaDeduzirCentavos: m(x.deducao),
      })),
    },
    reducao: {
      faixa1AteCentavos: m(f.reducao1),
      faixa1MaximoCentavos: m(f.maximo1),
      faixa2AteCentavos: m(f.reducao2),
      faixa2ParcelaCentavos: m(f.parcela2),
      faixa2CoeficienteNumerador: inteiro(f.numerador),
      faixa2CoeficienteDenominador: inteiro(f.denominador),
    },
  })
}
function canon(x: unknown): string {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']'
  if (x !== null && typeof x === 'object') {
    const o = x as Record<string, unknown>
    return (
      '{' +
      Object.keys(o)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
        .join(',') +
      '}'
    )
  }
  return JSON.stringify(x) ?? 'null'
}
const ordenar = (ts: TabelaTributos13o[]) =>
  ts.slice().sort((a, b) => a.competenciaInicio.localeCompare(b.competenciaInicio))
const mes = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1
export function conferirRascunho13o(
  h: EdicaoCatalogo13o[],
  dados: TabelaTributos13o[],
  motivo: string,
): string[] {
  if (!h.length) return ['Carregue o histórico antes de revisar.']
  const erros: string[] = []
  const v = validarCatalogoTributos13o(dados)
  if (v.ok === false) return v.erros
  if (!dados.length || dados.length > 200) erros.push('Catálogo deve conter de 1 a 200 tabelas.')
  if (motivo.trim().length < 5 || motivo.trim().length > 2000)
    erros.push('Informe o motivo (5 a 2000 caracteres).')
  const ids = new Map<string, string>(),
    versoes = new Map<string, string>()
  for (const t of [...h.flatMap((e) => e.tabelas), ...dados]) {
    const s = canon(t)
    if (
      (ids.has(t.id) && ids.get(t.id) !== s) ||
      (versoes.has(t.versao) && versoes.get(t.versao) !== s)
    )
      erros.push('Tabela revisada exige novo identificador e nova versão: ' + t.versao)
    ids.set(t.id, s)
    versoes.set(t.versao, s)
    if (t.id.length > 120 || t.versao.length > 120)
      erros.push('Identificador ou versão excede 120 caracteres.')
  }
  const novo = ordenar(dados)
  for (const t of h[0].tabelas) {
    let p = mes(t.competenciaInicio)
    const fim = mes(t.competenciaFim)
    for (const n of novo) {
      if (mes(n.competenciaFim) < p) continue
      if (mes(n.competenciaInicio) > p) break
      p = mes(n.competenciaFim) + 1
      if (p > fim) break
    }
    if (p <= fim) erros.push('A revisão deve preservar a cobertura do catálogo inicial de 2026.')
  }
  if (canon(novo) === canon(ordenar(h[h.length - 1].tabelas)))
    erros.push('Não há alterações no catálogo.')
  if (JSON.stringify(dados).length > 1048576)
    erros.push('Catálogo excede o limite de armazenamento.')
  return [...new Set(erros)]
}
