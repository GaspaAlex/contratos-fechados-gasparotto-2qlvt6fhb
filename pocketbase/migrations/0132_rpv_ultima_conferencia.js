migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('rpv_precatorio')
    if (!col.fields.getByName('ultima_conferencia')) {
      col.fields.add(new DateField({ name: 'ultima_conferencia' }))
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('rpv_precatorio')
      const field = col.fields.getByName('ultima_conferencia')
      if (field) {
        col.fields.remove(field)
        app.save(col)
      }
    } catch (_) {}
  },
)
