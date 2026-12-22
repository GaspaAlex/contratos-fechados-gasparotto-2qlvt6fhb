migrate(
  (app) => {
    // 1. Delete old data (Cleanup before April 2026)
    app.db().newQuery(`DELETE FROM registros WHERE data < '2026-04-01 00:00:00.000Z'`).execute()
    app
      .db()
      .newQuery(`DELETE FROM saldos_mensais WHERE ano < 2026 OR (ano = 2026 AND mes < 4)`)
      .execute()

    // 2. Fix Atestado Saldo
    app.db().newQuery(`UPDATE registros SET saldo_dia = 0 WHERE tipo_dia = 'atestado'`).execute()

    // 3. Fix Duplicate Giulianna
    try {
      const giuliannas = app.findRecordsByFilter(
        'funcionarios',
        "nome = 'Giulianna dos Santos Assolini'",
        '',
        10,
        0,
      )
      for (const g of giuliannas) {
        const records = app.findRecordsByFilter(
          'registros',
          `funcionario_id = '${g.id}'`,
          '',
          10,
          0,
        )
        if (records.length === 0) {
          const saldos = app.findRecordsByFilter(
            'saldos_mensais',
            `funcionario_id = '${g.id}'`,
            '',
            100,
            0,
          )
          for (const s of saldos) app.delete(s)
          app.delete(g)
        }
      }
    } catch (_) {}

    // 4. Recalculate saldos mensais
    try {
      const funcs = app.findRecordsByFilter('funcionarios', '', '', 1000, 0)
      for (const f of funcs) {
        const saldos = app.findRecordsByFilter(
          'saldos_mensais',
          `funcionario_id = '${f.id}'`,
          'ano,mes',
          100,
          0,
        )
        let saldo_acumulado = 0

        for (const s of saldos) {
          const mes = s.getInt('mes')
          const ano = s.getInt('ano')

          const daysInMonth = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
          const startStr = `${ano}-${String(mes).padStart(2, '0')}-01 00:00:00.000Z`
          const endStr = `${ano}-${String(mes).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')} 23:59:59.000Z`

          const monthRegistros = app.findRecordsByFilter(
            'registros',
            `funcionario_id = '${f.id}' && data >= '${startStr}' && data <= '${endStr}'`,
            '',
            100,
            0,
          )

          let saldo_mes = 0
          for (const r of monthRegistros) {
            saldo_mes += r.getInt('saldo_dia')
          }

          s.set('saldo_anterior', saldo_acumulado)
          s.set('saldo_mes', saldo_mes)
          saldo_acumulado += saldo_mes
          s.set('saldo_total', saldo_acumulado)

          app.save(s)
        }
      }
    } catch (_) {}
  },
  (app) => {
    // Irreversible operation
  },
)
