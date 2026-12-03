// B2c.3B.1 — validação de cada edição, cadeia e preservação de identidade.
onRecordCreateExecute(function (e) {
  /** B2c.1: validação estrutural das tabelas do motor existente, sem banco. */
  const objeto = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null)
  const inteiro = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
  const positivo = (v) => inteiro(v) && v > 0
  const texto = (v) => typeof v === 'string' && v.trim().length > 0 && v === v.trim()
  const competencia = (v) => typeof v === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(v)
  const aliquota = (v) => inteiro(v) && v <= 1000
  /** Não corrige, ordena, arredonda, converte ou completa valores silenciosamente. */
  function validarTabelaTributos13o(dado) {
    const t = objeto(dado)
    if (!t) return { ok: false, erros: ['Tabela inválida.'] }
    const erros = []
    const exigir = (condicao, msg) => {
      if (!condicao) erros.push(msg)
    }
    exigir(texto(t.id), 'Identificador obrigatório.')
    exigir(texto(t.versao), 'Versão obrigatória.')
    exigir(competencia(t.competenciaInicio), 'Competência inicial inválida.')
    exigir(competencia(t.competenciaFim), 'Competência final inválida.')
    if (competencia(t.competenciaInicio) && competencia(t.competenciaFim))
      exigir(t.competenciaInicio <= t.competenciaFim, 'Vigência invertida.')
    exigir(
      Array.isArray(t.referencias) && t.referencias.length > 0 && t.referencias.every(texto),
      'Informe as referências da tabela.',
    )
    const inss = objeto(t.inss)
    if (!inss) erros.push('INSS inválido.')
    else {
      exigir(positivo(inss.tetoCentavos), 'Teto do INSS deve ser positivo, em centavos inteiros.')
      const faixas = inss.faixas
      if (!Array.isArray(faixas) || faixas.length === 0) erros.push('Informe as faixas do INSS.')
      else {
        let anterior = 0
        let taxaAnterior = 0
        faixas.forEach((item, i) => {
          const f = objeto(item)
          if (!f) {
            erros.push(`INSS: faixa ${i + 1} inválida.`)
            return
          }
          const limite = f.limiteCentavos
          const taxa = f.aliquotaPermil
          const ultima = i === faixas.length - 1
          if (limite === null) exigir(ultima, 'INSS: apenas a última faixa pode ter limite aberto.')
          else if (positivo(limite)) {
            exigir(limite > anterior, 'INSS: limites devem ser estritamente crescentes.')
            if (positivo(inss.tetoCentavos))
              exigir(
                ultima ? limite === inss.tetoCentavos : limite < inss.tetoCentavos,
                'INSS: faixas devem cobrir exatamente até o teto.',
              )
            anterior = limite
          } else erros.push('INSS: limite inválido.')
          if (ultima && limite === null && positivo(inss.tetoCentavos))
            exigir(inss.tetoCentavos > anterior, 'INSS: última faixa sem intervalo até o teto.')
          if (!aliquota(taxa)) erros.push('INSS: alíquota inválida em permil.')
          else {
            exigir(taxa >= taxaAnterior, 'INSS: alíquotas devem ser não decrescentes.')
            taxaAnterior = taxa
          }
        })
      }
    }
    const irrf = objeto(t.irrf)
    if (!irrf) erros.push('IRRF inválido.')
    else {
      exigir(inteiro(irrf.isencaoAteCentavos), 'IRRF: isenção inválida.')
      exigir(inteiro(irrf.valorDependenteCentavos), 'IRRF: dedução por dependente inválida.')
      exigir(inteiro(irrf.descontoSimplificadoCentavos), 'IRRF: desconto simplificado inválido.')
      const faixas = irrf.faixas
      if (!Array.isArray(faixas) || faixas.length === 0) erros.push('Informe as faixas do IRRF.')
      else {
        let anterior = inteiro(irrf.isencaoAteCentavos) ? irrf.isencaoAteCentavos : 0
        let taxaAnterior = 0
        faixas.forEach((item, i) => {
          const f = objeto(item)
          if (!f) {
            erros.push(`IRRF: faixa ${i + 1} inválida.`)
            return
          }
          const limite = f.limiteCentavos
          const taxa = f.aliquotaPermil
          const ultima = i === faixas.length - 1
          if (ultima) exigir(limite === null, 'IRRF: última faixa deve ter limite aberto.')
          else if (positivo(limite)) {
            exigir(
              limite > anterior,
              'IRRF: limites devem ser estritamente crescentes acima da isenção.',
            )
            anterior = limite
          } else erros.push('IRRF: limite inválido ou aberto antes da última faixa.')
          if (!aliquota(taxa)) erros.push('IRRF: alíquota inválida em permil.')
          else {
            exigir(taxa >= taxaAnterior, 'IRRF: alíquotas devem ser não decrescentes.')
            taxaAnterior = taxa
          }
          exigir(inteiro(f.parcelaDeduzirCentavos), 'IRRF: parcela a deduzir inválida.')
        })
      }
    }
    const r = objeto(t.reducao)
    if (!r) erros.push('Parâmetros de redução do IRRF inválidos.')
    else {
      for (const k of [
        'faixa1AteCentavos',
        'faixa1MaximoCentavos',
        'faixa2AteCentavos',
        'faixa2ParcelaCentavos',
        'faixa2CoeficienteNumerador',
      ])
        exigir(inteiro(r[k]), `Redução: ${k} inválido.`)
      exigir(
        positivo(r.faixa2CoeficienteDenominador),
        'Redução: denominador deve ser inteiro positivo.',
      )
      if (inteiro(r.faixa1AteCentavos) && inteiro(r.faixa2AteCentavos))
        exigir(r.faixa2AteCentavos >= r.faixa1AteCentavos, 'Redução: limites invertidos.')
    }
    if (erros.length) return { ok: false, erros }
    // Cópia independente dos dados de entrada. O contrato já foi conferido acima.
    return { ok: true, tabela: JSON.parse(JSON.stringify(t)) }
  }

  // Catálogos completos, validados sem ordenar ou alterar os dados gravados.
  function validarCatalogo(dados) {
    if (!Array.isArray(dados) || dados.length < 1 || dados.length > 200)
      throw new BadRequestError('Catálogo deve conter de 1 a 200 tabelas.')
    const tabelas = dados.map((t) => {
      const v = validarTabelaTributos13o(t)
      if (!v.ok) throw new BadRequestError(v.erros.join(' '))
      if (t.id.length > 120 || t.versao.length > 120)
        throw new BadRequestError('Identificação extensa demais.')
      return v.tabela
    })
    for (let i = 0; i < tabelas.length; i++)
      for (let j = i + 1; j < tabelas.length; j++) {
        const a = tabelas[i],
          b = tabelas[j]
        if (a.id === b.id || a.versao === b.versao)
          throw new BadRequestError('Identificação duplicada.')
        if (a.competenciaInicio <= b.competenciaFim && b.competenciaInicio <= a.competenciaFim)
          throw new BadRequestError('Vigências sobrepostas.')
      }
    return tabelas
  }
  const canon = (x) =>
    Array.isArray(x)
      ? '[' + x.map(canon).join(',') + ']'
      : x !== null && typeof x === 'object'
        ? '{' +
          Object.keys(x)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canon(x[k]))
            .join(',') +
          '}'
        : JSON.stringify(x)
  const mes = (s) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1
  const ordenado = (ts) =>
    ts.slice().sort((a, b) => a.competenciaInicio.localeCompare(b.competenciaInicio))
  function cobertura(antes, depois) {
    const novo = ordenado(depois)
    for (const t of antes) {
      let p = mes(t.competenciaInicio),
        fim = mes(t.competenciaFim)
      for (const n of novo) {
        if (mes(n.competenciaFim) < p) continue
        if (mes(n.competenciaInicio) > p) break
        p = mes(n.competenciaFim) + 1
        if (p > fim) break
      }
      if (p <= fim)
        throw new BadRequestError(
          'A revisão deve preservar a cobertura do catálogo inicial de 2026.',
        )
    }
  }
  const porId = new Map(),
    porVersao = new Map()
  function registrarIdentidades(ts) {
    for (const t of ts) {
      const assinatura = canon(t)
      if (
        (porId.has(t.id) && porId.get(t.id) !== assinatura) ||
        (porVersao.has(t.versao) && porVersao.get(t.versao) !== assinatura)
      )
        throw new BadRequestError('Tabela revisada exige novo identificador e nova versão.')
      porId.set(t.id, assinatura)
      porVersao.set(t.versao, assinatura)
    }
  }
  const base = validarCatalogo(
    e.app
      .findRecordsByFilter('cc_tabelas_tributos_13o', '', 'competencia_inicio', 0, 0)
      .map((r) => {
        const t = JSON.parse(r.getString('dados'))
        if (
          t.id !== r.getString('chave') ||
          t.versao !== r.getString('versao') ||
          t.competenciaInicio !== r.getString('competencia_inicio') ||
          t.competenciaFim !== r.getString('competencia_fim')
        )
          throw new BadRequestError('Base tributária inconsistente.')
        return t
      }),
  )
  if (!base.some((t) => t.id === 'tributos-13o-2026'))
    throw new BadRequestError('Tabela inicial ausente.')
  let atual = base,
    cabeca = 'base',
    numero = 0
  registrarIdentidades(base)
  const historico = e.app.findRecordsByFilter('cc_revisoes_tributos_13o', '', 'numero', 0, 0)
  for (const r of historico) {
    if (r.getInt('numero') !== numero + 1 || r.getString('anterior') !== cabeca)
      throw new BadRequestError('Histórico de revisões inconsistente.')
    const ts = validarCatalogo(JSON.parse(r.getString('dados')))
    const motivoHistorico = r.getString('motivo')
    if (
      motivoHistorico !== motivoHistorico.trim() ||
      motivoHistorico.length < 5 ||
      motivoHistorico.length > 2000 ||
      canon(ordenado(atual)) === canon(ordenado(ts))
    )
      throw new BadRequestError('Histórico de revisões inconsistente.')
    cobertura(base, ts)
    registrarIdentidades(ts)
    atual = ts
    cabeca = r.id
    numero++
  }
  const r = e.record,
    motivo = r.getString('motivo')
  if (r.getInt('numero') !== numero + 1 || r.getString('anterior') !== cabeca)
    throw new BadRequestError('O catálogo mudou. Atualize e revise novamente.')
  if (motivo !== motivo.trim() || motivo.length < 5 || motivo.length > 2000)
    throw new BadRequestError('Informe o motivo da revisão (5 a 2000 caracteres).')
  const novo = validarCatalogo(JSON.parse(r.getString('dados')))
  cobertura(base, novo)
  registrarIdentidades(novo)
  if (canon(ordenado(atual)) === canon(ordenado(novo)))
    throw new BadRequestError('Não há alterações no catálogo.')
  e.next()
}, 'cc_revisoes_tributos_13o')

onRecordUpdateExecute(function () {
  throw new BadRequestError('Revisão imutável.')
}, 'cc_revisoes_tributos_13o')

onRecordDeleteExecute(function () {
  throw new BadRequestError('Revisão imutável.')
}, 'cc_revisoes_tributos_13o')
