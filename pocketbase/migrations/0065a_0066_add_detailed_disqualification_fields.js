/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('leads_diarios')

    const prefixes = [
      's_acidente',
      'serv_pub',
      'rec_aux_doen',
      'prazo_decadencial',
      'fora_prazo',
      'revisao_pensao',
      'revisao',
      'queria_rvt',
      'possui_adv',
      'recebe_beneficio',
    ]

    for (let i = 1; i <= 5; i++) {
      for (const prefix of prefixes) {
        const fieldName = `${prefix}_c${i}`
        if (!col.fields.getByName(fieldName)) {
          col.fields.add(new NumberField({ name: fieldName }))
        }
      }
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('leads_diarios')

    const prefixes = [
      's_acidente',
      'serv_pub',
      'rec_aux_doen',
      'prazo_decadencial',
      'fora_prazo',
      'revisao_pensao',
      'revisao',
      'queria_rvt',
      'possui_adv',
      'recebe_beneficio',
    ]

    for (let i = 1; i <= 5; i++) {
      for (const prefix of prefixes) {
        const fieldName = `${prefix}_c${i}`
        col.fields.removeByName(fieldName)
      }
    }

    app.save(col)
  },
)
