// B3.1 — validação server-side antes de qualquer registro de pagamento.
// Toda a lógica vive DENTRO do callback (pool JSVM do PocketBase executa cada
// handler como programa isolado; helpers de topo de arquivo não são acessíveis).
onRecordCreateExecute(function (e) {
  // Validação pura do registro financeiro. Não calcula folha nem realiza pagamentos.
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9]{1,30}$/.test(v)
  const dinheiro = (v) => Number.isSafeInteger(v) && Math.abs(v) <= 100000000000
  const naoNeg = (v) => dinheiro(v) && v >= 0
  const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  const civil = (v) => {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
    const [a, m, d] = v.split('-').map(Number)
    return (
      a >= 1900 &&
      a <= 2999 &&
      m >= 1 &&
      m <= 12 &&
      d >= 1 &&
      d <= new Date(Date.UTC(a, m, 0)).getUTCDate()
    )
  }
  const hojeBR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
  const exigir = (cond, msg) => {
    if (!cond) throw new Error(msg)
  }
  const texto = (v, min, max) =>
    typeof v === 'string' && v === v.trim() && v.length >= min && v.length <= max
  const canon = (v) =>
    Array.isArray(v)
      ? '[' + v.map(canon).join(',') + ']'
      : obj(v)
        ? '{' +
          Object.keys(v)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canon(v[k]))
            .join(',') +
          '}'
        : JSON.stringify(v)
  const descontoInssValido = (politica, calculado, descontado, deducaoIrrf) =>
    naoNeg(calculado) &&
    naoNeg(descontado) &&
    deducaoIrrf === descontado &&
    (politica === undefined
      ? calculado === descontado
      : obj(politica) &&
        Object.keys(politica).length === 1 &&
        texto(politica.justificativa, 5, 500) &&
        descontado === 0)
  const ativos = (hist) => {
    const anulados = new Set(hist.filter((e) => e.tipo === 'anulacao').map((e) => e.alvo))
    return hist.filter((e) => e.tipo !== 'anulacao' && !anulados.has(e.id))
  }
  function validarEvento(e, hist) {
    exigir(
      idOk(e.vinculo_id) &&
        idOk(e.funcionario_id) &&
        Number.isInteger(e.ano) &&
        e.ano >= 1900 &&
        e.ano <= 2999,
      'Identidade ou ano inválido.',
    )
    exigir(
      texto(e.operacao, 16, 80) && /^[a-zA-Z0-9-]+$/.test(e.operacao),
      'Identificador de operação inválido.',
    )
    exigir(
      e.numero === hist.length + 1 &&
        e.anterior === (hist.length ? hist[hist.length - 1].id : 'base'),
      'Histórico mudou. Atualize e confira novamente.',
    )
    exigir(
      hist.every(
        (x) =>
          x.vinculo_id === e.vinculo_id &&
          x.funcionario_id === e.funcionario_id &&
          x.ano === e.ano &&
          x.operacao !== e.operacao,
      ),
      'Histórico ou operação duplicada.',
    )
    exigir(
      civil(e.data_efetiva) &&
        e.data_efetiva <= hojeBR() &&
        Number(e.data_efetiva.slice(0, 4)) >= e.ano,
      'Data efetiva inválida ou futura.',
    )
    exigir(
      dinheiro(e.valor_centavos) &&
        texto(e.motivo, 5, 2000) &&
        obj(e.dados) &&
        e.dados.versao === 1 &&
        e.dados.confirmado === true &&
        texto(e.dados.nome, 1, 150),
      'Valor, motivo ou dados inválidos.',
    )
    const a = ativos(hist),
      ad = a.filter((x) => x.tipo === 'adiantamento'),
      q = a.find((x) => x.tipo === 'quitacao'),
      aj = a.find((x) => x.tipo === 'ajuste')
    const total = ad.reduce((s, x) => s + x.valor_centavos, 0)
    exigir(naoNeg(total), 'Total de adiantamentos fora do limite.')
    if (e.tipo === 'anulacao') {
      const alvo = a.find((x) => x.id === e.alvo)
      exigir(
        alvo &&
          e.valor_centavos === 0 &&
          e.dados.memoria === null &&
          e.data_efetiva >= alvo.data_efetiva,
        'Registro a anular inválido.',
      )
      exigir(
        !(alvo.tipo === 'adiantamento' && q) && !(alvo.tipo === 'quitacao' && aj),
        'Anule primeiro o registro dependente.',
      )
      return
    }
    exigir(e.alvo === '', 'Alvo permitido apenas na anulação administrativa.')
    if (e.tipo === 'adiantamento') {
      exigir(
        !q &&
          e.valor_centavos > 0 &&
          naoNeg(total + e.valor_centavos) &&
          e.data_efetiva.slice(0, 4) === String(e.ano),
        'Adiantamento inválido ou quitação já registrada.',
      )
      exigir(
        !ad.some((x) => x.valor_centavos === e.valor_centavos && x.data_efetiva === e.data_efetiva),
        'Já existe adiantamento ativo de mesmo valor e data. Confira o histórico.',
      )
      const m = e.dados.memoria
      if (m !== null) {
        exigir(
          obj(m) &&
            m.ano === e.ano &&
            m.naoDefinitivo === false &&
            obj(m.memoria) &&
            m.memoria.anoReferencia === e.ano,
          'Memória da primeira parcela incompleta.',
        )
        const r = m.memoria.rubricas
        exigir(
          obj(r) &&
            [r.fixaCentavos, r.comissaoCentavos, r.dsrCentavos].every(naoNeg) &&
            naoNeg(m.totalPrimeiraParcelaCentavos) &&
            m.totalPrimeiraParcelaCentavos ===
              r.fixaCentavos + r.comissaoCentavos + r.dsrCentavos &&
            m.memoria.totalPrimeiraParcelaCentavos === m.totalPrimeiraParcelaCentavos,
          'Memória da primeira parcela inconsistente.',
        )
      }
      if (m === null || m.totalPrimeiraParcelaCentavos !== e.valor_centavos)
        exigir(
          texto(e.dados.justificativaDivergencia, 5, 2000),
          'Justifique o valor histórico sem memória ou divergente do cálculo.',
        )
      return
    }
    if (e.tipo === 'quitacao') {
      exigir(
        !q && !aj && e.valor_centavos >= 0 && ad.every((x) => x.data_efetiva <= e.data_efetiva),
        'Quitação já registrada ou data anterior a adiantamento.',
      )
      const d = e.dados,
        m = d.memoria,
        r = m && m.remuneracao,
        t = m && m.memoriaTributaria,
        rm = r && r.memoria
      exigir(
        obj(m) &&
          m.matematicamenteCompleto === true &&
          obj(r) &&
          r.ano === e.ano &&
          r.naoDefinitivo === false &&
          obj(rm) &&
          rm.anoReferencia === e.ano &&
          obj(t) &&
          t.definitivo === true,
        'Quitação exige memória integral completa.',
      )
      exigir(
        [
          m.brutoCentavos,
          m.inssCentavos,
          m.irrfCentavos,
          m.saldoLiquidoSimuladoCentavos,
          m.liquidoSemAdiantamentosCentavos,
          m.totalAdiantamentosSimuladosCentavos,
        ].every(naoNeg),
        'Valores de quitação inválidos.',
      )
      const rub = rm.rubricas,
        som = rm.totais
      exigir(
        obj(rub) &&
          obj(som) &&
          [
            rub.fixaCentavos,
            rub.comissaoCentavos,
            rub.dsrCentavos,
            som.comissaoCentavos,
            som.dsrCentavos,
          ].every(naoNeg) &&
          rm.divisores.reflexoVariaveis === 11 &&
          rm.decimoTerceiroBrutoCentavos === m.brutoCentavos &&
          rub.fixaCentavos + rub.comissaoCentavos + rub.dsrCentavos === m.brutoCentavos,
        'Memória remuneratória inconsistente.',
      )
      exigir(
        t.baseIntegralCentavos === m.brutoCentavos &&
          t.competenciaTributaria === String(e.ano) + '-12' &&
          t.inss &&
          descontoInssValido(
            t.semDescontoInss,
            t.inss.totalInssCentavos,
            m.inssCentavos,
            t.irrf?.deducoesLegais?.inssCentavos,
          ) &&
          t.irrf &&
          t.irrf.irrfFinalCentavos === m.irrfCentavos &&
          obj(t.irrf.deducoesLegais) &&
          naoNeg(t.irrf.deducoesLegais.dependentesQuantidade) &&
          naoNeg(t.irrf.deducoesLegais.outrasCentavos),
        'Memória tributária inconsistente.',
      )
      exigir(
        Array.isArray(d.adiantamentosIds) &&
          canon(d.adiantamentosIds) === canon(ad.map((x) => x.id)) &&
          d.semAdiantamentosConfirmado === (ad.length === 0),
        'Confirme expressamente os adiantamentos reais, inclusive ausência.',
      )
      exigir(
        Array.isArray(t.adiantamentos) &&
          t.adiantamentos.length === ad.length &&
          t.adiantamentos.every((v, i) => v.valorCentavos === ad[i].valor_centavos) &&
          t.totalAdiantamentosCentavos === total &&
          m.totalAdiantamentosSimuladosCentavos === total,
        'Adiantamentos não correspondem aos registros ativos.',
      )
      exigir(
        m.liquidoSemAdiantamentosCentavos === m.brutoCentavos - m.inssCentavos - m.irrfCentavos &&
          m.saldoLiquidoSimuladoCentavos === m.liquidoSemAdiantamentosCentavos - total &&
          t.saldoLiquidoCentavos === m.saldoLiquidoSimuladoCentavos &&
          e.valor_centavos === m.saldoLiquidoSimuladoCentavos,
        'Valor efetivo deve corresponder ao saldo da quitação.',
      )
      const tabela = d.tabela,
        ref = t.tabelaAplicavel
      exigir(
        obj(tabela) &&
          obj(ref) &&
          ['id', 'versao', 'competenciaInicio', 'competenciaFim'].every(
            (k) => tabela[k] === ref[k],
          ) &&
          tabela.competenciaInicio <= t.competenciaTributaria &&
          tabela.competenciaFim >= t.competenciaTributaria &&
          obj(tabela.inss) &&
          obj(tabela.irrf),
        'Tabela tributária integral obrigatória.',
      )
      return
    }
    if (e.tipo === 'ajuste') {
      exigir(
        q && !aj && e.data_efetiva >= q.data_efetiva && e.dados.quitacaoId === q.id,
        'Ajuste exige quitação ativa e não pode ser duplicado.',
      )
      const d = e.dados,
        m = d.memoria,
        t = m && m.memoriaTributaria,
        r = m && m.memoriaRemuneratoria,
        qm = q.dados.memoria
      exigir(
        obj(m) &&
          m.ano === e.ano &&
          m.matematicamenteCompleto === true &&
          obj(t) &&
          t.definitivo === true &&
          obj(r) &&
          r.definitivo === true &&
          r.dezembroInformado === true &&
          civil(m.dataReferenciaYmd) &&
          m.dataReferenciaYmd >= String(e.ano) + '-12-31' &&
          m.dataReferenciaYmd <= hojeBR() &&
          e.data_efetiva >= String(e.ano) + '-12-31',
        'Ajuste exige memória completa de dezembro.',
      )
      exigir(
        [
          m.ajusteBrutoCentavos,
          m.diferencaInssCentavos,
          m.diferencaIrrfCentavos,
          m.ajusteLiquidoSimuladoCentavos,
        ].every(dinheiro) &&
          [
            m.brutoOriginalCentavos,
            m.brutoRevisadoCentavos,
            m.inssRevisadoCentavos,
            m.irrfRevisadoCentavos,
          ].every(naoNeg),
        'Valores de ajuste inválidos.',
      )
      exigir(
        m.brutoOriginalCentavos === qm.brutoCentavos &&
          t.inssAnteriorCentavos === qm.inssCentavos &&
          t.irrfAnteriorCentavos === qm.irrfCentavos &&
          m.brutoRevisadoCentavos === m.brutoOriginalCentavos + m.ajusteBrutoCentavos &&
          m.diferencaInssCentavos === m.inssRevisadoCentavos - qm.inssCentavos &&
          m.diferencaIrrfCentavos === m.irrfRevisadoCentavos - qm.irrfCentavos &&
          r.ajusteBrutoCentavos === m.ajusteBrutoCentavos &&
          t.ajusteLiquidoCentavos === m.ajusteLiquidoSimuladoCentavos &&
          m.ajusteLiquidoSimuladoCentavos ===
            m.ajusteBrutoCentavos - m.diferencaInssCentavos - m.diferencaIrrfCentavos &&
          e.valor_centavos === m.ajusteLiquidoSimuladoCentavos,
        'Ajuste não corresponde ao fechamento original.',
      )
      const rm = qm.remuneracao.memoria,
        ra = r.reflexosAnteriores
      exigir(
        ra.comissao.somaCentavos === rm.totais.comissaoCentavos &&
          ra.comissao.reflexoCentavos === rm.rubricas.comissaoCentavos &&
          ra.comissao.divisor === 11 &&
          ra.dsr.somaCentavos === rm.totais.dsrCentavos &&
          ra.dsr.reflexoCentavos === rm.rubricas.dsrCentavos &&
          ra.dsr.divisor === 11,
        'Reflexos anteriores não correspondem à quitação.',
      )
      exigir(
        t.inssRevisado &&
          descontoInssValido(
            t.semDescontoInss,
            t.inssRevisado.totalInssCentavos,
            m.inssRevisadoCentavos,
            t.irrfRevisado?.deducoesLegais?.inssCentavos,
          ) &&
          canon(t.semDescontoInss ?? null) ===
            canon(qm.memoriaTributaria.semDescontoInss ?? null) &&
          t.irrfRevisado &&
          t.irrfRevisado.irrfFinalCentavos === m.irrfRevisadoCentavos &&
          obj(t.irrfRevisado.deducoesLegais) &&
          t.irrfRevisado.deducoesLegais.dependentesQuantidade ===
            qm.memoriaTributaria.irrf.deducoesLegais.dependentesQuantidade &&
          t.irrfRevisado.deducoesLegais.outrasCentavos ===
            qm.memoriaTributaria.irrf.deducoesLegais.outrasCentavos,
        'Premissas do ajuste devem corresponder à quitação.',
      )
      exigir(
        canon(d.tabela) === canon(q.dados.tabela) &&
          t.tabelaAplicavel &&
          t.tabelaAplicavel.id === d.tabela.id &&
          t.tabelaAplicavel.versao === d.tabela.versao,
        'Ajuste regular utiliza a tabela congelada na quitação.',
      )
      exigir(
        d.natureza ===
          (e.valor_centavos < 0
            ? 'compensacao_confirmada'
            : e.valor_centavos === 0
              ? 'sem_movimento'
              : 'pagamento_confirmado'),
        'Natureza do ajuste deve refletir o evento efetivamente realizado.',
      )
      return
    }
    throw new Error('Tipo de evento inválido.')
  }
  const ler = (r) => ({
    id: r.id,
    vinculo_id: r.getString('vinculo_id'),
    funcionario_id: r.getString('funcionario_id'),
    ano: r.getInt('ano'),
    numero: r.getInt('numero'),
    anterior: r.getString('anterior'),
    operacao: r.getString('operacao'),
    tipo: r.getString('tipo'),
    alvo: r.getString('alvo'),
    data_efetiva: r.getString('data_efetiva'),
    valor_centavos: r.getFloat('valor_centavos'),
    motivo: r.getString('motivo'),
    dados: JSON.parse(r.getString('dados')),
  })
  try {
    const novo = ler(e.record)
    const v = e.app.findRecordById('cc_participantes', novo.vinculo_id)
    const f = v.getString('funcionario'),
      c = v.getString('colaborador')
    exigir(
      (f === novo.funcionario_id && !c) || (c === novo.funcionario_id && !f),
      'Vínculo não corresponde à identidade financeira.',
    )
    exigir(idOk(novo.funcionario_id) && Number.isInteger(novo.ano), 'Identidade inválida.')
    const hs = e.app
      .findRecordsByFilter(
        'cc_eventos_13o',
        'funcionario_id = {:f} && ano = {:a}',
        'numero',
        0,
        0,
        { f: novo.funcionario_id, a: novo.ano },
      )
      .map(ler)
    hs.forEach((r, i) => validarEvento(r, hs.slice(0, i)))
    validarEvento(novo, hs)
    if (novo.tipo === 'quitacao') {
      const ed = e.app.findRecordsByFilter('cc_revisoes_tributos_13o', '', '-numero', 1, 0)
      const ts = ed.length
        ? JSON.parse(ed[0].getString('dados'))
        : e.app
            .findRecordsByFilter('cc_tabelas_tributos_13o', '', 'competencia_inicio', 0, 0)
            .map((r) => JSON.parse(r.getString('dados')))
      const comp = String(novo.ano) + '-12',
        aplicaveis = ts.filter((t) => t.competenciaInicio <= comp && t.competenciaFim >= comp)
      exigir(
        aplicaveis.length === 1 && canon(aplicaveis[0]) === canon(novo.dados.tabela),
        'Tabela tributária ativa mudou ou está ausente. Atualize os cálculos.',
      )
    }
  } catch (err) {
    throw new BadRequestError(String(err.message || err))
  }
  e.next()
}, 'cc_eventos_13o')
onRecordUpdateExecute(function (e) {
  throw new BadRequestError('Evento financeiro imutável; registre uma anulação administrativa.')
}, 'cc_eventos_13o')
onRecordDeleteExecute(function (e) {
  throw new BadRequestError('Evento financeiro imutável; registre uma anulação administrativa.')
}, 'cc_eventos_13o')
