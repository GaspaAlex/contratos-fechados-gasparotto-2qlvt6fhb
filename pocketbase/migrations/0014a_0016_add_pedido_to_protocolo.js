migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('protocolo')
    collection.fields.add(
      new TextField({
        name: 'pedido',
        required: false,
      }),
    )
    app.save(collection)

    app.db().newQuery("UPDATE protocolo SET pedido = 'Judicial'").execute()
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('protocolo')
    collection.fields.removeByName('pedido')
    app.save(collection)
  },
)
