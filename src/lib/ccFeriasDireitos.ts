/** Motor puro F1 — direitos de férias. Sem SDK, relógio, banco ou dependências.
 * Datas civis YYYY-MM-DD, limites inclusivos; o direito é adquirido no primeiro
 * dia após o encerramento do aquisitivo. Referências: CLT arts. 130, 133–145,
 * LC 150 arts. 3 e 17. Nenhuma identificação ou valor pessoal embutido.
 */
export type RegimeFerias = 'clt' | 'domestico'
export type DataCivil = string
const DIA = 86400000
function falha(msg: string): never {
  throw new Error(msg)
}
function inteiro(n: number, nome: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isSafeInteger(n) || n < min || n > max) falha(`${nome} inválido`)
  return n
}
function motivo(s: string): void {
  if (!s.trim()) falha('Justificativa obrigatória')
}
function idValido(s: string): void {
  if (!s.trim()) falha('Identificador obrigatório')
}
export function dataValida(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s.slice(0, 4) === '0000') return false
  const t = Date.parse(s + 'T00:00:00.000Z')
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s
}
function tempo(s: string): number {
  if (!dataValida(s)) falha(`Data civil inválida: ${s}`)
  return Date.parse(s + 'T00:00:00.000Z')
}
function ymd(t: number): DataCivil {
  const s = new Date(t).toISOString().slice(0, 10)
  if (!dataValida(s)) falha('Data fora do intervalo')
  return s
}
export function somarDias(s: DataCivil, n: number): DataCivil {
  inteiro(n, 'Dias', -3652500, 3652500)
  return ymd(tempo(s) + n * DIA)
}
export function diferencaDias(a: DataCivil, b: DataCivil): number {
  return (tempo(b) - tempo(a)) / DIA
}
export function diasCorridos(inicio: DataCivil, fim: DataCivil): number {
  const d = diferencaDias(inicio, fim) + 1
  if (d < 1) falha('Intervalo invertido')
  return d
}
/** Convenção explícita e isolada: aniversário em 29/02 inexistente -> 01/03.
 * Âncora original preservada, inclusive ao voltar a um ano bissexto. */
export function aniversario(origem: DataCivil, anos: number): DataCivil {
  tempo(origem)
  inteiro(anos, 'Anos', 0, 9998)
  const ano = Number(origem.slice(0, 4)) + anos
  if (ano > 9999) falha('Ano fora do intervalo')
  const s = String(ano).padStart(4, '0') + origem.slice(4)
  return dataValida(s) ? s : s.slice(0, 4) + '-03-01'
}
export interface ReinicioAquisitivo {
  data: DataCivil
  justificativa: string
  causa: 'perda_confirmada' | 'coletivas_confirmadas' | 'correcao_confirmada'
}
export interface PeriodoFerias {
  chave: DataCivil
  inicio: DataCivil
  fimAquisitivo: DataCivil
  inicioConcessivo: DataCivil | null
  fimConcessivo: DataCivil | null
  estado: 'em_aquisicao' | 'adquirido' | 'interrompido'
  reinicio?: ReinicioAquisitivo
}
/** Reinícios são fatos confirmados, não inferidos de faltas ou de recessos. Um
 * período interrompido é preservado e requer apuração explícita, sem gerar 30 dias.
 * O saldo proporcional decorrente de coletivas pertence à futura rotina específica. */
export function gerarPeriodos(
  admissao: DataCivil,
  referencia: DataCivil,
  reinicios: readonly ReinicioAquisitivo[] = [],
): PeriodoFerias[] {
  tempo(admissao)
  tempo(referencia)
  const rs = [...reinicios].sort((a, b) => a.data.localeCompare(b.data))
  rs.forEach((r, i) => {
    tempo(r.data)
    motivo(r.justificativa)
    if (!['perda_confirmada', 'coletivas_confirmadas', 'correcao_confirmada'].includes(r.causa))
      falha('Causa de reinício inválida')
    if (r.data <= admissao || r.data > referencia || r.data === rs[i - 1]?.data)
      falha('Reinício inválido ou duplicado')
  })
  if (referencia < admissao) return []
  let ancora = admissao,
    inicio = admissao,
    ano = 0,
    ri = 0
  const saida: PeriodoFerias[] = []
  while (inicio <= referencia) {
    if (saida.length >= 1000) falha('Limite de períodos excedido')
    const proximo = aniversario(ancora, ano + 1),
      r = rs[ri]
    if (r && r.data === inicio) falha('Reinício coincide com início de período')
    if (r && r.data < proximo) {
      saida.push({
        chave: inicio,
        inicio,
        fimAquisitivo: somarDias(r.data, -1),
        inicioConcessivo: null,
        fimConcessivo: null,
        estado: 'interrompido',
        reinicio: { ...r },
      })
      ancora = r.data
      inicio = r.data
      ano = 0
      ri++
      continue
    }
    saida.push({
      chave: inicio,
      inicio,
      fimAquisitivo: somarDias(proximo, -1),
      inicioConcessivo: proximo,
      fimConcessivo: somarDias(aniversario(ancora, ano + 2), -1),
      estado: referencia >= proximo ? 'adquirido' : 'em_aquisicao',
    })
    inicio = proximo
    ano++
  }
  return saida
}
export function direitoClt(faltasInjustificadas: number): number {
  const f = inteiro(faltasInjustificadas, 'Faltas')
  return f <= 5 ? 30 : f <= 14 ? 24 : f <= 23 ? 18 : f <= 32 ? 12 : 0
}
/** Direito ordinário integral; regime doméstico parcial exige base confirmada.
 * Não supõe faltas nem jornada: o chamador deve informar ou confirmar. */
