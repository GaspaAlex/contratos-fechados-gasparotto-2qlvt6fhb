// GERADO por scripts/build-codigos-cliente-hook.mjs. Não editar apenas uma cópia dos helpers.
onRecordAfterCreateSuccess(function (e) {
  e.next()
  if (e.record.getString('status') !== 'Protocolado Judicial') return
  function resolverSubstituicoes(protocolos) {
    const porId = Object.create(null)
    for (const p of protocolos) porId[p.id] = p
    const resultado = Object.create(null)
    function raiz(id) {
      const visitados = Object.create(null)
      let atual = porId[id]
      while (atual) {
        if (visitados[atual.id]) return ''
        visitados[atual.id] = true
        if (!atual.caso_origem) return atual.id
        atual = porId[atual.caso_origem]
      }
      return ''
    }
    for (const novo of protocolos) {
      if (novo.status !== 'Protocolado Judicial') continue
      const raizNovo = raiz(novo.id)
      if (!raizNovo) continue
      const visitados = Object.create(null)
      visitados[novo.id] = true
      let filho = novo
      while (filho.protocolo_anterior || filho.caso_origem) {
        const pai = porId[filho.protocolo_anterior || filho.caso_origem || '']
        if (!pai || visitados[pai.id] || raiz(pai.id) !== raizNovo) break
        const compartilhados = (filho.contratos || []).some(
          (id) => !!id && (pai.contratos || []).indexOf(id) >= 0,
        )
        if (!compartilhados) break
        visitados[pai.id] = true
        if (pai.status === 'Protocolado Judicial') {
          if (pai.decisao === 'Extinto sem resolução do mérito') {
            if (!resultado[pai.id]) resultado[pai.id] = []
            resultado[pai.id].push(novo.id)
          }
          break
        }
        filho = pai
      }
    }
    return resultado
  }
  function criarRuntime(app, resolverSubstituicoes, BANCO_PALAVRAS, randomHex, agora, criarRecord) {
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
  const banco = [
    'ABACATE',
    'ABACAXI',
    'ABELHA',
    'ABRIGO',
    'ABÓBORA',
    'ACORDEON',
    'AGENDA',
    'AGULHA',
    'ALFACE',
    'ALHO',
    'ALMOFADA',
    'AMARELO',
    'AMENDOIM',
    'AMORA',
    'ANIMAL',
    'ANJO',
    'APITO',
    'AQUÁRIO',
    'AREIA',
    'ARMÁRIO',
    'ASA',
    'AVELÃ',
    'AZALEIA',
    'AZUL',
    'AÇÚCAR',
    'BACIA',
    'BAGAGEM',
    'BALDE',
    'BALEIA',
    'BALÃO',
    'BAMBU',
    'BANANA',
    'BANDEJA',
    'BARCO',
    'BARRIL',
    'BATATA',
    'BEBIDA',
    'BEIJA-FLOR',
    'BENGALA',
    'BIBLIOTECA',
    'BICICLETA',
    'BIGORNA',
    'BISCOITO',
    'BLUSA',
    'BOCEJO',
    'BOLACHA',
    'BOLSA',
    'BONECA',
    'BORBOLETA',
    'BORDADO',
    'BORRACHA',
    'BOTA',
    'BOTÃO',
    'BRANCO',
    'BRINQUEDO',
    'BUZINA',
    'BÚSSOLA',
    'CABELO',
    'CABO',
    'CADEADO',
    'CADEIRA',
    'CAFEZINHO',
    'CAIXA',
    'CAJU',
    'CALDEIRA',
    'CAMA',
    'CAMINHÃO',
    'CAMISA',
    'CAMPO',
    'CANETA',
    'CANOA',
    'CAPIM',
    'CARAMBOLA',
    'CARANGUEJO',
    'CARAVELA',
    'CARNE',
    'CARRO',
    'CARVALHO',
    'CASACA',
    'CASTANHA',
    'CAVALETE',
    'CAVALO',
    'CEBOLA',
    'CELEIRO',
    'CENOURA',
    'CERCA',
    'CHALEIRA',
    'CHAPÉU',
    'CHAVE',
    'CHOCOLATE',
    'CHURRASCO',
    'CHUVEIRO',
    'CIDADE',
    'CIGARRA',
    'CIMENTO',
    'CINEMA',
    'COALHO',
    'COBERTOR',
    'COCO',
    'COELHO',
    'COLAR',
    'COLHER',
    'COLMEIA',
    'COMETA',
    'COMPASSO',
    'CONCHA',
    'COPO',
    'CORDA',
    'CORTINA',
    'CORUJA',
    'COZINHA',
    'CRISTAL',
    'CUBO',
    'DADO',
    'DEDAL',
    'DENTE',
    'DIAMANTE',
    'DOCE',
    'ECLIPSE',
    'ENXADA',
    'ESCADA',
    'ESCOVA',
    'ESMERALDA',
    'ESPADA',
    'ESPELHO',
    'ESTRELA',
    'FACA',
    'FAIXA',
    'FARINHA',
    'FAROFA',
    'FAZENDA',
    'FEIJÃO',
    'FERRO',
    'FESTA',
    'FIGUEIRA',
    'FITA',
    'FLECHA',
    'FLOR',
    'FLORESTA',
    'FOGUETE',
    'FOLHA',
    'FONTE',
    'FORMIGA',
    'FORNO',
    'FRUTA',
    'FUNIL',
    'FÓSFORO',
    'GAIVOTA',
    'GALINHA',
    'GALO',
    'GANSO',
    'GARFO',
    'GARRA',
    'GARRAFA',
    'GATO',
    'GAVETA',
    'GEADA',
    'GELEIA',
    'GELO',
    'GIRASSOL',
    'GIZ',
    'GOIABA',
    'GRALHA',
    'GRAMA',
    'GUARDA-CHUVA',
    'GUITARRA',
    'HARPA',
    'HIPOPÓTAMO',
    'HORTA',
    'IGLU',
    'ILHA',
    'INSETO',
    'ISQUEIRO',
    'JABUTI',
    'JACA',
    'JACARANDÁ',
    'JANELA',
    'JANTAR',
    'JARDIM',
    'JASMIM',
    'JATO',
    'JIBOIA',
    'JOANINHA',
    'JOELHO',
    'JOGO',
    'JORNAL',
    'JUNCO',
    'KIWI',
    'LABIRINTO',
    'LAGO',
    'LAGOSTA',
    'LAMPIÃO',
    'LANCHA',
    'LANTEJOULA',
    'LARANJA',
    'LEITE',
    'LENÇOL',
    'LEQUE',
    'LETRAS',
    'LEÃO',
    'LIMOEIRO',
    'LIMÃO',
    'LIVRO',
    'LOUSA',
    'LUA',
    'LUAR',
    'LUVAS',
    'LUZ',
    'LÁPIS',
    'MACARRÃO',
    'MACHADO',
    'MACIEIRA',
    'MALA',
    'MAMUTE',
    'MAMÃO',
    'MANDIOCA',
    'MANGUEIRA',
    'MANTEIGA',
    'MAQUIAGEM',
    'MARACUJÁ',
    'MARFIM',
    'MAÇÃ',
    'MELANCIA',
    'MENINA',
    'MESA',
    'METEORO',
    'MIGALHA',
    'MILHO',
    'MOEDA',
    'MOENDA',
    'MOGNO',
    'MOLHO',
    'MONTE',
    'MORANGO',
    'NATAL',
    'NAVIO',
    'NEBLINA',
    'NEVE',
    'NINHO',
    'NOITE',
    'NORTE',
    'NUVEM',
    'OCEANO',
    'OLHO',
    'ONÇA',
    'ORELHA',
    'ORVALHO',
    'OSTRA',
    'OVO',
    'PADEIRO',
    'PALHA',
    'PALMEIRA',
    'PAMONHA',
    'PANDEIRO',
    'PANELA',
    'PANQUECA',
    'PAPAGAIO',
    'PAPEL',
    'PARAFUSO',
    'PARQUE',
    'PASSEIO',
    'PASTA',
    'PATO',
    'PAVÃO',
    'PAVÊ',
    'PEDRA',
    'PEIXE',
    'PEPINO',
    'PEROBA',
    'PESCADOR',
    'PIANO',
    'PILÃO',
    'PIMENTA',
    'PINHA',
    'PIPOCA',
    'PISCINA',
    'PLANTAÇÃO',
    'PNEU',
    'POMAR',
    'PONTE',
    'PORTA',
    'PORÃO',
    'POTE',
    'PRATO',
    'PREGO',
    'PRIMAVERA',
    'PUPUNHA',
    'PÉ',
    'PERA',
    'PÊSSEGO',
    'QUADRO',
    'QUEIJO',
    'QUINTAL',
    'QUIOSQUE',
    'RABANETE',
    'RAINHA',
    'RAIO',
    'RAMO',
    'REDE',
    'RELÓGIO',
    'RIBANCEIRA',
    'RIO',
    'ROCAMBOLE',
    'RODA',
    'RODOVIÁRIA',
    'ROLO',
    'ROSA',
    'RUBI',
    'SABIÁ',
    'SABONETE',
    'SACOLA',
    'SAL',
    'SALGADO',
    'SANFONA',
    'SAPATILHA',
    'SAPATO',
    'SAPO',
    'SARDINHA',
    'SAUDADE',
    'SELO',
    'SEMENTE',
    'SERENATA',
    'SERRA',
    'SINO',
    'SOBRADO',
    'SOFÁ',
    'SOL',
    'SORVETE',
    'SUCO',
    'SÍTIO',
    'TALHER',
    'TAMBOR',
    'TANGERINA',
    'TAPETE',
    'TAPEÇARIA',
    'TARDE',
    'TARTARUGA',
    'TATU',
    'TEIA',
    'TELA',
    'TELESCÓPIO',
    'TEMPORAL',
    'TERRA',
    'TIGELA',
    'TIGRE',
    'TIJOLO',
    'TOALHA',
    'TOBOGÃ',
    'TOMATE',
    'TORRE',
    'TORTA',
    'TOUCA',
    'TRATOR',
    'TREM',
    'TREVO',
    'TRIGO',
    'TROVÃO',
    'TUBARÃO',
    'TULIPA',
    'UVA',
    'VACA',
    'VAGALUME',
    'VARANDA',
    'VASO',
    'VELA',
    'VENTANIA',
    'VENTO',
    'VERBENA',
    'VERDE',
    'VESTIDO',
    'VIDRO',
    'VIOLA',
    'VIOLETA',
    'VIOLÃO',
    'VULCÃO',
    'XAROPE',
    'XÍCARA',
    'ZEBRA',
    'ZINCO',
    'ÁGUA',
    'ÁRVORE',
    'ÓCULOS',
  ]
  const runtime = (tx) =>
    criarRuntime(
      tx,
      resolverSubstituicoes,
      banco,
      () => $security.randomStringWithAlphabet(4, '0123456789abcdef'),
      () => new Date().toISOString(),
      (col) => new Record(col),
    )
  try {
    e.app.runInTransaction((tx) => {
      runtime(tx).garantir(e.record.id)
    })
  } catch (_) {
    // O protocolo já foi salvo; não induzir segundo cadastro. Gestor pode recuperar no lote.
    console.error('[CSC] Falha na geração automática; código pendente de geração.')
  }
}, 'protocolo')

onRecordAfterUpdateSuccess(function (e) {
  e.next()
  if (e.record.getString('status') !== 'Protocolado Judicial') return
  function resolverSubstituicoes(protocolos) {
    const porId = Object.create(null)
    for (const p of protocolos) porId[p.id] = p
    const resultado = Object.create(null)
    function raiz(id) {
      const visitados = Object.create(null)
      let atual = porId[id]
      while (atual) {
        if (visitados[atual.id]) return ''
        visitados[atual.id] = true
        if (!atual.caso_origem) return atual.id
        atual = porId[atual.caso_origem]
      }
      return ''
    }
    for (const novo of protocolos) {
      if (novo.status !== 'Protocolado Judicial') continue
      const raizNovo = raiz(novo.id)
      if (!raizNovo) continue
      const visitados = Object.create(null)
      visitados[novo.id] = true
      let filho = novo
      while (filho.protocolo_anterior || filho.caso_origem) {
        const pai = porId[filho.protocolo_anterior || filho.caso_origem || '']
        if (!pai || visitados[pai.id] || raiz(pai.id) !== raizNovo) break
        const compartilhados = (filho.contratos || []).some(
          (id) => !!id && (pai.contratos || []).indexOf(id) >= 0,
        )
        if (!compartilhados) break
        visitados[pai.id] = true
        if (pai.status === 'Protocolado Judicial') {
          if (pai.decisao === 'Extinto sem resolução do mérito') {
            if (!resultado[pai.id]) resultado[pai.id] = []
            resultado[pai.id].push(novo.id)
          }
          break
        }
        filho = pai
      }
    }
    return resultado
  }
  function criarRuntime(app, resolverSubstituicoes, BANCO_PALAVRAS, randomHex, agora, criarRecord) {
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
  const banco = [
    'ABACATE',
    'ABACAXI',
    'ABELHA',
    'ABRIGO',
    'ABÓBORA',
    'ACORDEON',
    'AGENDA',
    'AGULHA',
    'ALFACE',
    'ALHO',
    'ALMOFADA',
    'AMARELO',
    'AMENDOIM',
    'AMORA',
    'ANIMAL',
    'ANJO',
    'APITO',
    'AQUÁRIO',
    'AREIA',
    'ARMÁRIO',
    'ASA',
    'AVELÃ',
    'AZALEIA',
    'AZUL',
    'AÇÚCAR',
    'BACIA',
    'BAGAGEM',
    'BALDE',
    'BALEIA',
    'BALÃO',
    'BAMBU',
    'BANANA',
    'BANDEJA',
    'BARCO',
    'BARRIL',
    'BATATA',
    'BEBIDA',
    'BEIJA-FLOR',
    'BENGALA',
    'BIBLIOTECA',
    'BICICLETA',
    'BIGORNA',
    'BISCOITO',
    'BLUSA',
    'BOCEJO',
    'BOLACHA',
    'BOLSA',
    'BONECA',
    'BORBOLETA',
    'BORDADO',
    'BORRACHA',
    'BOTA',
    'BOTÃO',
    'BRANCO',
    'BRINQUEDO',
    'BUZINA',
    'BÚSSOLA',
    'CABELO',
    'CABO',
    'CADEADO',
    'CADEIRA',
    'CAFEZINHO',
    'CAIXA',
    'CAJU',
    'CALDEIRA',
    'CAMA',
    'CAMINHÃO',
    'CAMISA',
    'CAMPO',
    'CANETA',
    'CANOA',
    'CAPIM',
    'CARAMBOLA',
    'CARANGUEJO',
    'CARAVELA',
    'CARNE',
    'CARRO',
    'CARVALHO',
    'CASACA',
    'CASTANHA',
    'CAVALETE',
    'CAVALO',
    'CEBOLA',
    'CELEIRO',
    'CENOURA',
    'CERCA',
    'CHALEIRA',
    'CHAPÉU',
    'CHAVE',
    'CHOCOLATE',
    'CHURRASCO',
    'CHUVEIRO',
    'CIDADE',
    'CIGARRA',
    'CIMENTO',
    'CINEMA',
    'COALHO',
    'COBERTOR',
    'COCO',
    'COELHO',
    'COLAR',
    'COLHER',
    'COLMEIA',
    'COMETA',
    'COMPASSO',
    'CONCHA',
    'COPO',
    'CORDA',
    'CORTINA',
    'CORUJA',
    'COZINHA',
    'CRISTAL',
    'CUBO',
    'DADO',
    'DEDAL',
    'DENTE',
    'DIAMANTE',
    'DOCE',
    'ECLIPSE',
    'ENXADA',
    'ESCADA',
    'ESCOVA',
    'ESMERALDA',
    'ESPADA',
    'ESPELHO',
    'ESTRELA',
    'FACA',
    'FAIXA',
    'FARINHA',
    'FAROFA',
    'FAZENDA',
    'FEIJÃO',
    'FERRO',
    'FESTA',
    'FIGUEIRA',
    'FITA',
    'FLECHA',
    'FLOR',
    'FLORESTA',
    'FOGUETE',
    'FOLHA',
    'FONTE',
    'FORMIGA',
    'FORNO',
    'FRUTA',
    'FUNIL',
    'FÓSFORO',
    'GAIVOTA',
    'GALINHA',
    'GALO',
    'GANSO',
    'GARFO',
    'GARRA',
    'GARRAFA',
    'GATO',
    'GAVETA',
    'GEADA',
    'GELEIA',
    'GELO',
    'GIRASSOL',
    'GIZ',
    'GOIABA',
    'GRALHA',
    'GRAMA',
    'GUARDA-CHUVA',
    'GUITARRA',
    'HARPA',
    'HIPOPÓTAMO',
    'HORTA',
    'IGLU',
    'ILHA',
    'INSETO',
    'ISQUEIRO',
    'JABUTI',
    'JACA',
    'JACARANDÁ',
    'JANELA',
    'JANTAR',
    'JARDIM',
    'JASMIM',
    'JATO',
    'JIBOIA',
    'JOANINHA',
    'JOELHO',
    'JOGO',
    'JORNAL',
    'JUNCO',
    'KIWI',
    'LABIRINTO',
    'LAGO',
    'LAGOSTA',
    'LAMPIÃO',
    'LANCHA',
    'LANTEJOULA',
    'LARANJA',
    'LEITE',
    'LENÇOL',
    'LEQUE',
    'LETRAS',
    'LEÃO',
    'LIMOEIRO',
    'LIMÃO',
    'LIVRO',
    'LOUSA',
    'LUA',
    'LUAR',
    'LUVAS',
    'LUZ',
    'LÁPIS',
    'MACARRÃO',
    'MACHADO',
    'MACIEIRA',
    'MALA',
    'MAMUTE',
    'MAMÃO',
    'MANDIOCA',
    'MANGUEIRA',
    'MANTEIGA',
    'MAQUIAGEM',
    'MARACUJÁ',
    'MARFIM',
    'MAÇÃ',
    'MELANCIA',
    'MENINA',
    'MESA',
    'METEORO',
    'MIGALHA',
    'MILHO',
    'MOEDA',
    'MOENDA',
    'MOGNO',
    'MOLHO',
    'MONTE',
    'MORANGO',
    'NATAL',
    'NAVIO',
    'NEBLINA',
    'NEVE',
    'NINHO',
    'NOITE',
    'NORTE',
    'NUVEM',
    'OCEANO',
    'OLHO',
    'ONÇA',
    'ORELHA',
    'ORVALHO',
    'OSTRA',
    'OVO',
    'PADEIRO',
    'PALHA',
    'PALMEIRA',
    'PAMONHA',
    'PANDEIRO',
    'PANELA',
    'PANQUECA',
    'PAPAGAIO',
    'PAPEL',
    'PARAFUSO',
    'PARQUE',
    'PASSEIO',
    'PASTA',
    'PATO',
    'PAVÃO',
    'PAVÊ',
    'PEDRA',
    'PEIXE',
    'PEPINO',
    'PEROBA',
    'PESCADOR',
    'PIANO',
    'PILÃO',
    'PIMENTA',
    'PINHA',
    'PIPOCA',
    'PISCINA',
    'PLANTAÇÃO',
    'PNEU',
    'POMAR',
    'PONTE',
    'PORTA',
    'PORÃO',
    'POTE',
    'PRATO',
    'PREGO',
    'PRIMAVERA',
    'PUPUNHA',
    'PÉ',
    'PERA',
    'PÊSSEGO',
    'QUADRO',
    'QUEIJO',
    'QUINTAL',
    'QUIOSQUE',
    'RABANETE',
    'RAINHA',
    'RAIO',
    'RAMO',
    'REDE',
    'RELÓGIO',
    'RIBANCEIRA',
    'RIO',
    'ROCAMBOLE',
    'RODA',
    'RODOVIÁRIA',
    'ROLO',
    'ROSA',
    'RUBI',
    'SABIÁ',
    'SABONETE',
    'SACOLA',
    'SAL',
    'SALGADO',
    'SANFONA',
    'SAPATILHA',
    'SAPATO',
    'SAPO',
    'SARDINHA',
    'SAUDADE',
    'SELO',
    'SEMENTE',
    'SERENATA',
    'SERRA',
    'SINO',
    'SOBRADO',
    'SOFÁ',
    'SOL',
    'SORVETE',
    'SUCO',
    'SÍTIO',
    'TALHER',
    'TAMBOR',
    'TANGERINA',
    'TAPETE',
    'TAPEÇARIA',
    'TARDE',
    'TARTARUGA',
    'TATU',
    'TEIA',
    'TELA',
    'TELESCÓPIO',
    'TEMPORAL',
    'TERRA',
    'TIGELA',
    'TIGRE',
    'TIJOLO',
    'TOALHA',
    'TOBOGÃ',
    'TOMATE',
    'TORRE',
    'TORTA',
    'TOUCA',
    'TRATOR',
    'TREM',
    'TREVO',
    'TRIGO',
    'TROVÃO',
    'TUBARÃO',
    'TULIPA',
    'UVA',
    'VACA',
    'VAGALUME',
    'VARANDA',
    'VASO',
    'VELA',
    'VENTANIA',
    'VENTO',
    'VERBENA',
    'VERDE',
    'VESTIDO',
    'VIDRO',
    'VIOLA',
    'VIOLETA',
    'VIOLÃO',
    'VULCÃO',
    'XAROPE',
    'XÍCARA',
    'ZEBRA',
    'ZINCO',
    'ÁGUA',
    'ÁRVORE',
    'ÓCULOS',
  ]
  const runtime = (tx) =>
    criarRuntime(
      tx,
      resolverSubstituicoes,
      banco,
      () => $security.randomStringWithAlphabet(4, '0123456789abcdef'),
      () => new Date().toISOString(),
      (col) => new Record(col),
    )
  try {
    if (e.record.original().getString('status') === 'Protocolado Judicial') return
    e.app.runInTransaction((tx) => {
      runtime(tx).garantir(e.record.id)
    })
  } catch (_) {
    // O protocolo já foi salvo; não induzir segundo cadastro. Gestor pode recuperar no lote.
    console.error('[CSC] Falha na geração automática; código pendente de geração.')
  }
}, 'protocolo')

routerAdd(
  'POST',
  '/backend/v1/gasparotto/codigos-cliente/{acao}/{protocolo}/{versao}',
  function (e) {
    e.response.header().set('Cache-Control', 'no-store, private')
    if (!e.auth || e.auth.collection().name !== 'users')
      return e.json(401, { error: 'Autenticação necessária.' })
    const acao = e.request.pathValue('acao')
    const id = e.request.pathValue('protocolo')
    const versao = e.request.pathValue('versao')
    if (['listar', 'revelar', 'marcar', 'lote', 'substituir'].indexOf(acao) < 0)
      return e.json(400, { error: 'Ação inválida.' })
    function resolverSubstituicoes(protocolos) {
      const porId = Object.create(null)
      for (const p of protocolos) porId[p.id] = p
      const resultado = Object.create(null)
      function raiz(id) {
        const visitados = Object.create(null)
        let atual = porId[id]
        while (atual) {
          if (visitados[atual.id]) return ''
          visitados[atual.id] = true
          if (!atual.caso_origem) return atual.id
          atual = porId[atual.caso_origem]
        }
        return ''
      }
      for (const novo of protocolos) {
        if (novo.status !== 'Protocolado Judicial') continue
        const raizNovo = raiz(novo.id)
        if (!raizNovo) continue
        const visitados = Object.create(null)
        visitados[novo.id] = true
        let filho = novo
        while (filho.protocolo_anterior || filho.caso_origem) {
          const pai = porId[filho.protocolo_anterior || filho.caso_origem || '']
          if (!pai || visitados[pai.id] || raiz(pai.id) !== raizNovo) break
          const compartilhados = (filho.contratos || []).some(
            (id) => !!id && (pai.contratos || []).indexOf(id) >= 0,
          )
          if (!compartilhados) break
          visitados[pai.id] = true
          if (pai.status === 'Protocolado Judicial') {
            if (pai.decisao === 'Extinto sem resolução do mérito') {
              if (!resultado[pai.id]) resultado[pai.id] = []
              resultado[pai.id].push(novo.id)
            }
            break
          }
          filho = pai
        }
      }
      return resultado
    }
    function criarRuntime(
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
          if (typeof h !== 'string' || !/^[0-9a-f]{4}$/.test(h))
            throw new Error('CSC_ALEATORIEDADE')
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
    const banco = [
      'ABACATE',
      'ABACAXI',
      'ABELHA',
      'ABRIGO',
      'ABÓBORA',
      'ACORDEON',
      'AGENDA',
      'AGULHA',
      'ALFACE',
      'ALHO',
      'ALMOFADA',
      'AMARELO',
      'AMENDOIM',
      'AMORA',
      'ANIMAL',
      'ANJO',
      'APITO',
      'AQUÁRIO',
      'AREIA',
      'ARMÁRIO',
      'ASA',
      'AVELÃ',
      'AZALEIA',
      'AZUL',
      'AÇÚCAR',
      'BACIA',
      'BAGAGEM',
      'BALDE',
      'BALEIA',
      'BALÃO',
      'BAMBU',
      'BANANA',
      'BANDEJA',
      'BARCO',
      'BARRIL',
      'BATATA',
      'BEBIDA',
      'BEIJA-FLOR',
      'BENGALA',
      'BIBLIOTECA',
      'BICICLETA',
      'BIGORNA',
      'BISCOITO',
      'BLUSA',
      'BOCEJO',
      'BOLACHA',
      'BOLSA',
      'BONECA',
      'BORBOLETA',
      'BORDADO',
      'BORRACHA',
      'BOTA',
      'BOTÃO',
      'BRANCO',
      'BRINQUEDO',
      'BUZINA',
      'BÚSSOLA',
      'CABELO',
      'CABO',
      'CADEADO',
      'CADEIRA',
      'CAFEZINHO',
      'CAIXA',
      'CAJU',
      'CALDEIRA',
      'CAMA',
      'CAMINHÃO',
      'CAMISA',
      'CAMPO',
      'CANETA',
      'CANOA',
      'CAPIM',
      'CARAMBOLA',
      'CARANGUEJO',
      'CARAVELA',
      'CARNE',
      'CARRO',
      'CARVALHO',
      'CASACA',
      'CASTANHA',
      'CAVALETE',
      'CAVALO',
      'CEBOLA',
      'CELEIRO',
      'CENOURA',
      'CERCA',
      'CHALEIRA',
      'CHAPÉU',
      'CHAVE',
      'CHOCOLATE',
      'CHURRASCO',
      'CHUVEIRO',
      'CIDADE',
      'CIGARRA',
      'CIMENTO',
      'CINEMA',
      'COALHO',
      'COBERTOR',
      'COCO',
      'COELHO',
      'COLAR',
      'COLHER',
      'COLMEIA',
      'COMETA',
      'COMPASSO',
      'CONCHA',
      'COPO',
      'CORDA',
      'CORTINA',
      'CORUJA',
      'COZINHA',
      'CRISTAL',
      'CUBO',
      'DADO',
      'DEDAL',
      'DENTE',
      'DIAMANTE',
      'DOCE',
      'ECLIPSE',
      'ENXADA',
      'ESCADA',
      'ESCOVA',
      'ESMERALDA',
      'ESPADA',
      'ESPELHO',
      'ESTRELA',
      'FACA',
      'FAIXA',
      'FARINHA',
      'FAROFA',
      'FAZENDA',
      'FEIJÃO',
      'FERRO',
      'FESTA',
      'FIGUEIRA',
      'FITA',
      'FLECHA',
      'FLOR',
      'FLORESTA',
      'FOGUETE',
      'FOLHA',
      'FONTE',
      'FORMIGA',
      'FORNO',
      'FRUTA',
      'FUNIL',
      'FÓSFORO',
      'GAIVOTA',
      'GALINHA',
      'GALO',
      'GANSO',
      'GARFO',
      'GARRA',
      'GARRAFA',
      'GATO',
      'GAVETA',
      'GEADA',
      'GELEIA',
      'GELO',
      'GIRASSOL',
      'GIZ',
      'GOIABA',
      'GRALHA',
      'GRAMA',
      'GUARDA-CHUVA',
      'GUITARRA',
      'HARPA',
      'HIPOPÓTAMO',
      'HORTA',
      'IGLU',
      'ILHA',
      'INSETO',
      'ISQUEIRO',
      'JABUTI',
      'JACA',
      'JACARANDÁ',
      'JANELA',
      'JANTAR',
      'JARDIM',
      'JASMIM',
      'JATO',
      'JIBOIA',
      'JOANINHA',
      'JOELHO',
      'JOGO',
      'JORNAL',
      'JUNCO',
      'KIWI',
      'LABIRINTO',
      'LAGO',
      'LAGOSTA',
      'LAMPIÃO',
      'LANCHA',
      'LANTEJOULA',
      'LARANJA',
      'LEITE',
      'LENÇOL',
      'LEQUE',
      'LETRAS',
      'LEÃO',
      'LIMOEIRO',
      'LIMÃO',
      'LIVRO',
      'LOUSA',
      'LUA',
      'LUAR',
      'LUVAS',
      'LUZ',
      'LÁPIS',
      'MACARRÃO',
      'MACHADO',
      'MACIEIRA',
      'MALA',
      'MAMUTE',
      'MAMÃO',
      'MANDIOCA',
      'MANGUEIRA',
      'MANTEIGA',
      'MAQUIAGEM',
      'MARACUJÁ',
      'MARFIM',
      'MAÇÃ',
      'MELANCIA',
      'MENINA',
      'MESA',
      'METEORO',
      'MIGALHA',
      'MILHO',
      'MOEDA',
      'MOENDA',
      'MOGNO',
      'MOLHO',
      'MONTE',
      'MORANGO',
      'NATAL',
      'NAVIO',
      'NEBLINA',
      'NEVE',
      'NINHO',
      'NOITE',
      'NORTE',
      'NUVEM',
      'OCEANO',
      'OLHO',
      'ONÇA',
      'ORELHA',
      'ORVALHO',
      'OSTRA',
      'OVO',
      'PADEIRO',
      'PALHA',
      'PALMEIRA',
      'PAMONHA',
      'PANDEIRO',
      'PANELA',
      'PANQUECA',
      'PAPAGAIO',
      'PAPEL',
      'PARAFUSO',
      'PARQUE',
      'PASSEIO',
      'PASTA',
      'PATO',
      'PAVÃO',
      'PAVÊ',
      'PEDRA',
      'PEIXE',
      'PEPINO',
      'PEROBA',
      'PESCADOR',
      'PIANO',
      'PILÃO',
      'PIMENTA',
      'PINHA',
      'PIPOCA',
      'PISCINA',
      'PLANTAÇÃO',
      'PNEU',
      'POMAR',
      'PONTE',
      'PORTA',
      'PORÃO',
      'POTE',
      'PRATO',
      'PREGO',
      'PRIMAVERA',
      'PUPUNHA',
      'PÉ',
      'PERA',
      'PÊSSEGO',
      'QUADRO',
      'QUEIJO',
      'QUINTAL',
      'QUIOSQUE',
      'RABANETE',
      'RAINHA',
      'RAIO',
      'RAMO',
      'REDE',
      'RELÓGIO',
      'RIBANCEIRA',
      'RIO',
      'ROCAMBOLE',
      'RODA',
      'RODOVIÁRIA',
      'ROLO',
      'ROSA',
      'RUBI',
      'SABIÁ',
      'SABONETE',
      'SACOLA',
      'SAL',
      'SALGADO',
      'SANFONA',
      'SAPATILHA',
      'SAPATO',
      'SAPO',
      'SARDINHA',
      'SAUDADE',
      'SELO',
      'SEMENTE',
      'SERENATA',
      'SERRA',
      'SINO',
      'SOBRADO',
      'SOFÁ',
      'SOL',
      'SORVETE',
      'SUCO',
      'SÍTIO',
      'TALHER',
      'TAMBOR',
      'TANGERINA',
      'TAPETE',
      'TAPEÇARIA',
      'TARDE',
      'TARTARUGA',
      'TATU',
      'TEIA',
      'TELA',
      'TELESCÓPIO',
      'TEMPORAL',
      'TERRA',
      'TIGELA',
      'TIGRE',
      'TIJOLO',
      'TOALHA',
      'TOBOGÃ',
      'TOMATE',
      'TORRE',
      'TORTA',
      'TOUCA',
      'TRATOR',
      'TREM',
      'TREVO',
      'TRIGO',
      'TROVÃO',
      'TUBARÃO',
      'TULIPA',
      'UVA',
      'VACA',
      'VAGALUME',
      'VARANDA',
      'VASO',
      'VELA',
      'VENTANIA',
      'VENTO',
      'VERBENA',
      'VERDE',
      'VESTIDO',
      'VIDRO',
      'VIOLA',
      'VIOLETA',
      'VIOLÃO',
      'VULCÃO',
      'XAROPE',
      'XÍCARA',
      'ZEBRA',
      'ZINCO',
      'ÁGUA',
      'ÁRVORE',
      'ÓCULOS',
    ]
    const runtime = (tx) =>
      criarRuntime(
        tx,
        resolverSubstituicoes,
        banco,
        () => $security.randomStringWithAlphabet(4, '0123456789abcdef'),
        () => new Date().toISOString(),
        (col) => new Record(col),
      )
    let status = 200,
      resposta = null
    try {
      e.app.runInTransaction((tx) => {
        // Perfil atual obtido no servidor, nunca do corpo, query ou estado da UI.
        const usuario = tx.findRecordById('users', e.auth.id)
        const perfil = usuario.getString('perfil')
        if (perfil !== 'gestor' && perfil !== 'colaborador') {
          status = 403
          resposta = { error: 'Perfil não autorizado.' }
          return
        }
        if ((acao === 'lote' || acao === 'substituir') && perfil !== 'gestor') {
          status = 403
          resposta = { error: 'Exclusivo do gestor.' }
          return
        }
        if (acao === 'lote' && versao !== 'confirmar') {
          status = 400
          resposta = { error: 'Confirmação necessária.' }
          return
        }
        const svc = runtime(tx)
        if (acao === 'listar') resposta = { itens: svc.listar() }
        else if (acao === 'revelar') resposta = svc.revelar(id)
        else if (acao === 'marcar') resposta = svc.marcar(id, versao, usuario.id)
        else if (acao === 'lote') resposta = svc.lote(usuario.id)
        else resposta = svc.substituir(id, versao, usuario.id)
        if (!resposta) {
          status = 409
          resposta = { error: 'Código indisponível ou alterado; atualize a consulta.' }
        }
      })
      return e.json(status, resposta)
    } catch (_) {
      // Não devolver erros de índices, payloads ou palavras em logs/respostas.
      console.error('[CSC] Falha em operação de códigos.')
      return e.json(500, { error: 'Não foi possível completar a operação. Tente novamente.' })
    }
  },
)
