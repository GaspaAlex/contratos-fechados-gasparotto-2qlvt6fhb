migrate(
  (app) => {
    app
      .db()
      .newQuery('UPDATE funcionarios SET carga_diaria = 480 WHERE carga_diaria = 510')
      .execute()
  },
  (app) => {
    app
      .db()
      .newQuery('UPDATE funcionarios SET carga_diaria = 510 WHERE carga_diaria = 480')
      .execute()
  },
)