export function direitoAnual(
  regime: RegimeFerias,
  faltas: number,
  diasDomesticoParcial?: number,
): number {
  if (regime === 'clt') {
    if (diasDomesticoParcial !== undefined) falha('Parâmetro doméstico incompatível')
    return direitoClt(faltas)
  }
  if (regime !== 'domestico') falha('Regime inválido')
  inteiro(faltas, 'Faltas')
  if (diasDomesticoParcial !== undefined)
    return inteiro(diasDomesticoParcial, 'Direito doméstico confirmado', 0, 30)
  // Não aplicar automaticamente faixas CLT à doméstica: casos com faltas
  // exigem confirmação do direito, dada a disciplina própria e aplicação subsidiária.
  if (faltas > 0) falha('Confirme o direito doméstico aplicável às faltas')
  return 30
}
export function limiteAbono(direito: number): number {
  return inteiro(direito, 'Direito', 0, 30) / 3
}
export interface Intervalo {
  inicio: DataCivil
  fim: DataCivil
}
export function sobrepostos(a: Intervalo, b: Intervalo): boolean {
  diasCorridos(a.inicio, a.fim)
  diasCorridos(b.inicio, b.fim)
  return a.inicio <= b.fim && b.inicio <= a.fim
}
export function distribuirCompetencias(
  intervalo: Intervalo,
): { competencia: string; dias: number }[] {
  diasCorridos(intervalo.inicio, intervalo.fim)
  const out: { competencia: string; dias: number }[] = []
  let cursor = intervalo.inicio
  while (cursor <= intervalo.fim) {
    const competencia = cursor.slice(0, 7),
      y = Number(cursor.slice(0, 4)),
      m = Number(cursor.slice(5, 7))
    const proximo =
      m === 12
        ? `${String(y + 1).padStart(4, '0')}-01-01`
        : `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-01`
    const fim = intervalo.fim.slice(0, 7) === competencia ? intervalo.fim : somarDias(proximo, -1)
    out.push({ competencia, dias: diasCorridos(cursor, fim) })
    if (fim === intervalo.fim) break
    cursor = proximo
  }
  return out
}
export type EstadoEvento = 'programado' | 'efetivado' | 'cancelado'
export interface GozoFerias extends Intervalo {
  id: string
  periodo: DataCivil
  estado: EstadoEvento
  modalidade: 'individual' | 'coletiva' | 'historico'
  justificativa?: string
}
export interface AbonoFerias {
  id: string
  periodo: DataCivil
  estado: EstadoEvento
  dias: number
}
export interface Recesso extends Intervalo {
  id: string
  estado: EstadoEvento
  observacao?: string
}
/** Ajuste exclusivamente informativo: não consome férias, não altera pagamento.
 * O vínculo com o recesso é opcional, mas se usado deve ser único por recesso. */
export interface AjusteAdministrativo {
  id: string
  periodo: DataCivil
  dias: number
  justificativa: string
  recessoId?: string
  cancelado?: boolean
}
export type BaseHistorica =
  | { estado: 'desconhecido' }
  | {
      estado: 'confirmado'
      direito: number
      gozoAnterior: number
      abonoAnterior: number
      justificativa: string
    }
export interface HistoricoFerias {
  gozos: readonly GozoFerias[]
  abonos: readonly AbonoFerias[]
  recessos: readonly Recesso[]
  ajustes: readonly AjusteAdministrativo[]
}
const ativo = (r: { estado: EstadoEvento }) => r.estado !== 'cancelado'
/** Validação estrutural para o histórico de UM participante. Eventos históricos
 * sem datas permanecem na base confirmada; não devem também ser cadastrados como gozo. */
