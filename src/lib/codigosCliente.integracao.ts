// A edição operacional não modifica a identidade histórica do caso.
// A criação continua usando o payload original e os hooks já existentes.
export function preservarContinuidadeNaEdicao(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const copia = { ...data }
  for (const campo of [
    'caso_origem',
    'protocolo_anterior',
    'tipo_continuidade',
    'justificativa_reabertura',
    'caso_continuacoes',
  ]) {
    delete copia[campo]
  }
  return copia
}
