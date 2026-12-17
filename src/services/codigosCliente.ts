import pb from '@/lib/pocketbase/client'
import { criarClienteCodigos, sessaoCodigo } from '@/lib/codigosClienteUI'

// Não usar collection('codigos_seguranca_cliente'): as 5 regras são null.
// Autenticação é do cliente PocketBase existente; perfil é validado no servidor.
export const clienteCodigos = criarClienteCodigos((caminho) =>
  pb.send(caminho, { method: 'POST', cache: 'no-store' }),
)

export function sessaoCodigoAtual(): string {
  return sessaoCodigo(pb.authStore.record?.id, pb.authStore.record?.perfil, pb.authStore.isValid)
}