export function validarHistorico(
  h: HistoricoFerias,
  periodos: readonly PeriodoFerias[],
  referencia: DataCivil,
): void {
  tempo(referencia)
  const chaves = new Set(periodos.map((p) => p.chave))
  const ids = new Set<string>()
  if (!periodos.length && [...h.gozos, ...h.abonos, ...h.recessos, ...h.ajustes].length)
    falha('Não há período de vínculo para o histórico')
  for (const e of [...h.gozos, ...h.abonos, ...h.recessos, ...h.ajustes]) {
    idValido(e.id)
    if (ids.has(e.id)) falha('Evento duplicado')
    ids.add(e.id)
    if ('periodo' in e && !chaves.has(e.periodo)) falha('Período inexistente')
    if ('estado' in e && !['programado', 'efetivado', 'cancelado'].includes(e.estado))
      falha('Estado inválido')
  }
  for (const e of [...h.gozos, ...h.recessos]) {
    diasCorridos(e.inicio, e.fim)
    if (e.estado === 'efetivado' && e.fim > referencia) falha('Gozo ou recesso ainda não encerrado')
    if (periodos.length && e.inicio < periodos[0].inicio) falha('Evento anterior à admissão')
  }
  for (const g of h.gozos.filter(ativo)) {
    const p = periodos.find((p) => p.chave === g.periodo)!
    if (g.inicio < p.inicio) falha('Gozo anterior ao aquisitivo de origem')
    if (g.modalidade === 'individual' && (!p.inicioConcessivo || g.inicio < p.inicioConcessivo))
      falha('Gozo individual anterior à aquisição')
    if (!['individual', 'coletiva', 'historico'].includes(g.modalidade))
      falha('Modalidade inválida')
    if (g.modalidade === 'historico' && g.estado !== 'efetivado')
      falha('Histórico exige gozo efetivo')
    if (g.modalidade !== 'individual') motivo(g.justificativa ?? '')
  }
  const intervalos = [...h.gozos.filter(ativo), ...h.recessos.filter(ativo)]
  for (let i = 0; i < intervalos.length; i++)
    for (let j = i + 1; j < intervalos.length; j++)
      if (sobrepostos(intervalos[i], intervalos[j])) falha('Sobreposição de descanso')
  for (const a of h.abonos) inteiro(a.dias, 'Dias de abono', 1, 30)
  const usados = new Set<string>()
  for (const a of h.ajustes) {
    inteiro(a.dias, 'Ajuste administrativo', -30, 30)
    if (!a.dias) falha('Ajuste vazio')
    motivo(a.justificativa)
    if (a.cancelado || !a.recessoId) continue
    const r = h.recessos.find((r) => r.id === a.recessoId && r.estado === 'efetivado')
    if (!r || a.dias >= 0 || -a.dias > diasCorridos(r.inicio, r.fim) || usados.has(r.id))
      falha('Ajuste de recesso inválido ou duplicado')
    usados.add(r.id)
  }
}
export interface SaldoFerias {
  direito: number
  gozados: number
  abonados: number
  reservadosGozo: number
  reservadosAbono: number
  saldoLegal: number
  disponivelProgramar: number
  ajusteAdministrativo: number
  saldoAdministrativo: number
}
/** null = não apurado. Saldo legal nunca é alterado por ajuste administrativo. */
export function apurarSaldo(
  periodo: PeriodoFerias,
  base: BaseHistorica,
  h: HistoricoFerias,
): SaldoFerias | null {
  if (base.estado === 'desconhecido' || periodo.estado !== 'adquirido') return null
  motivo(base.justificativa)
  const direito = inteiro(base.direito, 'Direito', 0, 30),
    ga = inteiro(base.gozoAnterior, 'Gozo anterior', 0, 30),
    aa = inteiro(base.abonoAnterior, 'Abono anterior', 0, 30)
  const gs = h.gozos.filter((g) => g.periodo === periodo.chave && ativo(g)),
    as = h.abonos.filter((a) => a.periodo === periodo.chave && ativo(a))
  const somaGozo = (e: EstadoEvento) =>
    gs.filter((g) => g.estado === e).reduce((s, g) => s + diasCorridos(g.inicio, g.fim), 0)
  const somaAbono = (e: EstadoEvento) =>
    as.filter((a) => a.estado === e).reduce((s, a) => s + inteiro(a.dias, 'Abono', 1, 30), 0)
  const gozados = ga + somaGozo('efetivado'),
    abonados = aa + somaAbono('efetivado'),
    reservadosGozo = somaGozo('programado'),
    reservadosAbono = somaAbono('programado')
  if (abonados + reservadosAbono > limiteAbono(direito)) falha('Limite de abono excedido')
  const saldoLegal = direito - gozados - abonados,
    disponivelProgramar = saldoLegal - reservadosGozo - reservadosAbono
  if (disponivelProgramar < 0) falha('Direito de férias excedido')
  const ajusteAdministrativo = h.ajustes
    .filter((a) => a.periodo === periodo.chave && !a.cancelado)
    .reduce((s, a) => {
      motivo(a.justificativa)
      return s + inteiro(a.dias, 'Ajuste', -30, 30)
    }, 0)
  return {
    direito,
    gozados,
    abonados,
    reservadosGozo,
    reservadosAbono,
    saldoLegal,
    disponivelProgramar,
    ajusteAdministrativo,
    saldoAdministrativo: saldoLegal + ajusteAdministrativo,
  }
}
/** Validar a distribuição COMPLETA (ou avaliar se a parcial admite complemento).
 * Doméstico: até dois, um >=14; CLT: até três, um >=14, outros >=5.
 * Direitos reduzidos e coletivas devem ter política própria: esta função trata
 * somente o fracionamento individual ordinário; concessão única pode ser menor. */
