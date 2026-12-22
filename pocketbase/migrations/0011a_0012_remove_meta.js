migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('leads_diarios')
    col.fields.removeByName('meta')
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('leads_diarios')
    if (!col.fields.getByName('meta')) {
      col.fields.add(new NumberField({ name: 'meta' }))
    }
    app.save(col)
  },
)
