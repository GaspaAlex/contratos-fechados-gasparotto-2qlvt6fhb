migrate(
  (app) => {
    const collections = ['funcionarios', 'registros', 'saldos_mensais']
    for (const name of collections) {
      const collection = app.findCollectionByNameOrId(name)
      collection.deleteRule = "@request.auth.id != ''"
      app.save(collection)
    }
  },
  (app) => {
    const collections = ['funcionarios', 'registros', 'saldos_mensais']
    for (const name of collections) {
      const collection = app.findCollectionByNameOrId(name)
      collection.deleteRule = null
      app.save(collection)
    }
  },
)