export function fracionamentoIndividual(
  regime: RegimeFerias,
  diasDeGozo: number,
  parcelas: readonly number[],
  concordancia: boolean,
): boolean {
  if (regime !== 'clt' && regime !== 'domestico') falha('Regime inválido')
  inteiro(diasDeGozo, 'Total de gozo', 0, 30)
  parcelas.forEach((n) => inteiro(n, 'Parcela', 1, 30))
  const max = regime === 'clt' ? 3 : 2,
    min = regime === 'clt' ? 5 : 1,
    soma = parcelas.reduce((a, b) => a + b, 0),
    resto = diasDeGozo - soma
  if (resto < 0 || parcelas.length > max) return false
  if (!parcelas.length) return true
  if (parcelas.length === 1 && resto === 0) return true
  if (!concordancia || parcelas.some((d) => d < min)) return false
  const tem14 = parcelas.some((d) => d >= 14)
  if (resto === 0) return tem14
  if (parcelas.length === max) return false
  return resto >= (tem14 ? min : Math.max(14, min))
}
/** Calendário explícito do empregador; feriados e DSR não são inferidos.
 * Se calendário não foi conferido, a ausência de conflito não é homologação. */
export function validarInicioFerias(
  inicio: DataCivil,
  feriados: readonly DataCivil[],
  diasDSR: readonly number[],
): boolean {
  tempo(inicio)
  feriados.forEach(tempo)
  diasDSR.forEach((d) => inteiro(d, 'Dia semanal do DSR', 0, 6))
  return [1, 2].every((n) => {
    const d = somarDias(inicio, n)
    return !feriados.includes(d) && !diasDSR.includes(new Date(tempo(d)).getUTCDay())
  })
}
export function prazosFerias(
  inicio: DataCivil,
  modalidade: 'individual' | 'coletiva',
): { aviso: DataCivil; pagamento: DataCivil } {
  return {
    aviso: somarDias(inicio, modalidade === 'individual' ? -30 : -15),
    pagamento: somarDias(inicio, -2),
  }
}
export function diasGozoForaPrazo(gozo: Intervalo, fimConcessivo: DataCivil): number {
  diasCorridos(gozo.inicio, gozo.fim)
  tempo(fimConcessivo)
  if (gozo.fim <= fimConcessivo) return 0
  const inicio = gozo.inicio > fimConcessivo ? gozo.inicio : somarDias(fimConcessivo, 1)
  return diasCorridos(inicio, gozo.fim)
}
export interface AlertaDireito {
  periodo: DataCivil
  tipo: 'historico_pendente' | 'concessivo' | 'vencido' | 'aquisicao'
  diasRestantes: number
  urgencia: 'informativo' | 'atencao' | 'critico'
  ultimaDataInicioTeorica?: DataCivil
  ultimaDataAvisoTeorica?: DataCivil
}
/** Todos os períodos são considerados. Histórico não confirmado nunca é
 * rotulado como férias vencidas. Reservas não equivalem a gozo efetivo. */
