// CSC-1. Aditiva, sem backfill e sem alteração de regras/coleções existentes.
// ID textual do protocolo: exclusões operacionais não apagam histórico nem
// passam a ser bloqueadas. Rotas conferem a existência do protocolo.
migrate(
  (app) => {
    const col = new Collection({
      type: 'base',
      name: 'codigos_seguranca_cliente',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'text', name: 'protocolo', required: true, max: 40 },
        { type: 'text', name: 'codigo', required: true, max: 180 },
        { type: 'text', name: 'chave', required: true, max: 180 },
        {
          type: 'select',
          name: 'situacao',
          required: true,
          maxSelect: 1,
          values: ['ativo', 'substituido'],
        },
        { type: 'date', name: 'gerado_em', required: true },
        { type: 'date', name: 'enviado_em' },
        { type: 'text', name: 'enviado_por', max: 40 },
        { type: 'date', name: 'substituido_em' },
        { type: 'text', name: 'substituido_por', max: 40 },
        { type: 'text', name: 'substituido_por_protocolo', max: 40 },
        {
          type: 'select',
          name: 'motivo_substituicao',
          maxSelect: 1,
          values: ['novo_ajuizamento', 'rotacao'],
        },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_csc_codigo ON codigos_seguranca_cliente (codigo)',
        'CREATE UNIQUE INDEX idx_csc_chave ON codigos_seguranca_cliente (chave)',
        "CREATE UNIQUE INDEX idx_csc_ativo ON codigos_seguranca_cliente (protocolo) WHERE situacao = 'ativo'",
        'CREATE INDEX idx_csc_protocolo ON codigos_seguranca_cliente (protocolo)',
      ],
    })
    app.save(col)
  },
  () => {
    throw new Error(
      'CSC: reversão do histórico de códigos exige plano autorizado; sem exclusão automática.',
    )
  },
)
