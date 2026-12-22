migrate(
  (app) => {
    const collection = new Collection({
      name: 'status_contrato',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)

    const defaults = [
      'R. Docs',
      'L. Cálculos',
      'OK',
      'Ag. Perícia',
      'Sem Qualidade de Segurado',
      'Tem Advogado',
      'Litispendência',
    ]
    for (const status of defaults) {
      const record = new Record(collection)
      record.set('nome', status)
      app.save(record)
    }
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('status_contrato')
    app.delete(collection)
  },
)
