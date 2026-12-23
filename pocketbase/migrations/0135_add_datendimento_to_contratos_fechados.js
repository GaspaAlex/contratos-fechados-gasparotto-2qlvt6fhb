// 0135 — Campo datendimento (DateField, opcional) na coleção contratos_fechados.
// Objetivo: permitir o cruzamento entre a data de fechamento (dcontrato) e a
// data de início do atendimento, para análise de resultados das campanhas.
// Aditivo e idempotente: não preenche, não altera e não remove registros.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contratos_fechados')
    if (!col.fields.getByName('datendimento')) {
      col.fields.add(new DateField({ name: 'datendimento' }))
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('contratos_fechados')
      const field = col.fields.getByName('datendimento')
      if (field) {
        col.fields.remove(field)
        app.save(col)
      }
    } catch (_) {}
  },
)
