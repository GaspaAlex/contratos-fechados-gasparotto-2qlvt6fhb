// Fonte canônica do runtime. O gerador incorpora esta função nos callbacks
// isolados de JSVM, como os bundles existentes de Contracheques.
export function criarRuntime(
  app,
  resolverSubstituicoes,
  BANCO_PALAVRAS,
  randomHex,
  agora,
  criarRecord,
) {
  const COL = 'codigos_seguranca_cliente'
  const JUD = 'Protocolado Judicial'
  const porId = Object.create(null)
  const protocolos = app.findRecordsByFilter('protocolo', '', '+id', 0, 0).map((r) => {
    const p = {
      id: r.id,
      status: r.getString('status'),
      decisao: r.getString('decisao'),
      protocolo_anterior: r.getString('protocolo_anterior'),
      caso_origem: r.getString('caso_origem'),
      contratos: r.getStringSlice('contratos') || [],
      nome: r.getString('nome'),
    }
    porId[p.id] = p
    return p
  })
  const substituicoes = resolverSubstituicoes(protocolos)
  const registros = app.findRecordsByFilter(COL, '', '+id', 0, 0)
  const ativos = Object.create(null),
    historico = Object.create(null),
    usadas = Object.create(null)
  for (const r of registros) {
    const id = r.getString('protocolo')
    historico[id] = true
    usadas[r.getString('chave')] = true
    if (r.getString('situacao') === 'ativo') {
      if (ativos[id]) throw new Error('CSC_INTEGRIDADE')
      ativos[id] = r
    }
  }
  function elegivel(id) {
    return !!porId[id] && porId[id].status === JUD && !substituicoes[id]
  }
  function indiceSeguro() {
    const n = BANCO_PALAVRAS.length
    if (n < 200 || n > 65536) throw new Error('CSC_BANCO')
    const limite = Math.floor(65536 / n) * n
    for (let i = 0; i < 64; i++) {
      const h = randomHex()
      if (typeof h !== 'string' || !/^[0-9a-f]{4}$/.test(h)) throw new Error('CSC_ALEATORIEDADE')
      const v = parseInt(h, 16)
      if (v < limite) return v % n
    }
    throw new Error('CSC_ALEATORIEDADE')
  }
  function palavras() {
    for (let tentativa = 0; tentativa < 128; tentativa++) {
      const a = BANCO_PALAVRAS[indiceSeguro()],
        b = BANCO_PALAVRAS[indiceSeguro()],
        c = BANCO_PALAVRAS[indiceSeguro()]
      if (a === b || b === c || a === c) continue
      const chave = [a, b, c].sort().join(' – ')
      if (!usadas[chave]) return { codigo: [a, b, c].join(' – '), chave }
    }
    throw new Error('CSC_COLISAO')
  }
  function criar(id) {
    const p = palavras()
    const r = criarRecord(app.findCollectionByNameOrId(COL))
    r.set('protocolo', id)
    r.set('codigo', p.codigo)
    r.set('chave', p.chave)
    r.set('situacao', 'ativo')
    r.set('gerado_em', agora())
    app.save(r) // índices únicos são a barreira final, também em concorrência
    usadas[p.chave] = true
    historico[id] = true
    ativos[id] = r
    return r
  }
  function revogar(id, motivo, por, porProtocolo) {
    const r = ativos[id]
    if (!r) return false
    r.set('situacao', 'substituido')
    r.set('substituido_em', agora())
    r.set('motivo_substituicao', motivo)
    r.set('substituido_por', por || '')
    r.set('substituido_por_protocolo', porProtocolo || '')
    app.save(r)
    delete ativos[id]
    return true
  }
  // Só revoga predecessores com um caminho comprovado até um sucessor ativo.
  // Se há ramificações, basta um sucessor judicial elegível com código ativo.
  function sucessorAtivo(id, visitados) {
    if (visitados[id]) return ''
    visitados[id] = true
    for (const filho of substituicoes[id] || []) {
      if (elegivel(filho) && ativos[filho]) return filho
      const terminal = sucessorAtivo(filho, visitados)
      if (terminal) return terminal
    }
    return ''
  }
  function reconciliar(ator, alvo) {
    let revogados = 0
    for (const id of Object.keys(substituicoes)) {
      if (!ativos[id]) continue
      const terminal = sucessorAtivo(id, Object.create(null))
      if (
        terminal &&
        (!alvo || terminal === alvo) &&
        revogar(id, 'novo_ajuizamento', ator, terminal)
      )
        revogados++
    }
    return revogados
  }
  function garantir(id) {
    let gerados = 0
    if (elegivel(id) && !historico[id]) {
      criar(id)
      gerados++
    }
    return { gerados, revogados: reconciliar('', id) }
  }
  function lote(ator) {
    let gerados = 0
    for (const p of protocolos) {
      if (elegivel(p.id) && !historico[p.id]) {
        criar(p.id)
        gerados++
      }
    }
    return { gerados, revogados: reconciliar(ator) }
  }
  function metadado(id) {
    const r = elegivel(id) ? ativos[id] : null
    if (!r)
      return {
        protocolo: id,
        estado: substituicoes[id] || historico[id] ? 'substituido' : 'indisponivel',
      }
    const envio = r.getString('enviado_em')
    return {
      protocolo: id,
      codigoId: r.id,
      estado: envio ? 'enviado' : 'aguardando',
      enviado_em: envio,
    }
  }
  function listar() {
    return protocolos.filter((p) => p.status === JUD).map((p) => metadado(p.id))
  }
  function revelar(id) {
    if (!elegivel(id) || !ativos[id]) return null
    return Object.assign({}, metadado(id), {
      nome: porId[id].nome,
      codigo: ativos[id].getString('codigo'),
    })
  }
  function marcar(id, versao, ator) {
    if (!elegivel(id) || !ativos[id] || ativos[id].id !== versao) return null
    const r = ativos[id]
    if (!r.getString('enviado_em')) {
      r.set('enviado_em', agora())
      r.set('enviado_por', ator)
      app.save(r)
    }
    return metadado(id)
  }
  function substituir(id, versao, ator) {
    if (!elegivel(id) || !ativos[id] || ativos[id].id !== versao) return null
    revogar(id, 'rotacao', ator, '')
    criar(id)
    return metadado(id) // novas palavras somente em revelar
  }
  return { garantir, lote, listar, revelar, marcar, substituir }
}