export function alertasDireitos(
  periodos: readonly PeriodoFerias[],
  saldos: Readonly<Record<string, SaldoFerias | null | undefined>>,
  referencia: DataCivil,
): AlertaDireito[] {
  tempo(referencia)
  const out: AlertaDireito[] = []
  const nivel = (n: number): AlertaDireito['urgencia'] =>
    n <= 30 ? 'critico' : n <= 60 ? 'atencao' : 'informativo'
  for (const p of periodos) {
    if (p.estado === 'interrompido') {
      out.push({
        periodo: p.chave,
        tipo: 'historico_pendente',
        diasRestantes: 0,
        urgencia: 'atencao',
      })
      continue
    }
    if (p.estado === 'em_aquisicao') {
      const d = diferencaDias(referencia, p.inicioConcessivo!)
      if (d <= 90)
        out.push({ periodo: p.chave, tipo: 'aquisicao', diasRestantes: d, urgencia: 'informativo' })
      continue
    }
    const d = diferencaDias(referencia, p.fimConcessivo!),
      s = saldos[p.chave]
    if (!s) {
      out.push({
        periodo: p.chave,
        tipo: 'historico_pendente',
        diasRestantes: d,
        urgencia: d <= 30 ? 'critico' : 'atencao',
      })
      continue
    }
    if (!s.saldoLegal) continue
    const ultimo = somarDias(p.fimConcessivo!, 1 - s.saldoLegal)
    const aviso = somarDias(ultimo, -30),
      diasAteAviso = diferencaDias(referencia, aviso)
    if (d <= 90 || diasAteAviso <= 30)
      out.push({
        periodo: p.chave,
        tipo: d < 0 ? 'vencido' : 'concessivo',
        diasRestantes: d,
        urgencia: diasAteAviso <= 0 ? 'critico' : nivel(d),
        ultimaDataInicioTeorica: ultimo,
        ultimaDataAvisoTeorica: aviso,
      })
  }
  const ordem = { critico: 0, atencao: 1, informativo: 2 }
  return out.sort(
    (a, b) =>
      ordem[a.urgencia] - ordem[b.urgencia] ||
      a.diasRestantes - b.diasRestantes ||
      a.periodo.localeCompare(b.periodo),
  )
}
/** Estimativa proporcional por meses de serviço e fração >14 dias. Não define
 * arredondamento de gozo nem executa reinício/fechamento de coletivas. */
export function estimarProporcional(
  inicio: DataCivil,
  ateExclusivo: DataCivil,
  direitoAnualDias: number,
): { avos: number; diasTeoricos: number } {
  tempo(inicio)
  tempo(ateExclusivo)
  inteiro(direitoAnualDias, 'Direito anual', 0, 30)
  if (ateExclusivo < inicio || ateExclusivo > aniversario(inicio, 1))
    falha('Intervalo proporcional inválido')
  const [y, m, d] = inicio.split('-').map(Number)
  const marco = (n: number) => {
    const indice = y * 12 + m - 1 + n,
      yy = Math.floor(indice / 12),
      mm = (indice % 12) + 1
    const prefix = `${String(yy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-`
    let dia = d
    while (!dataValida(prefix + String(dia).padStart(2, '0'))) dia--
    return prefix + String(dia).padStart(2, '0')
  }
  let meses = 0
  while (meses < 12 && marco(meses + 1) <= ateExclusivo) meses++
  const avos = Math.min(12, meses + (diferencaDias(marco(meses), ateExclusivo) >= 15 ? 1 : 0))
  return { avos, diasTeoricos: (direitoAnualDias * avos) / 12 }
}

/** Ponto único para conferir um participante antes de qualquer futura gravação.
 * O serviço deverá repetir a validação no servidor, em transação. */
export function apurarDireitos(
  admissao: DataCivil,
  referencia: DataCivil,
  bases: Readonly<Record<string, BaseHistorica>>,
  historico: HistoricoFerias,
  reinicios: readonly ReinicioAquisitivo[] = [],
) {
  const periodos = gerarPeriodos(admissao, referencia, reinicios)
  validarHistorico(historico, periodos, referencia)
  const chaves = new Set(periodos.map((p) => p.chave))
  for (const k of Object.keys(bases))
    if (!chaves.has(k)) falha('Base histórica sem período correspondente')
  const saldos: Record<string, SaldoFerias | null> = {}
  for (const p of periodos) {
    const saldo = apurarSaldo(p, bases[p.chave] ?? { estado: 'desconhecido' }, historico)
    if (
      !saldo &&
      [...historico.gozos, ...historico.abonos].some(
        (e) => e.periodo === p.chave && e.estado === 'programado',
      )
    )
      falha('Programação exige direito confirmado e adquirido')
    saldos[p.chave] = saldo
  }
  return { periodos, saldos, alertas: alertasDireitos(periodos, saldos, referencia) }
}
