// F3A — bundle gerado dos motores TS (target ES2018/CommonJS).
// JSVM: todo helper fica dentro do callback, INDENTADO (o deployer trata
// declarações na coluna 0 como topo de arquivo e recusa o deploy).
onRecordCreateExecute(function (e) {
  const direitos = {}
  ;(function (exports) {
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
        var _a
        tempo(r.data)
        motivo(r.justificativa)
        if (!['perda_confirmada', 'coletivas_confirmadas', 'correcao_confirmada'].includes(r.causa))
          falha('Causa de reinício inválida')
        if (
          r.data <= admissao ||
          r.data > referencia ||
          r.data === ((_a = rs[i - 1]) === null || _a === void 0 ? void 0 : _a.data)
        )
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
      var _a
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
        if (g.modalidade !== 'individual')
          motivo((_a = g.justificativa) !== null && _a !== void 0 ? _a : '')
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
      const [y, m, d] = inicio.split('-').map(Number)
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
      var _a
      const periodos = gerarPeriodos(admissao, referencia, reinicios)
      validarHistorico(historico, periodos, referencia)
      const chaves = new Set(periodos.map((p) => p.chave))
      for (const k of Object.keys(bases))
        if (!chaves.has(k)) falha('Base histórica sem período correspondente')
      const saldos = {}
      for (const p of periodos) {
        const saldo = apurarSaldo(
          p,
          (_a = bases[p.chave]) !== null && _a !== void 0 ? _a : { estado: 'desconhecido' },
          historico,
        )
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
  })(direitos)
  const persistencia = {}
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
    function campos(v, obrig, opcionais = []) {
      exigir(objeto(v), 'Objeto inválido')
      exigir(
        obrig.every((k) => Object.prototype.hasOwnProperty.call(v, k)) &&
          Object.keys(v).every((k) => obrig.includes(k) || opcionais.includes(k)),
        'Campos inválidos ou não permitidos',
      )
    }
    function txt(v, max = 2000) {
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
      exigir(dados.versao === 1, 'Versão de revisão inválida')
      civil(dados.admissao)
      exigir(
        dados.admissao === admissaoCadastro && dados.admissao <= hoje,
        'Admissão divergente do cadastro',
      )
      exigir(dados.regime === 'clt' || dados.regime === 'domestico', 'Regime inválido')
      exigir(objeto(dados.bases) && Object.keys(dados.bases).length <= 1000, 'Bases inválidas')
      for (const [chave, b] of Object.entries(dados.bases)) {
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
      lista(dados.reinicios)
      for (const r of dados.reinicios) {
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
      campos(dados.historico, ['gozos', 'abonos', 'recessos', 'ajustes'])
      const h = dados.historico
      const baseConfirmada = (chave) => {
        const b = dados.bases[chave]
        return objeto(b) && b.estado === 'confirmado'
      }
      lista(h.gozos)
      lista(h.abonos)
      lista(h.recessos)
      lista(h.ajustes)
      for (const g of h.gozos) {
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
      for (const a of h.abonos) {
        campos(a, ['id', 'periodo', 'dias', 'estado'])
        id(a.id)
        civil(a.periodo)
        int(a.dias, 1, 10)
        status(a.estado)
        if (a.estado !== 'cancelado')
          exigir(baseConfirmada(a.periodo), 'Abono exige base confirmada')
      }
      for (const r of h.recessos) {
        campos(r, ['id', 'inicio', 'fim', 'estado'], ['observacao'])
        id(r.id)
        civil(r.inicio)
        civil(r.fim)
        status(r.estado)
        opcTexto(r.observacao)
      }
      for (const a of h.ajustes) {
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
  })(persistencia, function (n) {
    if (n === './ccFeriasDireitos') return direitos
    throw new Error('Dependência inválida')
  })
  const exigir = (ok, msg) => {
    if (!ok) throw new Error(msg)
  }
  const idOk = (v) => typeof v === 'string' && /^[a-zA-Z0-9]{1,30}$/.test(v)
  try {
    const r = e.record,
      vinculo = r.getString('vinculo_id'),
      origem = r.getString('origem'),
      pessoa = r.getString('pessoa_id'),
      numero = r.getInt('numero'),
      anterior = r.getString('anterior'),
      operacao = r.getString('operacao'),
      referencia = r.getString('referencia'),
      motivo = r.getString('motivo'),
      bruto = r.getString('dados')
    const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
    exigir(
      idOk(vinculo) && idOk(pessoa) && ['funcionario', 'colaborador'].includes(origem),
      'Identidade inválida',
    )
    exigir(
      Number.isSafeInteger(numero) &&
        numero >= 1 &&
        numero <= 1000000 &&
        r.getFloat('numero') === numero,
      'Número inválido',
    )
    exigir(/^[a-zA-Z0-9-]{16,80}$/.test(operacao), 'Operação inválida')
    exigir(
      motivo === motivo.trim() && motivo.length >= 5 && motivo.length <= 2000,
      'Justificativa obrigatória',
    )
    exigir(referencia === hoje, 'Referência desatualizada; recarregue a tela')
    exigir(bruto.length <= 1048576, 'Histórico muito extenso')
    const v = e.app.findRecordById('cc_participantes', vinculo),
      f = v.getString('funcionario'),
      c = v.getString('colaborador')
    exigir(
      (origem === 'funcionario' && f === pessoa && !c) ||
        (origem === 'colaborador' && c === pessoa && !f),
      'Identidade divergente',
    )
    const admissao = v.getString('admissao').slice(0, 10)
    const hs = e.app.findRecordsByFilter(
      'cc_revisoes_ferias',
      'origem = {:o} && pessoa_id = {:p}',
      '-numero',
      1,
      0,
      { o: origem, p: pessoa },
    )
    const ultima = hs[0]
    exigir(
      numero === (ultima ? ultima.getInt('numero') + 1 : 1) &&
        anterior === (ultima ? ultima.id : 'base') &&
        (!ultima || ultima.getString('vinculo_id') === vinculo),
      'Histórico mudou; recarregue antes de salvar',
    )
    const dados = JSON.parse(bruto)
    persistencia.validarEstadoFerias(dados, hoje, admissao)
    persistencia.validarTransicaoFerias(
      ultima ? JSON.parse(ultima.getString('dados')) : null,
      dados,
    )
  } catch (err) {
    throw new BadRequestError(String(err.message || err))
  }
  e.next()
}, 'cc_revisoes_ferias')
onRecordUpdateExecute(function (e) {
  throw new BadRequestError('Revisão imutável; registre nova revisão.')
}, 'cc_revisoes_ferias')
onRecordDeleteExecute(function (e) {
  throw new BadRequestError('Revisão imutável; registre nova revisão.')
}, 'cc_revisoes_ferias')
