// BUILD C4-F2 — ORDENAR LANÇAMENTOS MANUALMENTE
// ============================================================
// ADITIVO — nenhma collection é recriada, nenhum registro é alterado:
//
// cc_lancamentos ganha 1 campo opcional:
//   • ordem — número (posição do lançamento DENTRO da sua seção:
//     1º vencimento = 1, 2º = 2, ...; idem descontos). Vazio = lançamento
//     antigo (pré-0122) ou novo ainda não salvo = SEM posição própria —
//     a leitura o mantém no fim da sua seção, na ordem de criação.
//
// REGISTROS ANTIGOS: o campo nasce vazio e nada é preenchido
// (NENHUM backfill — valores, naturezas, descrições, cálculos e dados
// históricos permanecem intactos; a leitura ordena vazio por último).
//
// SEGURANÇA: as cinco regras de API de cc_lancamentos NÃO são tocadas
// (permanecem exclusivas do escritório autorizado, como nas demais cc_*).
//
// ⚠ cc_contracheques NÃO é alterada por esta migration.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('cc_lancamentos')

    if (!col.fields.getByName('ordem')) {
      col.fields.add(new Field({ type: 'number', name: 'ordem', onlyInt: true }))
    }
    app.save(col)
  },
  (app) => {
    // down — best-effort e idempotente; remove somente o campo desta build
    try {
      const col = app.findCollectionByNameOrId('cc_lancamentos')
      if (col.fields.getByName('ordem')) {
        col.fields.removeByName('ordem')
        app.save(col)
      }
    } catch {
      // nada a fazer
    }
  },
)
