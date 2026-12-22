migrate((app) => {
  const data = [
    { nome: "José Renato de Godoi", valor_rpv: 5793.43, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "-", cpf: "-", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Pedro Zeferino da Silva", valor_rpv: 62000, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "5002009-21.2021.4.03.6327", cpf: "055.439.258-59", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Jordana da Silva Dias", valor_rpv: 12472.63, sucumbencia: 0, status: "Recebido", numero_processo: "1000015-59.2025.4.01.3508", cpf: "033.288.601-85", tipo: "RPV", recebido: true, previsao_pagamento: "01/2026" },
    { nome: "Natália dos Santos Conceição", valor_rpv: 164830.14, sucumbencia: 0, status: "Aguardando Alvará", numero_processo: "1002650-42.2019.8.26.0097", cpf: "353.985.878-46", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Vitor Silvano - Ivanete Silvano", valor_rpv: 97940.82, sucumbencia: 0, status: "Recebido", numero_processo: "5005663-67.2022.4.03.6331", cpf: "460.913.928-67", tipo: "RPV", recebido: true, previsao_pagamento: "01/2026" },
    { nome: "Silmara Cristina de Souza", valor_rpv: 180813.42, sucumbencia: 8294.435, status: "Aguardando pagamento", numero_processo: "0162193-77.2024.8.26.0500", cpf: "367.632.668-71", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Jociel Deigds dos Santos", valor_rpv: 0, sucumbencia: 16224.16, status: "Aguardando pagto sucumbência", numero_processo: "1000343-02.2024.8.26.0660", cpf: "306.935.718-02", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Marli Ribeiro Forte", valor_rpv: 16176.73, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "0001374-43.2025.8.26.0077", cpf: "-", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Itamir Ribeiro da Silva", valor_rpv: 91080, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "1005853-05.2023.4.01.3200", cpf: "053.541.612-15", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Nilva Santos Montalvão", valor_rpv: 38823.11, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5007107-04.2023.4.03.6331", cpf: "117.442.808-27", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Juvenal José dos Santos", valor_rpv: 46841.29, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0005857-26.2020.4.03.6331", cpf: "063.100.298-78", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Marli Ramos Padoan", valor_rpv: 79850.58, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "5001235-42.2022.4.03.6331", cpf: "264.377.728-08", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Magdo Grey do Nascimento", valor_rpv: 27547.7, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "5003001-33.2022.4.03.6331", cpf: "148.250.018-31", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Nilson de Mello", valor_rpv: 57270.38, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5007867-50.2023.4.03.6331", cpf: "117.339.968-26", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "William Barbosa dos Santos Sudário", valor_rpv: 58043.34, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "6005577-20.2025.4.06.3800", cpf: "076.481.166-50", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Eid dos Santos Ferreira", valor_rpv: 87949.53, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5000022-98.2022.4.03.6331", cpf: "136.958.618-35", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Paulo Sérgio Izidoro", valor_rpv: 64404.39, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5008184-72.2024.8.13.0035", cpf: "040.434.526-32", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Elizabeth Alves Falcão", valor_rpv: 56732.21, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5004816-65.2022.4.03.6331", cpf: "119.982.578-60", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "José Caetano Maurício", valor_rpv: 52626.96, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5004173-73.2023.4.03.6331", cpf: "023.642.348-7", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Dawson Pedro Alves Moreira", valor_rpv: 10567.33, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5006190-82.2023.4.03.6331", cpf: "874.838.748-72", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Aline da Silva Ferreira", valor_rpv: 39934.16, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "5006207-55.2022.4.03.6331", cpf: "361.548.278-65", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Rildo Pereira de Carvalho", valor_rpv: 73275, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0007856-77.2021.4.03.6331", cpf: "095.646.178-63", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Jurandi José de Oliveira", valor_rpv: 50349.84, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0006762-94.2021.4.03.6331", cpf: "021.857.858-00", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Rita Maria de Souza Meneguim", valor_rpv: 32948.07, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0006646-88.2021.4.03.6331", cpf: "204.499.528-00", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Roberto de Moraes Cordeiro", valor_rpv: 22058.01, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0008334-85.2021.4.03.6331", cpf: "067.400.118-42", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Flavio Rogerio Scaramelli de Sá", valor_rpv: 62709.52, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0002113-23.2020.4.03.6331", cpf: "626.916.861-91", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "João Batista de Oliveira Castro", valor_rpv: 82119.34, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "1005615-20.2023.4.01.3900", cpf: "103.453.612-53", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Artur Alves Teixeira", valor_rpv: 27618.39, sucumbencia: 0, status: "Aguardando pagamento", numero_processo: "5052809-29.2024.4.03.6301", cpf: "-", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Neide Alves Moreira", valor_rpv: 109104.93, sucumbencia: 0, status: "Aguardando cálculo", numero_processo: "0004510-21.2021.4.03.6331", cpf: "330.690.478-31", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Franciele Vitória de Souza Procópio", valor_rpv: 51935.26, sucumbencia: 0, status: "Aguardando cálculo", numero_processo: "5001695-19.2024.4.03.6344", cpf: "470.144.198-89", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Nilce Maria Canafistula Mendes", valor_rpv: 90749.09, sucumbencia: 0, status: "Aguardando expedição", numero_processo: "0003756-73.2023.4.05.8103", cpf: "379.818.203-59", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Werton José da Silva", valor_rpv: 86449.02, sucumbencia: 0, status: "Cálculo Impugnado", numero_processo: "5000194-71.2025.4.03.6319", cpf: "399.725.658-66", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Ademir Guimarães Santana", valor_rpv: 0, sucumbencia: 0, status: "Aguardando cálculo", numero_processo: "0000153-95.2021.4.03.6331", cpf: "078.561.298-08", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Micael Fernando Peliciolli Almeida", valor_rpv: 72109.11, sucumbencia: 0, status: "Cálculo apresentado", numero_processo: "0004817-72.2021.4.03.6331", cpf: "515.768.888-19", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Andréia Aparecida Henrique", valor_rpv: 12915.34, sucumbencia: 0, status: "Cálculo apresentado", numero_processo: "5000618-82.2022.4.03.6331", cpf: "216.825.748-57", tipo: "RPV", recebido: false, previsao_pagamento: "01/2026" },
    { nome: "Alice Sanches Garcia", valor_rpv: 109506.68, sucumbencia: 0, status: "Precatório aguardando pagamento", numero_processo: "0008638-84.2021.4.03.6331", cpf: "272.092.158-08", tipo: "Precatório", recebido: false, previsao_pagamento: "01/2027" },
    { nome: "Eugênio de Freire Bastos", valor_rpv: 105946.73, sucumbencia: 0, status: "Precatório aguardando pagamento", numero_processo: "5004627-50.2024.4.02.5101", cpf: "306.935.000-00", tipo: "Precatório", recebido: false, previsao_pagamento: "01/2027" },
  ]

  const col = app.findCollectionByNameOrId("rpv_precatorio")
  const allRecords = app.findRecordsByFilter("rpv_precatorio", "1=1", "", 10000, 0)

  for (const item of data) {
    const exists = allRecords.some(r => {
      const nomeMatch = r.getString("nome") === item.nome
      const procMatch = item.numero_processo === "-" || r.getString("numero_processo") === item.numero_processo
      return nomeMatch && procMatch
    })

    if (!exists) {
      const r = new Record(col)
      r.set("nome", item.nome)
      r.set("cpf", item.cpf)
      r.set("numero_processo", item.numero_processo)
      r.set("tipo", item.tipo)
      r.set("valor_rpv", item.valor_rpv)
      r.set("sucumbencia", item.sucumbencia)
      r.set("status", item.status)
      r.set("tipo_parceria", "Sem parceria")
      r.set("previsao_pagamento", item.previsao_pagamento)
      r.set("recebido", item.recebido)
      app.save(r)
    }
  }
}, (app) => {
  try {
    const nomes = [
      "José Renato de Godoi", "Pedro Zeferino da Silva", "Jordana da Silva Dias", "Natália dos Santos Conceição",
      "Vitor Silvano - Ivanete Silvano", "Silmara Cristina de Souza", "Jociel Deigds dos Santos", "Marli Ribeiro Forte",
      "Itamir Ribeiro da Silva", "Nilva Santos Montalvão", "Juvenal José dos Santos", "Marli Ramos Padoan",
      "Magdo Grey do Nascimento", "Nilson de Mello", "William Barbosa dos Santos Sudário", "Eid dos Santos Ferreira",
      "Paulo Sérgio Izidoro", "Elizabeth Alves Falcão", "José Caetano Maurício", "Dawson Pedro Alves Moreira",
      "Aline da Silva Ferreira", "Rildo Pereira de Carvalho", "Jurandi José de Oliveira", "Rita Maria de Souza Meneguim",
      "Roberto de Moraes Cordeiro", "Flavio Rogerio Scaramelli de Sá", "João Batista de Oliveira Castro", "Artur Alves Teixeira",
      "Neide Alves Moreira", "Franciele Vitória de Souza Procópio", "Nilce Maria Canafistula Mendes", "Werton José da Silva",
      "Ademir Guimarães Santana", "Micael Fernando Peliciolli Almeida", "Andréia Aparecida Henrique", "Alice Sanches Garcia",
      "Eugênio de Freire Bastos"
    ]
    
    const allRecords = app.findRecordsByFilter("rpv_precatorio", "1=1", "", 10000, 0)
    for (const r of allRecords) {
      if (nomes.includes(r.getString("nome"))) {
        app.delete(r)
      }
    }
  } catch (_) {}
})
