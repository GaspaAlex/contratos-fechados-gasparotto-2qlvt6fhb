// F3B v1 — bundle isolado. Não depende de BigInt do JSVM.
// Motores originais intactos; aritmética do bundle limitada a inteiros seguros.
// JSVM: todo helper fica dentro do callback, INDENTADO (+2) — o deployer trata
// declarações na coluna 0 como topo de arquivo e recusa o deploy.
onRecordCreateExecute(function (e) {
  const inteiroSeguro = (n) => {
    if (!Number.isSafeInteger(n)) throw new Error('Aritmética fora do intervalo seguro')
    return n
  }
  const mul = (a, b) => inteiroSeguro(inteiroSeguro(a) * inteiroSeguro(b))
  const sub = (a, b) => inteiroSeguro(inteiroSeguro(a) - inteiroSeguro(b))
  const truncDiv = (n, d) => {
    inteiroSeguro(n)
    inteiroSeguro(d)
    if (d <= 0) throw new Error('Divisor inválido')
    return (n - (n % d)) / d
  }
  const half = (n, d) => {
    inteiroSeguro(n)
    inteiroSeguro(d)
    if (d <= 0) return 0
    const a = Math.abs(n),
      q = truncDiv(a, d),
      r = a % d
    return Math.sign(n) * inteiroSeguro(q + (r >= d - r ? 1 : 0))
  }
  // Equivalente a ?? sem depender desse operador no JSVM; não trata 0/false/'' como ausentes.
  const seNulo = (v, padrao) => (v === null || v === undefined ? padrao : v)
  const mods = {}
  const dep = (n) => {
    if (!Object.prototype.hasOwnProperty.call(mods, n)) throw new Error('Dependência inválida')
    return mods[n]
  }
  mods['./ccFeriasDireitos'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.dataValida = dataValida
    exports.somarDias = somarDias
    exports.diferencaDias = diferencaDias
    exports.diasCorridos = diasCorridos
    exports.aniversario = aniversario
    exports.gerarPeriodos = gerarPeriodos
    exports.direitoClt = direitoClt
    exports.direitoAnual = direitoAnual
    exports.limiteAbono = limiteAbono
    exports.sobrepostos = sobrepostos
    exports.distribuirCompetencias = distribuirCompetencias
    exports.validarHistorico = validarHistorico
    exports.apurarSaldo = apurarSaldo
    exports.fracionamentoIndividual = fracionamentoIndividual
    exports.validarInicioFerias = validarInicioFerias
    exports.prazosFerias = prazosFerias
    exports.diasGozoForaPrazo = diasGozoForaPrazo
    exports.alertasDireitos = alertasDireitos
    exports.estimarProporcional = estimarProporcional
    exports.apurarDireitos = apurarDireitos
    const DIA = 86400000
    function falha(msg) {
      throw new Error(msg)
    }
    function inteiro(n, nome, min = 0, max = Number.MAX_SAFE_INTEGER) {
      if (!Number.isSafeInteger(n) || n < min || n > max) falha(`${nome} inválido`)
      return n
    }
    function motivo(s) {
      if (!s.trim()) falha('Justificativa obrigatória')
    }
    function idValido(s) {
      if (!s.trim()) falha('Identificador obrigatório')
    }
    function dataValida(s) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s.slice(0, 4) === '0000') return false
      const t = Date.parse(s + 'T00:00:00.000Z')
      return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s
    }
    function tempo(s) {
      if (!dataValida(s)) falha(`Data civil inválida: ${s}`)
      return Date.parse(s + 'T00:00:00.000Z')
    }
    function ymd(t) {
      const s = new Date(t).toISOString().slice(0, 10)
      if (!dataValida(s)) falha('Data fora do intervalo')
      return s
    }
    function somarDias(s, n) {
      inteiro(n, 'Dias', -3652500, 3652500)
      return ymd(tempo(s) + n * DIA)
    }
    function diferencaDias(a, b) {
      return (tempo(b) - tempo(a)) / DIA
    }
    function diasCorridos(inicio, fim) {
      const d = diferencaDias(inicio, fim) + 1
      if (d < 1) falha('Intervalo invertido')
      return d
    }
    /** Convenção explícita e isolada: aniversário em 29/02 inexistente -> 01/03.
     * Âncora original preservada, inclusive ao voltar a um ano bissexto. */
    function aniversario(origem, anos) {
      tempo(origem)
      inteiro(anos, 'Anos', 0, 9998)
      const ano = Number(origem.slice(0, 4)) + anos
      if (ano > 9999) falha('Ano fora do intervalo')
      const s = String(ano).padStart(4, '0') + origem.slice(4)
      return dataValida(s) ? s : s.slice(0, 4) + '-03-01'
    }
    /** Reinícios são fatos confirmados, não inferidos de faltas ou de recessos. Um
     * período interrompido é preservado e requer apuração explícita, sem gerar 30 dias.
     * O saldo proporcional decorrente de coletivas pertence à futura rotina específica. */
    function gerarPeriodos(admissao, referencia, reinicios = []) {
      tempo(admissao)
      tempo(referencia)
      const rs = [...reinicios].sort((a, b) => a.data.localeCompare(b.data))
      rs.forEach((r, i) => {
        tempo(r.data)
        motivo(r.justificativa)
        if (!['perda_confirmada', 'coletivas_confirmadas', 'correcao_confirmada'].includes(r.causa))
          falha('Causa de reinício inválida')
        if (r.data <= admissao || r.data > referencia || r.data === seNulo(rs[i - 1], {}).data)
          falha('Reinício inválido ou duplicado')
      })
      if (referencia < admissao) return []
      let ancora = admissao,
        inicio = admissao,
        ano = 0,
        ri = 0
      const saida = []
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
    function direitoClt(faltasInjustificadas) {
      const f = inteiro(faltasInjustificadas, 'Faltas')
      return f <= 5 ? 30 : f <= 14 ? 24 : f <= 23 ? 18 : f <= 32 ? 12 : 0
    }
    /** Direito ordinário integral; regime doméstico parcial exige base confirmada.
     * Não supõe faltas nem jornada: o chamador deve informar ou confirmar. */
    function direitoAnual(regime, faltas, diasDomesticoParcial) {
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
    function limiteAbono(direito) {
      return inteiro(direito, 'Direito', 0, 30) / 3
    }
    function sobrepostos(a, b) {
      diasCorridos(a.inicio, a.fim)
      diasCorridos(b.inicio, b.fim)
      return a.inicio <= b.fim && b.inicio <= a.fim
    }
    function distribuirCompetencias(intervalo) {
      diasCorridos(intervalo.inicio, intervalo.fim)
      const out = []
      let cursor = intervalo.inicio
      while (cursor <= intervalo.fim) {
        const competencia = cursor.slice(0, 7),
          y = Number(cursor.slice(0, 4)),
          m = Number(cursor.slice(5, 7))
        const proximo =
          m === 12
            ? `${String(y + 1).padStart(4, '0')}-01-01`
            : `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-01`
        const fim =
          intervalo.fim.slice(0, 7) === competencia ? intervalo.fim : somarDias(proximo, -1)
        out.push({ competencia, dias: diasCorridos(cursor, fim) })
        if (fim === intervalo.fim) break
        cursor = proximo
      }
      return out
    }
    const ativo = (r) => r.estado !== 'cancelado'
    /** Validação estrutural para o histórico de UM participante. Eventos históricos
     * sem datas permanecem na base confirmada; não devem também ser cadastrados como gozo. */
    function validarHistorico(h, periodos, referencia) {
      tempo(referencia)
      const chaves = new Set(periodos.map((p) => p.chave))
      const ids = new Set()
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
        if (e.estado === 'efetivado' && e.fim > referencia)
          falha('Gozo ou recesso ainda não encerrado')
        if (periodos.length && e.inicio < periodos[0].inicio) falha('Evento anterior à admissão')
      }
      for (const g of h.gozos.filter(ativo)) {
        const p = periodos.find((p) => p.chave === g.periodo)
        if (g.inicio < p.inicio) falha('Gozo anterior ao aquisitivo de origem')
        if (g.modalidade === 'individual' && (!p.inicioConcessivo || g.inicio < p.inicioConcessivo))
          falha('Gozo individual anterior à aquisição')
        if (!['individual', 'coletiva', 'historico'].includes(g.modalidade))
          falha('Modalidade inválida')
        if (g.modalidade === 'historico' && g.estado !== 'efetivado')
          falha('Histórico exige gozo efetivo')
        if (g.modalidade !== 'individual') motivo(seNulo(g.justificativa, ''))
      }
      const intervalos = [...h.gozos.filter(ativo), ...h.recessos.filter(ativo)]
      for (let i = 0; i < intervalos.length; i++)
        for (let j = i + 1; j < intervalos.length; j++)
          if (sobrepostos(intervalos[i], intervalos[j])) falha('Sobreposição de descanso')
      for (const a of h.abonos) inteiro(a.dias, 'Dias de abono', 1, 30)
      const usados = new Set()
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
    /** null = não apurado. Saldo legal nunca é alterado por ajuste administrativo. */
    function apurarSaldo(periodo, base, h) {
      if (base.estado === 'desconhecido' || periodo.estado !== 'adquirido') return null
      motivo(base.justificativa)
      const direito = inteiro(base.direito, 'Direito', 0, 30),
        ga = inteiro(base.gozoAnterior, 'Gozo anterior', 0, 30),
        aa = inteiro(base.abonoAnterior, 'Abono anterior', 0, 30)
      const gs = h.gozos.filter((g) => g.periodo === periodo.chave && ativo(g)),
        as = h.abonos.filter((a) => a.periodo === periodo.chave && ativo(a))
      const somaGozo = (e) =>
        gs.filter((g) => g.estado === e).reduce((s, g) => s + diasCorridos(g.inicio, g.fim), 0)
      const somaAbono = (e) =>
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
    function fracionamentoIndividual(regime, diasDeGozo, parcelas, concordancia) {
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
    function validarInicioFerias(inicio, feriados, diasDSR) {
      tempo(inicio)
      feriados.forEach(tempo)
      diasDSR.forEach((d) => inteiro(d, 'Dia semanal do DSR', 0, 6))
      return [1, 2].every((n) => {
        const d = somarDias(inicio, n)
        return !feriados.includes(d) && !diasDSR.includes(new Date(tempo(d)).getUTCDay())
      })
    }
    function prazosFerias(inicio, modalidade) {
      return {
        aviso: somarDias(inicio, modalidade === 'individual' ? -30 : -15),
        pagamento: somarDias(inicio, -2),
      }
    }
    function diasGozoForaPrazo(gozo, fimConcessivo) {
      diasCorridos(gozo.inicio, gozo.fim)
      tempo(fimConcessivo)
      if (gozo.fim <= fimConcessivo) return 0
      const inicio = gozo.inicio > fimConcessivo ? gozo.inicio : somarDias(fimConcessivo, 1)
      return diasCorridos(inicio, gozo.fim)
    }
    /** Todos os períodos são considerados. Histórico não confirmado nunca é
     * rotulado como férias vencidas. Reservas não equivalem a gozo efetivo. */
    function alertasDireitos(periodos, saldos, referencia) {
      tempo(referencia)
      const out = []
      const nivel = (n) => (n <= 30 ? 'critico' : n <= 60 ? 'atencao' : 'informativo')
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
          const d = diferencaDias(referencia, p.inicioConcessivo)
          if (d <= 90)
            out.push({
              periodo: p.chave,
              tipo: 'aquisicao',
              diasRestantes: d,
              urgencia: 'informativo',
            })
          continue
        }
        const d = diferencaDias(referencia, p.fimConcessivo),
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
        const ultimo = somarDias(p.fimConcessivo, 1 - s.saldoLegal)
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
    function estimarProporcional(inicio, ateExclusivo, direitoAnualDias) {
      tempo(inicio)
      tempo(ateExclusivo)
      inteiro(direitoAnualDias, 'Direito anual', 0, 30)
      if (ateExclusivo < inicio || ateExclusivo > aniversario(inicio, 1))
        falha('Intervalo proporcional inválido')
      const _a = inicio.split('-').map(Number),
        y = _a[0],
        m = _a[1],
        d = _a[2]
      const marco = (n) => {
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
    function apurarDireitos(admissao, referencia, bases, historico, reinicios = []) {
      const periodos = gerarPeriodos(admissao, referencia, reinicios)
      validarHistorico(historico, periodos, referencia)
      const chaves = new Set(periodos.map((p) => p.chave))
      for (const k of Object.keys(bases))
        if (!chaves.has(k)) falha('Base histórica sem período correspondente')
      const saldos = {}
      for (const p of periodos) {
        const saldo = apurarSaldo(p, seNulo(bases[p.chave], { estado: 'desconhecido' }), historico)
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
  })(mods['./ccFeriasDireitos'], dep)
  mods['./ccTributosDecimo'] = {}
  ;(function (exports, require) {
    'use strict'
    /**
     * BUILD B1c — MOTOR TRIBUTÁRIO DO 13º SALÁRIO
     * ========================================================================
     * Biblioteca PURA (sem banco, sem interface, sem persistência) — continua
     * o motor do 13º (ccDecimoTerceiro.ts, B1a/B1b) com a camada TRIBUTÁRIA:
     *
     *  - INSS DO EMPREGADO (tabela 2026 — Portaria Interministerial MPS/MF nº
     *    13/2026; IN RFB 2.110/2022): base = valor INTEGRAL do 13º bruto, ANTES
     *    dos adiantamentos. Não soma remuneração mensal, não desconta INSS na
     *    1ª parcela e não eleva o 13º proporcional ao salário mínimo.
     *    CRITÉRIO DE CENTAVOS (Manual de Orientação do eSocial, evento S-5001,
     *    item 2.13): contribuição de CADA FAIXA calculada separadamente e
     *    TRUNCADA em 2 casas; só depois somadas (NÃO é ARRED por faixa).
     *    Aritmética decimal segura em BigInt/centavos — sem erro de ponto
     *    flutuante no truncamento. As rubricas remuneratórias do motor B1a/B1b
     *    preservam o ARRED delas; aqui o TRUNCAMENTO é só do tributo.
     *  - IRRF DO 13º (tributação exclusiva na fonte, separada dos rendimentos
     *    mensais — tabela 2026): base = direito integral ao 13º, antes dos
     *    adiantamentos, deduzidas as deduções do PRÓPRIO 13º (INSS do 13º,
     *    dependentes × 189,59 e demais deduções informadas por parâmetro) OU o
     *    desconto simplificado de 607,20 — usa-se a alternativa MAIS BENÉFICA,
     *    sem acumular as duas; nada é presumido além do informado.
     *  - REDUÇÃO DO IRRF (Lei nº 15.270/2025; art. 3º-A, § 3º, da Lei 9.250/95,
     *    aplicada também ao 13º): a faixa é identificada pelo rendimento
     *    tributável INTEGRAL (antes das deduções). Até 5.000,00: redução
     *    limitada a 312,89 E ao imposto apurado. De 5.000,01 a 7.350,00:
     *    978,62 − 0,133145 × rendimento (limitada ao imposto, nunca negativa).
     *    Acima de 7.350,00: sem redução. Nada de IRRF na 1ª parcela.
     *  - SALDO LÍQUIDO DA 2ª PARCELA = 13º bruto integral − adiantamentos
     *    efetivamente pagos − INSS − IRRF. Saldo negativo é apenas INFORMADO
     *    (sem cobrança/compensação automática). Cálculo com pendências NÃO é
     *    definitivo.
     *  - AJUSTE POSTERIOR TRIBUTÁRIO: INSS e IRRF recalculados sobre o 13º
     *    INTEGRAL revisado (não sobre a diferença); tributos ANTERIORMENTE
     *    retidos entram por parâmetro e são deduzidos; ajuste líquido =
     *    ajuste bruto − diferenças de INSS e IRRF (negativo só informado).
     *    Tabelas da QUITAÇÃO ORIGINAL e da competência previdenciária: o
     *    ajuste do 13º do ano N usa a competência DEZEMBRO/N (IN RFB 1.500/14
     *    art. 13 § 3º; IN RFB 2.110/22 art. 68, parágrafo único) — 13º/2026
     *    ajustado em jan/2027 usa as tabelas de dez/2026.
     *  - TABELAS POR VIGÊNCIA: cada função recebe a lista de tabelas por
     *    parâmetro (identificação/versão, vigência por competência, faixas,
     *    teto, deduções do IRRF, parâmetros da redução e referências).
     *    NÃO há tabela automática para anos sem vigência expressa: sem tabela
     *    aplicável a função devolve pendência EXPLÍCITA e marca o cálculo
     *    NÃO definitivo (nunca usa a tabela de 2026 para 2027+).
     *  - MEMÓRIA DE CÁLCULO completa em todos os resultados (base, tabela
     *    usada, faixas do INSS com base/alíquota/contribuição, deduções,
     *    critério mais vantajoso, alíquota/parcela, imposto antes da redução,
     *    redutor aplicado, IRRF final, adiantamentos, saldo, tributos
     *    anteriores/revisados do ajuste e pendências).
     *  - FORA do escopo: tributos patronais, FGTS, rescisões, vínculos
     *    concomitantes, interface, coleções e migrations.
     */
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.TABELA_TRIBUTOS_13O_2026 = void 0
    exports.selecionarTabelaTributos13o = selecionarTabelaTributos13o
    exports.calcularInssDecimoTerceiro = calcularInssDecimoTerceiro
    exports.calcularIrrfDecimoTerceiro = calcularIrrfDecimoTerceiro
    exports.semDescontoInssValido13o = semDescontoInssValido13o
    exports.calcularTributosSegundaParcela13o = calcularTributosSegundaParcela13o
    exports.calcularTributosAjustePosterior13o = calcularTributosAjustePosterior13o
    /** Tabela 2026 (Portaria Interministerial MPS/MF nº 13/2026; Lei 15.270/2025). */
    exports.TABELA_TRIBUTOS_13O_2026 = {
      id: 'tributos-13o-2026',
      versao: '2026.01',
      competenciaInicio: '2026-01',
      competenciaFim: '2026-12',
      inss: {
        faixas: [
          { limiteCentavos: 162100, aliquotaPermil: 75 },
          { limiteCentavos: 290284, aliquotaPermil: 90 },
          { limiteCentavos: 435427, aliquotaPermil: 120 },
          { limiteCentavos: 847555, aliquotaPermil: 140 },
        ],
        tetoCentavos: 847555,
      },
      irrf: {
        isencaoAteCentavos: 242880,
        faixas: [
          { limiteCentavos: 282665, aliquotaPermil: 75, parcelaDeduzirCentavos: 18216 },
          { limiteCentavos: 375105, aliquotaPermil: 150, parcelaDeduzirCentavos: 39416 },
          { limiteCentavos: 466468, aliquotaPermil: 225, parcelaDeduzirCentavos: 67549 },
          { limiteCentavos: null, aliquotaPermil: 275, parcelaDeduzirCentavos: 90873 },
        ],
        valorDependenteCentavos: 18959,
        descontoSimplificadoCentavos: 60720,
      },
      reducao: {
        faixa1AteCentavos: 500000,
        faixa1MaximoCentavos: 31289,
        faixa2AteCentavos: 735000,
        faixa2ParcelaCentavos: 97862,
        faixa2CoeficienteNumerador: 133145,
        faixa2CoeficienteDenominador: 1000000,
      },
      referencias: [
        'Portaria Interministerial MPS/MF nº 13/2026 (tabela INSS)',
        'IN RFB nº 2.110/2022 (13º — competência dezembro; art. 68, parágrafo único)',
        'IN RFB nº 1.500/2014, art. 13, § 3º (ajuste posterior — competência dez/ano)',
        'Manual de Orientação do eSocial, evento S-5001, item 2.13 (truncamento por faixa)',
        'Lei nº 15.270/2025; art. 3º-A, § 3º, da Lei nº 9.250/1995 (redução do IRRF no 13º)',
      ],
    }
    /** Seleciona a tabela cuja vigência contém a competência (AAAA-MM). */
    function selecionarTabelaTributos13o(tabelas, competencia) {
      if (!Array.isArray(tabelas)) return null
      return (
        tabelas.find(
          (t) => t.competenciaInicio <= competencia && competencia <= t.competenciaFim,
        ) || null
      )
    }
    /* ---- ARITMÉTICA ----------------------------------------------------------- */
    /** Divisão inteira com arredondamento HALF-UP (estilo ARRED do Excel). */
    function halfUp(numerador, denominador) {
      return half(numerador, denominador)
    }
    const CRITERIO_TRUNCAmento =
      'TRUNCAMENTO em 2 casas por faixa (eSocial S-5001, item 2.13): contribuição de cada faixa calculada separadamente, truncada, e só depois somada.'
    /**
     * INSS do empregado sobre o 13º: base INTEGRAL (antes dos adiantamentos),
     * faixas progressivas com truncamento por faixa e teto previdenciário.
     * Base zero → total zero (sem faixas consumidas). Puro e determinístico.
     */
    function calcularInssDecimoTerceiro(brutoCentavos, tabela) {
      const bruto =
        Number.isFinite(brutoCentavos) && brutoCentavos > 0 ? Math.floor(brutoCentavos) : 0
      const teto = tabela.inss.tetoCentavos
      const base = teto > 0 ? Math.min(bruto, teto) : bruto
      const faixas = []
      let total = 0
      let piso = 0
      for (const f of tabela.inss.faixas) {
        const topo = f.limiteCentavos === null ? base : Math.min(base, f.limiteCentavos)
        const baseFaixa = Math.max(0, topo - piso)
        if (baseFaixa > 0) {
          const produto = mul(baseFaixa, f.aliquotaPermil)
          const contrib = truncDiv(produto, 1000) // TRUNCAMENTO (não ARRED)
          faixas.push({
            limiteCentavos: f.limiteCentavos,
            aliquotaPermil: f.aliquotaPermil,
            baseFaixaCentavos: baseFaixa,
            contribuicaoCentavos: contrib,
            truncada: produto % 1000 !== 0,
          })
          total += contrib
        }
        if (f.limiteCentavos === null || base <= f.limiteCentavos) break
        piso = f.limiteCentavos
      }
      return {
        baseCentavos: base,
        baseTruncadaAoTeto: bruto > base,
        tetoCentavos: teto,
        criterioTruncamento: CRITERIO_TRUNCAmento,
        faixas,
        totalInssCentavos: total,
      }
    }
    /**
     * IRRF do 13º (tributação exclusiva na fonte): base = 13º bruto integral
     * deduzido de INSS do 13º + dependentes + outras deduções OU do desconto
     * simplificado — o que for mais benéfico (sem acumular). Aplica a tabela,
     * depois a redução da Lei 15.270/2025 (faixa pelo rendimento integral,
     * limitada ao imposto apurado, nunca negativa). Base zero/isenta → 0,00.
     */
    function calcularIrrfDecimoTerceiro(brutoCentavos, inssCentavos, deducoes, tabela) {
      const rendimento =
        Number.isFinite(brutoCentavos) && brutoCentavos > 0 ? Math.floor(brutoCentavos) : 0
      const inss = Number.isFinite(inssCentavos) && inssCentavos > 0 ? Math.floor(inssCentavos) : 0
      const depQtd =
        deducoes && Number.isInteger(deducoes.dependentes) && seNulo(deducoes.dependentes, 0) > 0
          ? deducoes.dependentes
          : 0
      const depCent = depQtd * tabela.irrf.valorDependenteCentavos
      const outras =
        deducoes &&
        Number.isFinite(deducoes.outrasDeducoesCentavos) &&
        seNulo(deducoes.outrasDeducoesCentavos, 0) > 0
          ? Math.floor(deducoes.outrasDeducoesCentavos)
          : 0
      const legais = inss + depCent + outras
      const simplificado = tabela.irrf.descontoSimplificadoCentavos
      const criterio = legais >= simplificado ? 'legais' : 'simplificado'
      const base = Math.max(0, rendimento - (criterio === 'legais' ? legais : simplificado))
      const isento = base <= tabela.irrf.isencaoAteCentavos
      let aliquota = null
      let parcela = null
      let imposto = 0
      if (!isento) {
        const faixa = tabela.irrf.faixas.find(
          (f) => f.limiteCentavos === null || base <= f.limiteCentavos,
        )
        if (faixa) {
          aliquota = faixa.aliquotaPermil
          parcela = faixa.parcelaDeduzirCentavos
          imposto = Math.max(
            0,
            Number(
              halfUp(
                sub(mul(base, faixa.aliquotaPermil), mul(faixa.parcelaDeduzirCentavos, 1000)),
                1000,
              ),
            ),
          )
        }
      }
      // Redução da Lei 15.270/2025 — faixa identificada pelo rendimento INTEGRAL.
      const r = tabela.reducao
      let faixaRed = 'sem'
      let calculada = 0
      if (rendimento <= r.faixa1AteCentavos) {
        faixaRed = 'ate-5000'
        calculada = r.faixa1MaximoCentavos
      } else if (rendimento <= r.faixa2AteCentavos) {
        faixaRed = 'linear'
        const num = sub(
          mul(r.faixa2ParcelaCentavos, r.faixa2CoeficienteDenominador),
          mul(rendimento, r.faixa2CoeficienteNumerador),
        )
        calculada = Math.max(0, Number(halfUp(num, inteiroSeguro(r.faixa2CoeficienteDenominador))))
      }
      const aplicada = Math.min(calculada, imposto)
      return {
        rendimentoTributavelIntegralCentavos: rendimento,
        deducoesLegais: {
          inssCentavos: inss,
          dependentesQuantidade: depQtd,
          dependentesCentavos: depCent,
          outrasCentavos: outras,
          totalCentavos: legais,
        },
        descontoSimplificadoCentavos: simplificado,
        criterioEscolhido: criterio,
        baseCentavos: base,
        isento,
        aliquotaPermil: aliquota,
        parcelaDeduzirCentavos: parcela,
        impostoAntesReducaoCentavos: imposto,
        reducao: {
          faixa: faixaRed,
          calculadaCentavos: calculada,
          aplicadaCentavos: aplicada,
          limitadaAoImposto: calculada > imposto,
        },
        irrfFinalCentavos: Math.max(0, imposto - aplicada),
      }
    }
    function semDescontoInssValido13o(v) {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) return false
      const j = v.justificativa
      return (
        Object.keys(v).length === 1 &&
        typeof j === 'string' &&
        j === j.trim() &&
        j.length >= 5 &&
        j.length <= 500
      )
    }
    /**
     * Composição tributária da 2ª parcela: INSS e IRRF sobre o 13º INTEGRAL e
     * saldo líquido = bruto − adiantamentos − INSS − IRRF. Saldo negativo é
     * apenas informado. Pendência de tabela → tributos/saldo nulos e cálculo
     * NÃO definitivo (pendência explícita na memória).
     */
    function calcularTributosSegundaParcela13o(entrada) {
      if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', memoria: null }
      }
      if (
        entrada.semDescontoInss !== undefined &&
        !semDescontoInssValido13o(entrada.semDescontoInss)
      ) {
        return { ok: false, erro: 'Justifique a ausência de retenção de INSS.', memoria: null }
      }
      const ano = entrada.anoReferencia
      if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
        return { ok: false, erro: 'Ano de referência inválido.', memoria: null }
      }
      if (
        typeof entrada.decimoBruto !== 'number' ||
        !Number.isFinite(entrada.decimoBruto) ||
        entrada.decimoBruto < 0
      ) {
        return {
          ok: false,
          erro: '13º bruto ausente ou inválido (dados remuneratórios incompletos): informe o valor integral do 13º (maior ou igual a zero).',
          memoria: null,
        }
      }
      if (
        entrada.dependentes !== undefined &&
        (!Number.isInteger(entrada.dependentes) || entrada.dependentes < 0)
      ) {
        return {
          ok: false,
          erro: 'Quantidade de dependentes inválida (inteiro maior ou igual a zero).',
          memoria: null,
        }
      }
      if (
        entrada.outrasDeducoesIrrf !== undefined &&
        (!Number.isFinite(entrada.outrasDeducoesIrrf) || entrada.outrasDeducoesIrrf < 0)
      ) {
        return {
          ok: false,
          erro: 'Outras deduções do IRRF inválidas (maior ou igual a zero).',
          memoria: null,
        }
      }
      const adiantamentos = []
      for (const a of Array.isArray(entrada.adiantamentos) ? entrada.adiantamentos : []) {
        if (
          !a ||
          typeof a !== 'object' ||
          typeof a.valor !== 'number' ||
          !Number.isFinite(a.valor) ||
          a.valor < 0
        ) {
          return {
            ok: false,
            erro: 'Adiantamento inválido (valor maior ou igual a zero).',
            memoria: null,
          }
        }
        adiantamentos.push({
          descricao: String(seNulo(a.descricao, '')),
          valorCentavos: Math.round(a.valor * 100),
        })
      }
      const pendencias = []
      for (const p of Array.isArray(entrada.pendenciasCalculoBruto)
        ? entrada.pendenciasCalculoBruto
        : []) {
        if (p && typeof p.motivo === 'string')
          pendencias.push({ competencia: seNulo(p.competencia, null), motivo: p.motivo })
      }
      const brutoCentavos = Math.round(entrada.decimoBruto * 100)
      const competenciaTributaria = `${ano}-12`
      const tabela = selecionarTabelaTributos13o(entrada.tabelasTributos, competenciaTributaria)
      if (!tabela) {
        pendencias.push({
          competencia: competenciaTributaria,
          motivo:
            `Nenhuma tabela de tributos do 13º vigente para a competência ${competenciaTributaria} — pendência explícita: ` +
            `a tabela vigente NÃO é estendida automaticamente a períodos sem confirmação; cálculo NÃO definitivo.`,
        })
        return {
          ok: true,
          erro: null,
          memoria: {
            baseIntegralCentavos: brutoCentavos,
            competenciaTributaria,
            tabelaAplicavel: null,
            inss: null,
            irrf: null,
            adiantamentos,
            totalAdiantamentosCentavos: adiantamentos.reduce((s, a) => s + a.valorCentavos, 0),
            saldoLiquidoCentavos: null,
            saldoNegativo: false,
            definitivo: false,
            pendencias,
          },
        }
      }
      const inss = calcularInssDecimoTerceiro(brutoCentavos, tabela)
      const inssDescontado = entrada.semDescontoInss ? 0 : inss.totalInssCentavos
      const irrf = calcularIrrfDecimoTerceiro(
        brutoCentavos,
        inssDescontado,
        {
          dependentes: entrada.dependentes,
          outrasDeducoesCentavos: Math.round(seNulo(entrada.outrasDeducoesIrrf, 0) * 100),
        },
        tabela,
      )
      const totalAdiantamentos = adiantamentos.reduce((s, a) => s + a.valorCentavos, 0)
      const saldo = brutoCentavos - totalAdiantamentos - inssDescontado - irrf.irrfFinalCentavos
      return {
        ok: true,
        erro: null,
        memoria: {
          baseIntegralCentavos: brutoCentavos,
          competenciaTributaria,
          tabelaAplicavel: {
            id: tabela.id,
            versao: tabela.versao,
            competenciaInicio: tabela.competenciaInicio,
            competenciaFim: tabela.competenciaFim,
          },
          inss,
          ...(entrada.semDescontoInss ? { semDescontoInss: { ...entrada.semDescontoInss } } : {}),
          irrf,
          adiantamentos,
          totalAdiantamentosCentavos: totalAdiantamentos,
          saldoLiquidoCentavos: saldo,
          saldoNegativo: saldo < 0,
          definitivo: pendencias.length === 0,
          pendencias,
        },
      }
    }
    /**
     * AJUSTE POSTERIOR TRIBUTÁRIO: recalcula INSS e IRRF sobre o 13º INTEGRAL
     * revisado (original + ajuste bruto) usando a tabela da competência
     * DEZEMBRO do ano do 13º (mesmo sem tabela confirmada para o ano do
     * pagamento), deduz os tributos ANTERIORMENTE retidos (por parâmetro) e
     * reporta ajuste líquido = ajuste bruto − ΔINSS − ΔIRRF. Diferenças e
     * ajuste negativo são apenas INFORMADOS. Sem tabela aplicável → pendência
     * explícita e ajuste NÃO definitivo.
     */
    function calcularTributosAjustePosterior13o(entrada) {
      if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', memoria: null }
      }
      if (
        entrada.semDescontoInss !== undefined &&
        !semDescontoInssValido13o(entrada.semDescontoInss)
      ) {
        return { ok: false, erro: 'Justifique a ausência de retenção de INSS.', memoria: null }
      }
      const ano = entrada.anoReferencia
      if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
        return { ok: false, erro: 'Ano de referência inválido.', memoria: null }
      }
      for (const par of [
        ['decimoBrutoOriginal', entrada.decimoBrutoOriginal],
        ['inssAnteriormenteRetido', entrada.inssAnteriormenteRetido],
        ['irrfAnteriormenteRetido', entrada.irrfAnteriormenteRetido],
      ]) {
        const valor = par[1]
        if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) {
          return {
            ok: false,
            erro: `Campo ${par[0]} ausente ou inválido (número maior ou igual a zero).`,
            memoria: null,
          }
        }
      }
      // Ajuste bruto NEGATIVO é aceito (estorno/devolução de variáveis): o que
      // não pode ser negativo é o 13º bruto INTEGRAL revisado (original + ajuste),
      // validado adiante; diferenças e ajuste líquido negativos são apenas
      // INFORMADOS (decisão homologada — sem cobrança/compensação automática).
      if (typeof entrada.ajusteBruto !== 'number' || !Number.isFinite(entrada.ajusteBruto)) {
        return {
          ok: false,
          erro: 'Campo ajusteBruto ausente ou inválido (número, inclusive negativo — estorno).',
          memoria: null,
        }
      }
      if (
        entrada.dependentes !== undefined &&
        (!Number.isInteger(entrada.dependentes) || entrada.dependentes < 0)
      ) {
        return {
          ok: false,
          erro: 'Quantidade de dependentes inválida (inteiro maior ou igual a zero).',
          memoria: null,
        }
      }
      const pendencias = []
      for (const p of Array.isArray(entrada.pendenciasAjusteBruto)
        ? entrada.pendenciasAjusteBruto
        : []) {
        if (p && typeof p.motivo === 'string')
          pendencias.push({ competencia: seNulo(p.competencia, null), motivo: p.motivo })
      }
      const brutoOriginal = Math.round(entrada.decimoBrutoOriginal * 100)
      const ajusteBruto = Math.round(entrada.ajusteBruto * 100)
      const brutoRevisado = brutoOriginal + ajusteBruto
      if (brutoRevisado < 0) {
        return {
          ok: false,
          erro: '13º revisado negativo (ajuste maior que o bruto original) — verifique o ajuste informado.',
          memoria: null,
        }
      }
      const inssAnterior = Math.round(entrada.inssAnteriormenteRetido * 100)
      const irrfAnterior = Math.round(entrada.irrfAnteriormenteRetido * 100)
      const competenciaTributaria = `${ano}-12`
      const tabela = selecionarTabelaTributos13o(entrada.tabelasTributos, competenciaTributaria)
      if (!tabela) {
        pendencias.push({
          competencia: competenciaTributaria,
          motivo:
            `Nenhuma tabela de tributos do 13º vigente para a competência ${competenciaTributaria} (tabelas da quitação ` +
            `original/competência previdenciária) — pendência explícita; ajuste NÃO definitivo.`,
        })
        return {
          ok: true,
          erro: null,
          memoria: {
            brutoOriginalCentavos: brutoOriginal,
            ajusteBrutoCentavos: ajusteBruto,
            brutoRevisadoCentavos: brutoRevisado,
            competenciaTributaria,
            tabelaAplicavel: null,
            inssAnteriorCentavos: inssAnterior,
            inssRevisado: null,
            inssDiferencaCentavos: null,
            irrfAnteriorCentavos: irrfAnterior,
            irrfRevisado: null,
            irrfDiferencaCentavos: null,
            ajusteLiquidoCentavos: null,
            definitivo: false,
            pendencias,
          },
        }
      }
      if (entrada.semDescontoInss && inssAnterior !== 0) {
        return {
          ok: false,
          erro: 'Ausência de retenção deve corresponder ao fechamento original.',
          memoria: null,
        }
      }
      const inssRevisado = calcularInssDecimoTerceiro(brutoRevisado, tabela)
      const inssRevisadoDescontado = entrada.semDescontoInss ? 0 : inssRevisado.totalInssCentavos
      const irrfRevisado = calcularIrrfDecimoTerceiro(
        brutoRevisado,
        inssRevisadoDescontado,
        {
          dependentes: entrada.dependentes,
          outrasDeducoesCentavos: Math.round(seNulo(entrada.outrasDeducoesIrrf, 0) * 100),
        },
        tabela,
      )
      const difInss = inssRevisadoDescontado - inssAnterior
      const difIrrf = irrfRevisado.irrfFinalCentavos - irrfAnterior
      return {
        ok: true,
        erro: null,
        memoria: {
          brutoOriginalCentavos: brutoOriginal,
          ajusteBrutoCentavos: ajusteBruto,
          brutoRevisadoCentavos: brutoRevisado,
          competenciaTributaria,
          tabelaAplicavel: {
            id: tabela.id,
            versao: tabela.versao,
            competenciaInicio: tabela.competenciaInicio,
            competenciaFim: tabela.competenciaFim,
          },
          inssAnteriorCentavos: inssAnterior,
          inssRevisado,
          ...(entrada.semDescontoInss ? { semDescontoInss: { ...entrada.semDescontoInss } } : {}),
          inssDiferencaCentavos: difInss,
          irrfAnteriorCentavos: irrfAnterior,
          irrfRevisado,
          irrfDiferencaCentavos: difIrrf,
          ajusteLiquidoCentavos: ajusteBruto - difInss - difIrrf,
          definitivo: pendencias.length === 0,
          pendencias,
        },
      }
    }
  })(mods['./ccTributosDecimo'], dep)
  mods['./ccTabelasTributos13o'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.validarTabelaTributos13o = validarTabelaTributos13o
    exports.validarCatalogoTributos13o = validarCatalogoTributos13o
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
            if (limite === null)
              exigir(ultima, 'INSS: apenas a última faixa pode ter limite aberto.')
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
    /** Catálogo vazio é válido: não significa que exista tabela para uma competência. */
    function validarCatalogoTributos13o(dados) {
      if (!Array.isArray(dados)) return { ok: false, erros: ['Catálogo inválido.'] }
      const tabelas = []
      const erros = []
      dados.forEach((d, i) => {
        const v = validarTabelaTributos13o(d)
        if (v.ok) tabelas.push(v.tabela)
        else if (v.ok === false) erros.push(...v.erros.map((e) => `Tabela ${i + 1}: ${e}`))
      })
      for (let i = 0; i < tabelas.length; i++)
        for (let j = i + 1; j < tabelas.length; j++) {
          const a = tabelas[i],
            b = tabelas[j]
          if (a.id === b.id) erros.push(`Identificador duplicado: ${a.id}.`)
          if (a.versao === b.versao) erros.push(`Versão duplicada: ${a.versao}.`)
          if (a.competenciaInicio <= b.competenciaFim && b.competenciaInicio <= a.competenciaFim)
            erros.push(`Vigências sobrepostas: ${a.versao} e ${b.versao}.`)
        }
      return erros.length ? { ok: false, erros } : { ok: true, tabelas }
    }
  })(mods['./ccTabelasTributos13o'], dep)
  mods['./ccFeriasFinanceiro'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.janelaMedias = janelaMedias
    exports.salarioNaData = salarioNaData
    exports.apurarMedias = apurarMedias
    exports.calcularFeriasFinanceiro = calcularFeriasFinanceiro
    exports.saldoFinanceiroInformativo = saldoFinanceiroInformativo
    /** F2: motor puro de remuneração de férias. Valores em centavos inteiros.
     * Não escreve no banco, não confirma pagamentos, nem altera o mensal/13º.
     * Usa apenas a aritmética progressiva e validação de tabelas já existentes.
     * A provisão do recibo é estimativa; a apuração por competência é independente.
     */
    const ccFeriasDireitos_1 = require('./ccFeriasDireitos')
    const ccTributosDecimo_1 = require('./ccTributosDecimo')
    const ccTabelasTributos13o_1 = require('./ccTabelasTributos13o')
    function exigir(ok, msg) {
      if (!ok) throw new Error(msg)
    }
    function cent(v, nome) {
      exigir(Number.isSafeInteger(v) && v >= 0, `${nome}: informe centavos inteiros não negativos`)
      return v
    }
    function inteiro(v, min, max, nome) {
      exigir(Number.isSafeInteger(v) && v >= min && v <= max, `${nome} inválido`)
      return v
    }
    function texto(v, nome) {
      exigir(typeof v === 'string' && v.trim().length > 0, `${nome} obrigatório`)
    }
    function data(s) {
      exigir((0, ccFeriasDireitos_1.dataValida)(s), `Data inválida: ${s}`)
    }
    function comp(s) {
      exigir(
        /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && s.slice(0, 4) !== '0000',
        `Competência inválida: ${s}`,
      )
    }
    function arred(n, d) {
      exigir(n >= 0 && d > 0, 'Fração inválida')
      return cent(half(n, d), 'Resultado')
    }
    function soma(v) {
      return cent(
        v.reduce((a, b) => a + cent(b, 'Parcela'), 0),
        'Soma',
      )
    }
    function proporcional(v, dias, divisor) {
      return arred(mul(v, dias), inteiroSeguro(divisor))
    }
    function mesAnterior(s) {
      comp(s)
      const y = Number(s.slice(0, 4)),
        m = Number(s.slice(5))
      exigir(y > 1 || m > 1, 'Competência fora do intervalo')
      return m === 1
        ? `${String(y - 1).padStart(4, '0')}-12`
        : `${s.slice(0, 4)}-${String(m - 1).padStart(2, '0')}`
    }
    function janelaMedias(admissao, concessao) {
      data(admissao)
      data(concessao)
      exigir(admissao <= concessao, 'Concessão anterior à admissão')
      const out = []
      let m = concessao.slice(0, 7)
      for (let i = 0; i < 12; i++) {
        m = mesAnterior(m)
        if (m < admissao.slice(0, 7)) break
        out.unshift(m)
      }
      return out
    }
    function salarioNaData(vigencias, referencia) {
      data(referencia)
      const ids = new Set()
      for (const v of vigencias) {
        texto(v.id, 'ID salarial')
        exigir(!ids.has(v.id), 'Vigência duplicada')
        ids.add(v.id)
        data(v.inicio)
        if (v.fim) {
          data(v.fim)
          exigir(v.fim >= v.inicio, 'Vigência invertida')
        }
        exigir(cent(v.valorCentavos, 'Salário') > 0, 'Salário deve ser positivo')
      }
      const sel = vigencias.filter((v) => v.inicio <= referencia && (!v.fim || v.fim >= referencia))
      exigir(sel.length <= 1, 'Vigências salariais sobrepostas na data')
      return sel[0] ? { ...sel[0] } : null
    }
    function apurarMedias(e) {
      const janela = janelaMedias(e.admissao, e.concessao),
        map = new Map()
      for (const h of e.historico) {
        comp(h.competencia)
        exigir(!map.has(h.competencia), 'Competência duplicada')
        texto(h.referencia, 'Origem do histórico')
        exigir(['folha', 'manual', 'zero_confirmado'].includes(h.origem), 'Origem inválida')
        if (h.origem !== 'zero_confirmado') {
          cent(h.comissaoCentavos, 'Comissão')
          cent(h.dsrCentavos, 'DSR')
          cent(seNulo(h.outrasCentavos, 0), 'Outras variáveis')
        }
        map.set(h.competencia, h)
      }
      if (e.semVariaveisConfirmado !== undefined) {
        texto(e.semVariaveisConfirmado, 'Confirmação sem variáveis')
        exigir(
          !janela.some((m) => {
            const h = map.get(m)
            return (
              h &&
              h.origem !== 'zero_confirmado' &&
              soma([h.comissaoCentavos, h.dsrCentavos, seNulo(h.outrasCentavos, 0)]) > 0
            )
          }),
          'Histórico contradiz ausência de variáveis',
        )
      }
      const linhas = janela.map((competencia) => {
        const h = map.get(competencia)
        return h
          ? { ...h }
          : e.semVariaveisConfirmado !== undefined
            ? { competencia, origem: 'zero_confirmado', referencia: e.semVariaveisConfirmado }
            : { competencia, origem: 'ausente' }
      })
      const pendencias = linhas
        .filter((h) => h.origem === 'ausente')
        .map((h) => `Histórico ausente: ${h.competencia}`)
      if (!janela.length && e.semVariaveisConfirmado === undefined)
        pendencias.push(
          'Sem competências anteriores: confirme a ausência de variáveis ou apure o caso especial',
        )
      const divisor = e.divisorAlternativo
        ? inteiro(e.divisorAlternativo.valor, 1, 12, 'Divisor alternativo')
        : janela.length || 1
      if (e.divisorAlternativo)
        texto(e.divisorAlternativo.justificativa, 'Justificativa do divisor')
      const valores = linhas.filter((h) => h.origem === 'folha' || h.origem === 'manual')
      const totais = {
        comissao: soma(valores.map((h) => h.comissaoCentavos)),
        dsr: soma(valores.map((h) => h.dsrCentavos)),
        outras: soma(valores.map((h) => seNulo(h.outrasCentavos, 0))),
      }
      return {
        janela,
        linhas,
        divisor,
        divisorAlternativo: e.divisorAlternativo ? { ...e.divisorAlternativo } : null,
        totais,
        medias: Object.fromEntries(
          Object.entries(totais).map((par) => [par[0], proporcional(par[1], 1, divisor)]),
        ),
        pendencias,
      }
    }
    function tabelasValidas(ts) {
      const arr = [...ts]
      for (const t of arr) {
        const v = (0, ccTabelasTributos13o_1.validarTabelaTributos13o)(t)
        // Cast apenas tipográfico: com strict:false o tsc não estreita a união via `asserts ok`.
        exigir(v.ok, `Tabela inválida: ${v.ok ? '' : v.erros.join('; ')}`)
      }
      for (let i = 0; i < arr.length; i++)
        for (let j = i + 1; j < arr.length; j++)
          exigir(
            arr[i].competenciaFim < arr[j].competenciaInicio ||
              arr[j].competenciaFim < arr[i].competenciaInicio,
            'Tabelas com vigências sobrepostas',
          )
      return arr
    }
    function tabelaNaComp(ts, m) {
      return ts.find((t) => t.competenciaInicio <= m && m <= t.competenciaFim) || null
    }
    /** Rateio cumulativo: a soma dos centavos por competência é exatamente o valor do recibo. */
    function rateio(v, dias) {
      const total = soma(dias)
      let acumulado = 0,
        anterior = 0
      return dias.map((d) => {
        acumulado += d
        const atual = proporcional(v, acumulado, total),
          parcela = atual - anterior
        anterior = atual
        return parcela
      })
    }
    function calcularFeriasFinanceiro(e) {
      data(e.admissao)
      data(e.concessao)
      data(e.pagamentoPrevisto)
      exigir(
        e.admissao <= e.concessao &&
          e.concessao <= e.gozo.inicio &&
          e.pagamentoPrevisto >= e.admissao,
        'Datas incompatíveis',
      )
      const dias = inteiro(
          (0, ccFeriasDireitos_1.diasCorridos)(e.gozo.inicio, e.gozo.fim),
          1,
          30,
          'Dias de gozo',
        ),
        direito = inteiro(e.direitoDias, 1, 30, 'Direito'),
        saldo = inteiro(e.saldoDisponivelDias, 0, direito, 'Saldo'),
        abono = inteiro(seNulo(e.abonoDias, 0), 0, 10, 'Abono'),
        anterior = inteiro(seNulo(e.abonoJaUtilizadoDias, 0), 0, 10, 'Abono anterior')
      exigir(dias + abono <= saldo, 'Gozo e abono excedem o saldo legal')
      exigir(
        abono + anterior <= (0, ccFeriasDireitos_1.limiteAbono)(direito),
        'Abono excede limite',
      )
      const ts = tabelasValidas(e.tabelas),
        salario = salarioNaData(e.vigencias, e.concessao),
        medias = apurarMedias(e),
        pendencias = [...medias.pendencias],
        avisos = []
      const outros = cent(seNulo(e.outrosFixosCentavos, 0), 'Outros fixos'),
        dep = inteiro(seNulo(e.dependentes, 0), 0, 100, 'Dependentes'),
        ded = cent(seNulo(e.outrasDeducoesIrrfCentavos, 0), 'Deduções')
      if (!salario) pendencias.push('Salário vigente não localizado')
      // Não arredondar a média antes de calcular a rubrica proporcional.
      const rubricas = (d) => ({
        salario: proporcional(seNulo(salario ? salario.valorCentavos : undefined, 0), d, 30),
        comissoes: arred(mul(medias.totais.comissao, d), inteiroSeguro(30 * medias.divisor)),
        dsr: arred(mul(medias.totais.dsr, d), inteiroSeguro(30 * medias.divisor)),
        outrasVariaveis: arred(mul(medias.totais.outras, d), inteiroSeguro(30 * medias.divisor)),
        outrosFixos: proporcional(outros, d, 30),
      })
      const gozo = rubricas(dias),
        vAbono = rubricas(abono),
        valorGozo = soma(Object.values(gozo)),
        valorAbono = soma(Object.values(vAbono)),
        tercoTotal = proporcional(soma([valorGozo, valorAbono]), 1, 3),
        tercoGozo = proporcional(valorGozo, 1, 3),
        tercoAbono = tercoTotal - tercoGozo
      const bruto = soma([valorGozo, valorAbono, tercoGozo, tercoAbono]),
        baseInss = soma([valorGozo, tercoGozo]),
        baseIrrf = soma([baseInss, tercoAbono])
      const tabelaPagamento = tabelaNaComp(ts, e.pagamentoPrevisto.slice(0, 7))
      if (!tabelaPagamento) pendencias.push('Tabela tributária do pagamento indisponível')
      // Método provisório do recibo: base de férias gozadas integral, tabela do pagamento.
      // Não equivale ao INSS mensal devido; não reutilizar composição do 13º.
      const provisao = tabelaPagamento
        ? (0, ccTributosDecimo_1.calcularInssDecimoTerceiro)(baseInss, tabelaPagamento)
        : null
      const irrf =
        tabelaPagamento && provisao
          ? (0, ccTributosDecimo_1.calcularIrrfDecimoTerceiro)(
              baseIrrf,
              provisao.totalInssCentavos,
              { dependentes: dep, outrasDeducoesCentavos: ded },
              tabelaPagamento,
            )
          : null
      const meses = (0, ccFeriasDireitos_1.distribuirCompetencias)(e.gozo),
        pesos = meses.map((m) => m.dias),
        rv = rateio(valorGozo, pesos),
        rt = rateio(tercoGozo, pesos),
        rp = provisao ? rateio(provisao.totalInssCentavos, pesos) : null
      const outras = new Map()
      for (const o of seNulo(e.outrasBasesMensais, [])) {
        comp(o.competencia)
        cent(o.valorCentavos, 'Outra base INSS')
        exigir(o.origem === 'estimada' || o.origem === 'confirmada', 'Origem da base inválida')
        exigir(!outras.has(o.competencia), 'Base mensal duplicada')
        outras.set(o.competencia, o)
      }
      const competencias = meses.map((m, i) => {
        const t = tabelaNaComp(ts, m.competencia),
          o = outras.get(m.competencia),
          base = soma([rv[i], rt[i]]),
          total =
            t && o
              ? (0, ccTributosDecimo_1.calcularInssDecimoTerceiro)(soma([base, o.valorCentavos]), t)
                  .totalInssCentavos
              : null,
          sem =
            t && o
              ? (0, ccTributosDecimo_1.calcularInssDecimoTerceiro)(o.valorCentavos, t)
                  .totalInssCentavos
              : null
        if (!t) avisos.push(`Tabela de INSS indisponível: ${m.competencia}`)
        if (!o || o.origem !== 'confirmada')
          avisos.push(`Base mensal não confirmada: ${m.competencia}`)
        return {
          ...m,
          valorGozoCentavos: rv[i],
          tercoCentavos: rt[i],
          baseInssFeriasCentavos: base,
          provisaoRateadaCentavos: seNulo(rp ? rp[i] : undefined, null),
          outraBase: o ? { ...o } : null,
          tabela: t ? { id: t.id, versao: t.versao } : null,
          inssMensalTotalCentavos: total,
          inssIncrementalFeriasCentavos: total !== null && sem !== null ? total - sem : null,
          conciliacaoConfirmada: !!t && !!o && o.origem === 'confirmada',
        }
      })
      const liquido =
        provisao && irrf ? bruto - provisao.totalInssCentavos - irrf.irrfFinalCentavos : null
      return {
        versao: 'ferias-f2.1',
        entrada: {
          admissao: e.admissao,
          concessao: e.concessao,
          gozo: { ...e.gozo },
          pagamentoPrevisto: e.pagamentoPrevisto,
          direitoDias: direito,
          saldoDisponivelDias: saldo,
          abonoJaUtilizadoDias: anterior,
          outrosFixosCentavos: outros,
          dependentes: dep,
          outrasDeducoesIrrfCentavos: ded,
        },
        dias,
        abonoDias: abono,
        salario,
        medias,
        gozo,
        abono: vAbono,
        valorGozoCentavos: valorGozo,
        valorAbonoCentavos: valorAbono,
        tercoGozoCentavos: tercoGozo,
        tercoAbonoCentavos: tercoAbono,
        brutoCentavos: bruto,
        baseInssCentavos: baseInss,
        baseIrrfCentavos: baseIrrf,
        tabelaPagamento: tabelaPagamento ? JSON.parse(JSON.stringify(tabelaPagamento)) : null,
        provisaoInss: provisao,
        irrf,
        liquidoEstimadoCentavos: liquido,
        competencias,
        pendencias,
        avisos,
        aptoConferencia: pendencias.length === 0,
        conciliacaoMensalCompleta:
          pendencias.length === 0 && competencias.every((c) => c.conciliacaoConfirmada),
      }
    }
    /** Só compara pagamento líquido confirmado; não recalcula retenção de pagamentos anteriores.
     * Antecipações com tributação própria precisam de revisão antes da quitação. */
    function saldoFinanceiroInformativo(liquidoCentavos, pagamentos) {
      cent(liquidoCentavos, 'Líquido')
      const ids = new Set()
      for (const p of pagamentos) {
        texto(p.id, 'Pagamento')
        data(p.data)
        exigir(!ids.has(p.id), 'Pagamento duplicado')
        ids.add(p.id)
        cent(p.valorLiquidoCentavos, 'Pagamento')
      }
      const pago = soma(pagamentos.map((p) => p.valorLiquidoCentavos))
      return {
        liquidoCentavos,
        pagoCentavos: pago,
        saldoCentavos: liquidoCentavos - pago,
        apenasInformativo: true,
      }
    }
  })(mods['./ccFeriasFinanceiro'], dep)
  mods['./ccFeriasPersistencia'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.validarEstadoFerias = validarEstadoFerias
    exports.validarTransicaoFerias = validarTransicaoFerias
    /** F3A: revisão íntegra e não financeira por identidade. Sem I/O. */
    const ccFeriasDireitos_1 = require('./ccFeriasDireitos')
    function exigir(ok, mensagem) {
      if (!ok) throw new Error(mensagem)
    }
    function objeto(v) {
      return v !== null && typeof v === 'object' && !Array.isArray(v)
    }
    function campos(v, obrig, opcionais) {
      if (opcionais === void 0) {
        opcionais = []
      }
      exigir(objeto(v), 'Objeto inválido')
      exigir(
        obrig.every((k) => Object.prototype.hasOwnProperty.call(v, k)) &&
          Object.keys(v).every((k) => obrig.includes(k) || opcionais.includes(k)),
        'Campos inválidos ou não permitidos',
      )
    }
    function txt(v, max) {
      if (max === void 0) {
        max = 2000
      }
      exigir(typeof v === 'string' && v.trim().length > 0 && v.length <= max, 'Texto inválido')
    }
    function civil(v) {
      exigir(
        typeof v === 'string' &&
          (0, ccFeriasDireitos_1.dataValida)(v) &&
          v >= '1900-01-01' &&
          v <= '2999-12-31',
        'Data civil inválida',
      )
    }
    function int(v, min, max) {
      exigir(
        typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max,
        'Inteiro inválido',
      )
    }
    function lista(v) {
      exigir(Array.isArray(v) && v.length <= 1000, 'Lista inválida ou extensa')
    }
    function status(v) {
      exigir(v === 'programado' || v === 'efetivado' || v === 'cancelado', 'Estado inválido')
    }
    function id(v) {
      txt(v, 80)
      exigir(/^[a-zA-Z0-9_-]+$/.test(v), 'ID inválido')
    }
    function opcTexto(v) {
      if (v !== undefined) txt(v)
    }
    function validarEstadoFerias(dados, hoje, admissaoCadastro) {
      civil(hoje)
      civil(admissaoCadastro)
      campos(dados, ['versao', 'admissao', 'regime', 'bases', 'historico', 'reinicios'])
      const dv = dados // cast tipográfico mínimo (F3A): asserts ok local não estreita sob strict:false
      exigir(dv.versao === 1, 'Versão de revisão inválida')
      civil(dv.admissao)
      exigir(
        dv.admissao === admissaoCadastro && dv.admissao <= hoje,
        'Admissão divergente do cadastro',
      )
      exigir(dv.regime === 'clt' || dv.regime === 'domestico', 'Regime inválido')
      exigir(objeto(dv.bases) && Object.keys(dv.bases).length <= 1000, 'Bases inválidas')
      for (const chave of Object.keys(dv.bases)) {
        const b = dv.bases[chave] // cast tipográfico mínimo (F3A)
        civil(chave)
        exigir(objeto(b), 'Base inválida')
        if (b.estado === 'desconhecido') campos(b, ['estado'])
        else {
          campos(b, ['estado', 'direito', 'gozoAnterior', 'abonoAnterior', 'justificativa'])
          exigir(b.estado === 'confirmado', 'Estado da base inválido')
          int(b.direito, 0, 30)
          int(b.gozoAnterior, 0, 30)
          int(b.abonoAnterior, 0, 10)
          txt(b.justificativa)
          exigir(
            b.gozoAnterior + b.abonoAnterior <= b.direito && b.abonoAnterior <= b.direito / 3,
            'Base histórica excede direito',
          )
        }
      }
      lista(dv.reinicios)
      for (const r0 of dv.reinicios) {
        const r = r0 // cast tipográfico mínimo (F3A)
        campos(r, ['data', 'justificativa', 'causa'])
        civil(r.data)
        txt(r.justificativa)
        exigir(
          r.causa === 'perda_confirmada' ||
            r.causa === 'coletivas_confirmadas' ||
            r.causa === 'correcao_confirmada',
          'Causa inválida',
        )
      }
      campos(dv.historico, ['gozos', 'abonos', 'recessos', 'ajustes'])
      const h = dv.historico
      const baseConfirmada = (chave) => {
        const b = dv.bases[chave]
        return objeto(b) && b.estado === 'confirmado'
      }
      for (const nomeLista of ['gozos', 'abonos', 'recessos', 'ajustes']) lista(h[nomeLista])
      for (const g0 of h.gozos) {
        const g = g0 // cast tipográfico mínimo (F3A)
        campos(g, ['id', 'periodo', 'inicio', 'fim', 'estado', 'modalidade'], ['justificativa'])
        id(g.id)
        civil(g.periodo)
        civil(g.inicio)
        civil(g.fim)
        status(g.estado)
        exigir(
          g.modalidade === 'individual' || g.modalidade === 'historico',
          'Coletivas ainda não habilitadas para lançamento',
        )
        opcTexto(g.justificativa)
        if (g.estado !== 'cancelado')
          exigir(baseConfirmada(g.periodo), 'Gozo exige base confirmada')
      }
      for (const a0 of h.abonos) {
        const a = a0 // cast tipográfico mínimo (F3A)
        campos(a, ['id', 'periodo', 'dias', 'estado'])
        id(a.id)
        civil(a.periodo)
        int(a.dias, 1, 10)
        status(a.estado)
        if (a.estado !== 'cancelado')
          exigir(baseConfirmada(a.periodo), 'Abono exige base confirmada')
      }
      for (const r0 of h.recessos) {
        const r = r0 // cast tipográfico mínimo (F3A)
        campos(r, ['id', 'inicio', 'fim', 'estado'], ['observacao'])
        id(r.id)
        civil(r.inicio)
        civil(r.fim)
        status(r.estado)
        opcTexto(r.observacao)
      }
      for (const a0 of h.ajustes) {
        const a = a0 // cast tipográfico mínimo (F3A)
        campos(a, ['id', 'periodo', 'dias', 'justificativa'], ['recessoId', 'cancelado'])
        id(a.id)
        civil(a.periodo)
        int(a.dias, -30, 30)
        txt(a.justificativa)
        if (a.recessoId !== undefined) id(a.recessoId)
        if (a.cancelado !== undefined)
          exigir(typeof a.cancelado === 'boolean', 'Cancelamento inválido')
      }
      const d = dados
      const resultado = (0, ccFeriasDireitos_1.apurarDireitos)(
        d.admissao,
        hoje,
        d.bases,
        d.historico,
        d.reinicios,
      )
      // Não permitir fatos ativos sem saldo apurável (proporcional/coletivas serão outro fluxo).
      for (const e of [...d.historico.gozos, ...d.historico.abonos])
        if (e.estado !== 'cancelado')
          exigir(resultado.saldos[e.periodo] !== null, 'Direito adquirido necessário')
      return resultado
    }
    function canon(v) {
      if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
      if (objeto(v))
        return (
          '{' +
          Object.keys(v)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canon(v[k]))
            .join(',') +
          '}'
        )
      return JSON.stringify(v)
    }
    /** Revisão pode corrigir bases/configuração, mas eventos não desaparecem nem mudam de conteúdo.
     * Cancelar com motivo da revisão e criar ID novo para correção. */
    function validarTransicaoFerias(anterior, novo) {
      if (!anterior) return
      for (const tipo of ['gozos', 'abonos', 'recessos']) {
        for (const velho of anterior.historico[tipo]) {
          const atual = novo.historico[tipo].find((x) => x.id === velho.id)
          exigir(atual, 'Evento anterior omitido: cancelar em vez de remover')
          const { estado: a, ...restoA } = velho,
            { estado: b, ...restoB } = atual
          exigir(canon(restoA) === canon(restoB), 'Conteúdo do evento imutável; cancele e recrie')
          exigir(
            a === b ||
              (a === 'programado' && (b === 'efetivado' || b === 'cancelado')) ||
              (a === 'efetivado' && b === 'cancelado'),
            'Transição de evento inválida',
          )
        }
      }
      for (const velho of anterior.historico.ajustes) {
        const atual = novo.historico.ajustes.find((x) => x.id === velho.id)
        exigir(atual, 'Ajuste anterior omitido')
        const { cancelado: a, ...restoA } = velho,
          { cancelado: b, ...restoB } = atual
        exigir(
          canon(restoA) === canon(restoB) && (!a || b === true),
          'Ajuste imutável; cancele e recrie',
        )
      }
      exigir(canon(anterior) !== canon(novo), 'Revisão sem alteração')
    }
  })(mods['./ccFeriasPersistencia'], dep)
  mods['./ccFeriasTrilhaFinanceira'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.prepararMemoriaFerias = prepararMemoriaFerias
    exports.conferirMemoriaFerias = conferirMemoriaFerias
    exports.apurarTrilhaFinanceira = apurarTrilhaFinanceira
    exports.validarNovoEventoTrilhaFerias = validarNovoEventoTrilhaFerias
    /** F3B — contrato puro preliminar. Não grava, transfere ou quita no banco. */
    const ccFeriasDireitos_1 = require('./ccFeriasDireitos')
    const ccFeriasFinanceiro_1 = require('./ccFeriasFinanceiro')
    function exigir(cond, msg) {
      if (!cond) throw new Error(msg)
    }
    function texto(v, min, max) {
      if (min === void 0) {
        min = 1
      }
      if (max === void 0) {
        max = 2000
      }
      return typeof v === 'string' && v === v.trim() && v.length >= min && v.length <= max
    }
    function idOk(v) {
      return typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v) && v !== 'base'
    }
    function civil(v) {
      return (
        typeof v === 'string' &&
        v >= '1900-01-01' &&
        v <= '2999-12-31' &&
        (0, ccFeriasDireitos_1.dataValida)(v)
      )
    }
    function dinheiro(v) {
      return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 100000000000
    }
    function canon(v) {
      if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
      if (v && typeof v === 'object') {
        const o = v
        return (
          '{' +
          Object.keys(o)
            .filter((k) => o[k] !== undefined)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
            .join(',') +
          '}'
        )
      }
      return JSON.stringify(v)
    }
    /** Congela os insumos e o resultado; o consumidor deve persistir ambos como JSON. */
    function prepararMemoriaFerias(entrada) {
      const copia = JSON.parse(JSON.stringify(entrada))
      const memoria = (0, ccFeriasFinanceiro_1.calcularFeriasFinanceiro)(copia)
      exigir(
        memoria.aptoConferencia &&
          memoria.liquidoEstimadoCentavos !== null &&
          dinheiro(memoria.liquidoEstimadoCentavos),
        'Cálculo incompleto',
      )
      return { entrada: copia, memoria }
    }
    /** Revalida uma memória com o motor atual. Não usar para reinterpretar documentos históricos
     * após troca de versão do motor; preservar a saída original e selecionar seu validador versionado. */
    function conferirMemoriaFerias(entrada, memoria) {
      const nova = prepararMemoriaFerias(entrada).memoria
      exigir(canon(nova) === canon(memoria), 'Memória divergente do cálculo')
      return nova
    }
    /** Valida uma trilha de UMA concessão. IDs e sequência global/identidade serão também
     * verificados na futura persistência. Não pressupõe que ausência de eventos significa não pagamento. */
    function apurarTrilhaFinanceira(ctx, eventos, hoje) {
      exigir(
        civil(hoje) && civil(ctx.admissao) && ctx.admissao <= hoje && idOk(ctx.revisaoDireitosId),
        'Contexto inválido',
      )
      exigir(
        idOk(ctx.gozo.id) &&
          civil(ctx.gozo.inicio) &&
          civil(ctx.gozo.fim) &&
          ctx.gozo.inicio <= ctx.gozo.fim &&
          ctx.admissao <= ctx.gozo.inicio,
        'Gozo inválido',
      )
      exigir(eventos.length <= 1000, 'Trilha extensa')
      const ids = new Set(),
        ativos = []
      let anterior = 'base',
        n = 0
      const totalPago = () =>
        ativos.reduce(
          (s, e) => s + (e.tipo === 'antecipacao' || e.tipo === 'quitacao' ? e.valorCentavos : 0),
          0,
        )
      const calculoAtual = () => [...ativos].reverse().find((e) => e.tipo === 'calculo')
      for (const e of eventos) {
        exigir(
          idOk(e.id) && !ids.has(e.id) && e.numero === ++n && e.anterior === anterior,
          'Sequência ou ID divergente',
        )
        ids.add(e.id)
        anterior = e.id
        exigir(
          civil(e.data) && e.data <= hoje && e.data >= ctx.admissao && texto(e.motivo, 5),
          'Data ou motivo inválido',
        )
        if (e.tipo === 'anulacao') {
          const alvo = ativos[ativos.length - 1]
          exigir(
            alvo && alvo.id === e.alvo && e.data >= alvo.data,
            'Anule primeiro os eventos dependentes, em ordem inversa',
          )
          ativos.pop()
          continue
        }
        exigir(
          !ativos.some((x) => x.tipo === 'historico_quitado'),
          'Histórico quitado: anule o registro antes de novo lançamento',
        )
        if (e.tipo === 'calculo') {
          exigir(
            idOk(e.revisaoDireitosId) &&
              e.entrada.admissao === ctx.admissao &&
              e.entrada.gozo.inicio === ctx.gozo.inicio &&
              e.entrada.gozo.fim === ctx.gozo.fim,
            'Cálculo não corresponde ao gozo',
          )
          conferirMemoriaFerias(e.entrada, e.memoria)
          const anteriorCalc = calculoAtual()
          exigir(
            !anteriorCalc ||
              anteriorCalc.revisaoDireitosId !== e.revisaoDireitosId ||
              canon(anteriorCalc.memoria) !== canon(e.memoria),
            'Cálculo idêntico',
          )
        } else if (e.tipo === 'antecipacao') {
          exigir(
            dinheiro(e.valorCentavos) &&
              e.valorCentavos > 0 &&
              !ativos.some((x) => x.tipo === 'quitacao'),
            'Antecipação inválida ou posterior à quitação',
          )
          exigir(
            !ativos.some(
              (x) =>
                x.tipo === 'antecipacao' &&
                x.valorCentavos === e.valorCentavos &&
                x.data === e.data,
            ),
            'Antecipação possivelmente duplicada',
          )
          exigir(dinheiro(totalPago() + e.valorCentavos), 'Total pago fora do limite')
        } else if (e.tipo === 'quitacao') {
          const c = calculoAtual()
          exigir(
            c && c.id === e.calculoId && c.entrada.pagamentoPrevisto === e.data && e.data >= c.data,
            'Cálculo ou data de pagamento divergente',
          )
          exigir(
            !ativos.some((x) => x.tipo === 'quitacao'),
            'Quitação já registrada; diferenças exigem apuração específica',
          )
          exigir(
            ativos.every(
              (x) => (x.tipo !== 'antecipacao' && x.tipo !== 'quitacao') || x.data <= e.data,
            ),
            'Pagamento anterior a evento financeiro existente',
          )
          const saldo = c.memoria.liquidoEstimadoCentavos - totalPago()
          exigir(
            dinheiro(e.valorCentavos) && saldo >= 0 && e.valorCentavos === saldo,
            'Quitação deve corresponder ao saldo não negativo',
          )
          if (totalPago() > 0)
            exigir(
              texto(e.conciliacaoAntecipacoes, 5),
              'Conciliação financeira e tributária dos pagamentos anteriores obrigatória',
            )
        } else if (e.tipo === 'historico_quitado') {
          exigir(
            ativos.length === 0 && (e.valorCentavos === null || dinheiro(e.valorCentavos)),
            'Histórico quitado inválido ou trilha já existente',
          )
        } else throw new Error('Tipo de evento inválido')
        ativos.push(e)
      }
      const c = calculoAtual(),
        historico = ativos.find((e) => e.tipo === 'historico_quitado')
      const pago = historico
        ? historico.valorCentavos
        : ativos.some((e) => e.tipo === 'antecipacao' || e.tipo === 'quitacao')
          ? totalPago()
          : null
      const saldo =
        !historico && c && pago !== null ? c.memoria.liquidoEstimadoCentavos - pago : null
      return {
        calculo: seNulo(c, null),
        pagoCentavos: pago,
        saldoCentavos: saldo,
        historicoQuitado: !!historico,
        ativos: ativos.map((e) => e.id),
        situacao: historico
          ? 'historico_quitado'
          : saldo === 0 && ativos.some((e) => e.tipo === 'quitacao')
            ? 'quitacao_registrada'
            : saldo !== null && saldo < 0
              ? 'excedente_a_conferir'
              : pago !== null
                ? 'pagamento_registrado'
                : c
                  ? 'calculado_sem_pagamento_confirmado'
                  : 'historico_desconhecido',
        gozoCancelado: ctx.gozo.estado === 'cancelado',
        somenteInformativo: true,
      }
    }
    /** Validação preliminar de nova operação (leitura histórica permanece disponível).
     * A futura camada de persistência deve buscar o contexto no servidor, não confiar no cliente. */
    function validarNovoEventoTrilhaFerias(ctx, anteriores, novo, hoje) {
      exigir(
        ctx.gozo.estado !== 'cancelado' || novo.tipo === 'anulacao',
        'Gozo cancelado: somente anulação administrativa',
      )
      if (novo.tipo === 'calculo')
        exigir(
          novo.revisaoDireitosId === ctx.revisaoDireitosId,
          'Revisão de direitos desatualizada',
        )
      if (novo.tipo === 'quitacao') {
        const estado = apurarTrilhaFinanceira(ctx, anteriores, hoje)
        exigir(
          estado.calculo && estado.calculo.revisaoDireitosId === ctx.revisaoDireitosId,
          'Reconfira o cálculo com a revisão atual',
        )
      }
      return apurarTrilhaFinanceira(ctx, [...anteriores, novo], hoje)
    }
  })(mods['./ccFeriasTrilhaFinanceira'], dep)
  mods['./ccFeriasVinculoFinanceiro'] = {}
  ;(function (exports, require) {
    'use strict'
    Object.defineProperty(exports, '__esModule', { value: true })
    exports.validarLancamentoFinanceiroFerias = validarLancamentoFinanceiroFerias
    /** F3B v1: contrato do lançamento, independente do SDK. Entrada de cálculo é memória
     * declarada/conferida pelo gestor; não constitui prova da origem salarial ou de transferência. */
    const ccFeriasDireitos_1 = require('./ccFeriasDireitos')
    const ccFeriasPersistencia_1 = require('./ccFeriasPersistencia')
    const ccFeriasTrilhaFinanceira_1 = require('./ccFeriasTrilhaFinanceira')
    function exigir(ok, msg) {
      if (!ok) throw new Error(msg)
    }
    function canon(v) {
      if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
      if (v && typeof v === 'object') {
        const o = v
        return (
          '{' +
          Object.keys(o)
            .sort()
            .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
            .join(',') +
          '}'
        )
      }
      return JSON.stringify(v)
    }
    const camposPorTipo = {
      calculo: ['revisaoDireitosId', 'entrada', 'memoria', 'abonoId'],
      antecipacao: ['valorCentavos'],
      quitacao: ['calculoId', 'valorCentavos', 'conciliacaoAntecipacoes'],
      historico_quitado: ['valorCentavos', 'abonoId'],
      anulacao: ['alvo'],
    }
    function validarLancamentoFinanceiroFerias(
      estado,
      revisaoId,
      admissao,
      hoje,
      anteriores,
      gozoId,
      novo,
      tabelasAtivas,
    ) {
      const ap = (0, ccFeriasPersistencia_1.validarEstadoFerias)(estado, hoje, admissao)
      exigir(anteriores.length < 2000, 'Histórico financeiro extenso; revisão técnica necessária')
      exigir(
        novo &&
          typeof novo === 'object' &&
          !Array.isArray(novo) &&
          Object.prototype.hasOwnProperty.call(camposPorTipo, novo.tipo),
        'Evento financeiro inválido',
      )
      exigir(
        Object.keys(novo).every((k) =>
          ['id', 'numero', 'anterior', 'data', 'motivo', 'tipo']
            .concat(camposPorTipo[novo.tipo])
            .includes(k),
        ),
        'Campos financeiros não permitidos',
      )
      exigir(!anteriores.some((x) => x.evento.id === novo.id), 'ID de evento já utilizado')
      const g = estado.historico.gozos.find((x) => x.id === gozoId)
      exigir(g, 'Concessão não localizada')
      const gozo = g
      const ctx = { admissao: admissao, revisaoDireitosId: revisaoId, gozo: gozo }
      const hs = anteriores.filter((x) => x.gozoId === gozoId).map((x) => x.evento)
      const atual = (0, ccFeriasTrilhaFinanceira_1.apurarTrilhaFinanceira)(ctx, hs, hoje)
      const resultado = (0, ccFeriasTrilhaFinanceira_1.validarNovoEventoTrilhaFerias)(
        ctx,
        hs,
        novo,
        hoje,
      )
      if (novo.tipo === 'anulacao') return resultado
      // A correção de direitos preserva concessões canceladas. Não permitir repetir pagamento
      // sobre um novo ID com datas sobrepostas enquanto a trilha antiga não for corrigida.
      const outros = estado.historico.gozos.filter((x) => x.id !== gozoId)
      const ativosOutros = []
      for (const outro of outros) {
        const ev = anteriores.filter((x) => x.gozoId === outro.id).map((x) => x.evento)
        if (!ev.length) continue
        const r = (0, ccFeriasTrilhaFinanceira_1.apurarTrilhaFinanceira)(
          { admissao: admissao, revisaoDireitosId: revisaoId, gozo: outro },
          ev,
          hoje,
        )
        const ativos = ev.filter((x) => r.ativos.includes(x.id))
        ativosOutros.push.apply(ativosOutros, ativos)
        exigir(
          !(
            (0, ccFeriasDireitos_1.sobrepostos)(gozo, outro) &&
            ativos.some((x) => ['antecipacao', 'quitacao', 'historico_quitado'].includes(x.tipo))
          ),
          'Concessão sobreposta com registro financeiro ativo',
        )
      }
      const vinculoAbono = (id) => {
        if (id === undefined) return null
        exigir(typeof id === 'string' && id.length <= 80, 'Vínculo de abono inválido')
        const a = estado.historico.abonos.find(
          (x) => x.id === id && x.periodo === gozo.periodo && x.estado !== 'cancelado',
        )
        exigir(a, 'Abono não localizado no período ou cancelado')
        exigir(!ativosOutros.some((x) => x.abonoId === id), 'Abono já vinculado a outra concessão')
        return a
      }
      if (novo.tipo === 'calculo' || novo.tipo === 'historico_quitado') {
        const abono = vinculoAbono(novo.abonoId)
        const anterioresAtivos = hs.filter((x) => atual.ativos.includes(x.id))
        exigir(
          anterioresAtivos.every((x) => x.tipo !== 'calculo' || x.abonoId === novo.abonoId),
          'Vínculo de abono mudou; anule a memória anterior',
        )
        if (novo.tipo === 'calculo') {
          const saldo = ap.saldos[gozo.periodo]
          exigir(saldo, 'Direito não confirmado')
          const s = saldo
          const diasAbono = seNulo(abono ? abono.dias : undefined, 0)
          exigir(seNulo(novo.entrada.abonoDias, 0) === diasAbono, 'Dias de abono divergentes')
          exigir(
            novo.entrada.direitoDias === s.direito &&
              novo.entrada.saldoDisponivelDias ===
                s.disponivelProgramar +
                  (0, ccFeriasDireitos_1.diasCorridos)(gozo.inicio, gozo.fim) +
                  diasAbono,
            'Direito/saldo divergente do histórico confirmado',
          )
          exigir(
            seNulo(novo.entrada.abonoJaUtilizadoDias, 0) ===
              s.abonados + s.reservadosAbono - diasAbono,
            'Abono anterior divergente',
          )
        }
      }
      if (novo.tipo === 'quitacao') {
        const calc = hs.find((x) => x.id === novo.calculoId)
        exigir(calc && calc.tipo === 'calculo', 'Memória não localizada')
        if (calc && calc.tipo === 'calculo') vinculoAbono(calc.abonoId)
      }
      // Revalida tabela vigente no lançamento de cálculo ou quitação, sem reinterpretar
      // eventos históricos quando o catálogo for atualizado.
      const c =
        novo.tipo === 'calculo'
          ? novo
          : novo.tipo === 'quitacao'
            ? hs.find((x) => x.id === novo.calculoId)
            : undefined
      if (c && c.tipo === 'calculo') {
        const competencias = [c.entrada.pagamentoPrevisto.slice(0, 7)].concat(
          c.memoria.competencias.map((x) => x.competencia),
        )
        for (const m of competencias) {
          const ativas = tabelasAtivas.filter(
            (t) => t.competenciaInicio <= m && m <= t.competenciaFim,
          )
          const usadas = c.entrada.tabelas.filter(
            (t) => t.competenciaInicio <= m && m <= t.competenciaFim,
          )
          exigir(
            ativas.length <= 1 && canon(ativas) === canon(usadas),
            'Tabela tributária ativa mudou ou diverge da memória',
          )
        }
      }
      return resultado
    }
  })(mods['./ccFeriasVinculoFinanceiro'], dep)
  const exigir = (ok, msg) => {
    if (!ok) throw new Error(msg)
  }
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9]{1,30}$/.test(v)
  try {
    const r = e.record,
      vinculo = r.getString('vinculo_id'),
      origem = r.getString('origem'),
      pessoa = r.getString('pessoa_id'),
      gozoId = r.getString('gozo_id'),
      eventoId = r.getString('evento_id'),
      numero = r.getInt('numero'),
      anterior = r.getString('anterior'),
      revisaoId = r.getString('revisao_id'),
      operacao = r.getString('operacao'),
      referencia = r.getString('referencia'),
      bruto = r.getString('dados')
    const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
    exigir(
      idOk(vinculo) &&
        idOk(pessoa) &&
        idOk(revisaoId) &&
        ['funcionario', 'colaborador'].includes(origem),
      'Identidade inválida',
    )
    exigir(
      /^[A-Za-z0-9_-]{1,80}$/.test(gozoId) && /^[A-Za-z0-9_-]{1,80}$/.test(eventoId),
      'Evento inválido',
    )
    exigir(
      numero >= 1 &&
        numero <= 2000 &&
        r.getFloat('numero') === numero &&
        /^[A-Za-z0-9-]{16,80}$/.test(operacao) &&
        referencia === hoje &&
        bruto.length <= 1048576,
      'Operação inválida ou desatualizada',
    )
    const p = e.app.findRecordById('cc_participantes', vinculo),
      f = p.getString('funcionario'),
      c = p.getString('colaborador'),
      adm = p.getString('admissao').slice(0, 10)
    exigir(
      (origem === 'funcionario' && f === pessoa && !c) ||
        (origem === 'colaborador' && c === pessoa && !f),
      'Identidade divergente',
    )
    const filtro = 'origem = {:o} && pessoa_id = {:p}',
      params = { o: origem, p: pessoa }
    const rev = e.app.findRecordsByFilter('cc_revisoes_ferias', filtro, '-numero', 1, 0, params)[0]
    exigir(
      rev && rev.id === revisaoId && rev.getString('vinculo_id') === vinculo,
      'Revisão de direitos desatualizada',
    )
    const hs = e.app.findRecordsByFilter('cc_eventos_ferias', filtro, 'numero', 2001, 0, params)
    exigir(
      hs.length < 2000 &&
        numero === hs.length + 1 &&
        anterior === (hs.length ? hs[hs.length - 1].id : 'base') &&
        hs.every((h) => h.getString('vinculo_id') === vinculo),
      'Trilha financeira desatualizada',
    )
    const novo = JSON.parse(bruto)
    exigir(novo.id === eventoId, 'ID de evento divergente')
    const anteriores = hs.map((h) => ({
      gozoId: h.getString('gozo_id'),
      evento: JSON.parse(h.getString('dados')),
    }))
    let tabelas = []
    if (novo.tipo === 'calculo' || novo.tipo === 'quitacao') {
      const ed = e.app.findRecordsByFilter('cc_revisoes_tributos_13o', '', '-numero', 1, 0)
      tabelas = ed.length
        ? JSON.parse(ed[0].getString('dados'))
        : e.app
            .findRecordsByFilter('cc_tabelas_tributos_13o', '', 'competencia_inicio', 0, 0)
            .map((t) => JSON.parse(t.getString('dados')))
    }
    dep('./ccFeriasVinculoFinanceiro').validarLancamentoFinanceiroFerias(
      JSON.parse(rev.getString('dados')),
      revisaoId,
      adm,
      hoje,
      anteriores,
      gozoId,
      novo,
      tabelas,
    )
  } catch (err) {
    throw new BadRequestError(String(err.message || err))
  }
  e.next()
}, 'cc_eventos_ferias')
onRecordUpdateExecute(function (e) {
  throw new BadRequestError('Evento financeiro imutável; registre anulação administrativa.')
}, 'cc_eventos_ferias')
onRecordDeleteExecute(function (e) {
  throw new BadRequestError('Evento financeiro imutável; registre anulação administrativa.')
}, 'cc_eventos_ferias')
