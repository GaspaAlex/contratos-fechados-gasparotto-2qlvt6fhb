// BUILD C4-E1 — SALÁRIO DE REFERÊNCIA MANUAL (somente persistência)
// ============================================================
// ADITIVO — nenhma collection é recriada, nenhum registro é alterado:
//
// cc_contracheques ganha 1 campo opcional, separado do valor aplicado:
//   • sal_referencia_manual — número (reais, MESMA CONVENÇÃO de salario_base
//     da 0114: sem min:1, vazio/0 = SEM ajuste manual). É o salário de
//     REFERÊNCIA informado manualmente pelo usuário para a competência
//     (ex.: 1621,00), que a futura interface poderá usar como base do
//     proporcional em vez do salário contratual. NUNCA substitui o valor
//     aplicado gravado em `salario_base`.
//
// REGISTROS ANTIGOS: o campo nasce vazio e a leitura o trata como
// "sem ajuste manual" — nada é preenchido, recalculado ou reinterpretado.
//
// SEGURANÇA: as cinco regras de API de cc_contracheques NÃO são tocadas
// (permanecem exclusivas do escritório autorizado, como nas demais cc_*).
//
// ⚠ cc_salarios (histórico salarial) NÃO é alterado por esta migration.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('cc_contracheques')

    if (!col.fields.getByName('sal_referencia_manual')) {
      col.fields.add(new Field({ type: 'number', name: 'sal_referencia_manual', onlyInt: false }))
    }
    app.save(col)
  },
  (app) => {
    // down — best-effort e idempotente; remove somente o campo desta build
    try {
      const col = app.findCollectionByNameOrId('cc_contracheques')
      if (col.fields.getByName('sal_referencia_manual')) {
        col.fields.removeByName('sal_referencia_manual')
        app.save(col)
      }
    } catch {
      // nada a fazer
    }
  },
)
