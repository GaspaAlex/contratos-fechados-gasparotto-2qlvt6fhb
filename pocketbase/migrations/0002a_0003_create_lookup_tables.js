migrate(
  (app) => {
    const tiposAcao = new Collection({
      name: 'tipos_acao',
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
    app.save(tiposAcao)

    const responsaveis = new Collection({
      name: 'responsaveis',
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
    app.save(responsaveis)

    const initialTipos = ['Aux. Acidente', 'Aposentadoria', 'BPC/LOAS', 'DER', 'Pensão por Morte']
    for (const t of initialTipos) {
      const record = new Record(tiposAcao)
      record.set('nome', t)
      app.save(record)
    }

    const initialResps = ['João', 'Maria', 'Pedro', 'Juliana', 'Ana', 'Carlos', 'Paulo']
    for (const r of initialResps) {
      const record = new Record(responsaveis)
      record.set('nome', r)
      app.save(record)
    }
  },
  (app) => {
    const tiposAcao = app.findCollectionByNameOrId('tipos_acao')
    app.delete(tiposAcao)
    const responsaveis = app.findCollectionByNameOrId('responsaveis')
    app.delete(responsaveis)
  },
)
