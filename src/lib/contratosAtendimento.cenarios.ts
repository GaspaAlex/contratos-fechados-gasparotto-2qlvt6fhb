import type { ResultadoCenario } from './comissoes.cenarios'
import {
  filtrarPorAtendimento,
  contarAtendimento,
  validarDataAtendimento,
  atendimentoNoPeriodo,
} from './contratosAtendimento'

export function runCenariosContratosAtendimento(): ResultadoCenario[] {
  const resultados: ResultadoCenario[] = []
  const teste = (cenario: string, fn: () => boolean) => {
    try {
      const ok = fn()
      resultados.push({
        cenario,
        ok,
        detalhe: ok ? 'Critério confirmado.' : 'Critério não atendido.',
      })
    } catch (e) {
      resultados.push({ cenario, ok: false, detalhe: String(e) })
    }
  }
  const registro = (nome: string, datendimento: string | null) => ({
    id: nome,
    nome,
    datendimento,
  })
  const base = [
    registro('A', '2026-06-10'),
    registro('B', '2026-06-30'),
    registro('C', '2026-07-15'),
    registro('D', null),
    registro('E', ''),
  ]

  // AT-A — sem período ativo: todos visíveis (mesmo sem data)
  teste('AT-A — sem período ativo todos os registros permanecem', () => {
    return (
      filtrarPorAtendimento(base, { inicial: '', final: '' }).length === 5 &&
      filtrarPorAtendimento(base, { inicial: null, final: null }).length === 5
    )
  })

  // AT-B — intervalo inclusivo nas duas pontas
  teste('AT-B — limites inclusivos (10/06 e 30/06 entram)', () => {
    const r = filtrarPorAtendimento(base, { inicial: '2026-06-10', final: '2026-06-30' })
    return r.length === 2 && r.every((c) => c.nome === 'A' || c.nome === 'B')
  })

  // AT-C — apenas data inicial (a partir de)
  teste('AT-C — só data inicial: a partir de 30/06', () => {
    const r = filtrarPorAtendimento(base, { inicial: '2026-06-30', final: '' })
    return r.length === 2 && r.every((c) => c.nome === 'B' || c.nome === 'C')
  })

  // AT-D — apenas data final (até)
  teste('AT-D — só data final: até 10/06', () => {
    const r = filtrarPorAtendimento(base, { inicial: '', final: '2026-06-10' })
    return r.length === 1 && r[0].nome === 'A'
  })

  // AT-E — sem data sai do resultado com período ativo
  teste('AT-E — sem datendimento fora do resultado com período ativo', () => {
    const r = filtrarPorAtendimento(base, { inicial: '2026-06-01', final: '2026-08-31' })
    return r.length === 3 && !r.some((c) => c.nome === 'D' || c.nome === 'E')
  })

  // AT-F — data no formato PocketBase ("YYYY-MM-DD HH:mm:ss.sssZ")
  teste('AT-F — data PocketBase normalizada para civil', () => {
    const r = filtrarPorAtendimento([registro('X', '2026-06-10 12:00:00.000Z')], {
      inicial: '2026-06-01',
      final: '2026-06-30',
    })
    return r.length === 1 && r[0].nome === 'X'
  })

  // AT-G — valor inválido é tratado como sem data
  teste('AT-G — valor inválido tratado como sem data', () => {
    return (
      filtrarPorAtendimento([registro('Y', 'não-é-data')], {
        inicial: '2026-01-01',
        final: '2026-12-31',
      }).length === 0
    )
  })

  // AT-H — contagem: total, dentro e semData
  teste('AT-H — contagem no formato do usuário (X, dos quais Y, Z sem data)', () => {
    const c = contarAtendimento(base, { inicial: '2026-06-01', final: '2026-06-30' })
    return c !== null && c.total === 5 && c.dentro === 2 && c.semData === 2
  })

  // AT-I — contagem nula quando o período está inativo
  teste('AT-I — contagem ausente com período inativo', () => {
    return contarAtendimento(base, { inicial: '', final: '' }) === null
  })

  // AT-J — período ativo com apenas uma das datas conta sobre a mesma base
  teste('AT-J — só data final: contagem consistente', () => {
    const c = contarAtendimento(base, { inicial: '', final: '2026-07-15' })
    return c !== null && c.total === 5 && c.dentro === 3 && c.semData === 2
  })

  // AT-K — período de um único dia, data igual entra
  teste('AT-K — dia único inclusivo', () => {
    const r = filtrarPorAtendimento(base, { inicial: '2026-06-30', final: '2026-06-30' })
    return r.length === 1 && r[0].nome === 'B'
  })

  // AT-L — atendimentoNoPeriodo: sem data nunca atende, mesmo com limite vazio
  teste('AT-L — sem data nunca atende ao período ativo', () => {
    return (
      !atendimentoNoPeriodo(null, { inicial: '', final: '' }) &&
      !atendimentoNoPeriodo(undefined, { inicial: '2026-01-01', final: '' })
    )
  })

  // AT-M — validação: datas iguais aceitas; início posterior recusado; vazio ok
  teste('AT-M — validação aceita datas iguais e recusa início posterior', () => {
    const iguais = validarDataAtendimento('2026-06-10', '2026-06-10')
    const vazio = validarDataAtendimento('', '2026-06-10') && validarDataAtendimento(null, null)
    const posterior = !validarDataAtendimento('2026-06-11', '2026-06-10')
    const contratoVazio = validarDataAtendimento('2026-06-11', '')
    // Data PocketBase comparada por civil (ignora hora/offset)
    const pocket = validarDataAtendimento('2026-06-10 12:00:00.000Z', '2026-06-10 08:00:00.000Z')
    return iguais && vazio && posterior && contratoVazio && pocket
  })

  // AT-N — formato civil de saída permanece "YYYY-MM-DD" (comparação lexicográfica)
  teste('AT-N — base filtrada preserva os registros originais', () => {
    const r = filtrarPorAtendimento(base, { inicial: '2026-06-01', final: '2026-06-30' })
    return r[0] === base[0] && r[1] === base[1]
  })

  return resultados
}
