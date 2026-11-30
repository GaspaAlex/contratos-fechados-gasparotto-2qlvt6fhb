// BUILD C4-D2b2 — PERSISTÊNCIA DO SALÁRIO PROPORCIONAL
// ============================================================
// ADITIVO — nenhuma collection é recriada, nenhum registro é alterado:
//
// cc_contracheques ganha 3 campos do snapshot salarial (o valor salarial
// APLICADO já é gravado em `salario_base`, existente desde a migration 0114 —
// REUTILIZADO, sem campo duplicado):
//   • sal_modalidade — 'integral' | 'proporcional' (texto puro, validação na
//     UI; null/'' = integral, compatível com os registros antigos);
//   • sal_dias_remunerados — inteiro (1..31 validado na lib/serviço; vazio/0 =
//     não se aplica, mesma convenção dos campos numéricos da 0117);
//   • sal_divisor — inteiro (30 quando aplicado; vazio/0 = não aplicado).
//
// REGISTROS ANTIGOS: os três campos nascem vazios e a leitura os trata como
// modalidade 'integral' — nenhum dado é preenchido ou recalculado aqui.
//
// SEGURANÇA: as cinco regras de API de cc_contracheques NÃO são tocadas
// (permanecem exclusivas do escritório autorizado, como nas demais cc_*).
//
// ⚠ cc_salarios (histórico salarial) NÃO é alterado por esta migration.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('cc_contracheques')

    if (!col.fields.getByName('sal_modalidade')) {
      col.fields.add(new Field({ type: 'text', name: 'sal_modalidade', max: 20 }))
    }
    if (!col.fields.getByName('sal_dias_remunerados')) {
      col.fields.add(
        new Field({ type: 'number', name: 'sal_dias_remunerados', onlyInt: true, max: 31 }),
      )
    }
    if (!col.fields.getByName('sal_divisor')) {
      col.fields.add(new Field({ type: 'number', name: 'sal_divisor', onlyInt: true, max: 31 }))
    }
    app.save(col)
  },
  (app) => {
    // down — best-effort e idempotente; remove somente os 3 campos desta build
    try {
      const col = app.findCollectionByNameOrId('cc_contracheques')
      let mudou = false
      for (const n of ['sal_modalidade', 'sal_dias_remunerados', 'sal_divisor']) {
        if (col.fields.getByName(n)) {
          col.fields.removeByName(n)
          mudou = true
        }
      }
      if (mudou) app.save(col)
    } catch {
      // nada a fazer
    }
  },
)
