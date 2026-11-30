// BUILD C4-A — CADASTRO FUNCIONAL (módulo Contracheques)
// ============================================================
// Versão CONSOLIDADA da migration da rodada anterior (que continha também
// férias e 13º — fora do escopo autorizado e NUNCA aplicada). Restam apenas
// os campos do cadastro funcional em cc_participantes:
//   • admissao (date, opcional — NADA é preenchido automaticamente)
//   • cargo (text, opcional)
//   • departamento (text, opcional)
//
// ACESSO: cc_participantes já existe (0111) com as regras restritivas do
// módulo (só o usuário autorizado — ID interno ou e-mail de fallback);
// nenhuma regra pública é criada. Nenhum registro é criado ou alterado
// (nada fictício; prévia e produção compartilham o banco). Idempotente.
//
// Correção da causa do erro "sql: no rows in result set" da rodada abortada:
// os guards usavam uma busca de existência de outra collection (a de férias,
// nunca criada) — no PocketBase essa busca LANÇA quando a collection não
// existe (não devolve null), abortando a migration inteira. Aqui só se toca
// em cc_participantes, que comprovadamente existe (0111), e os guards de
// campo usam fields.getByName, que devolve null com segurança.

migrate(
  (app) => {
    const participantes = app.findCollectionByNameOrId('cc_participantes')
    let mudou = false
    if (!participantes.fields.getByName('admissao')) {
      participantes.fields.add(
        new DateField({ name: 'admissao' }), // sem required: nada é presumido
      )
      mudou = true
    }
    if (!participantes.fields.getByName('cargo')) {
      participantes.fields.add(new TextField({ name: 'cargo', max: 120 }))
      mudou = true
    }
    if (!participantes.fields.getByName('departamento')) {
      participantes.fields.add(new TextField({ name: 'departamento', max: 120 }))
      mudou = true
    }
    if (mudou) app.save(participantes)
  },
  (app) => {
    // Down aditivo e idempotente: remove só o que esta migration acrescenta.
    try {
      const participantes = app.findCollectionByNameOrId('cc_participantes')
      if (participantes.fields.getByName('admissao')) participantes.fields.removeByName('admissao')
      if (participantes.fields.getByName('cargo')) participantes.fields.removeByName('cargo')
      if (participantes.fields.getByName('departamento'))
        participantes.fields.removeByName('departamento')
      app.save(participantes)
    } catch {}
  },
)
