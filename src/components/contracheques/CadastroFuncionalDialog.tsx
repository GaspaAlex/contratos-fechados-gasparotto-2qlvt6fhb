/**
 * DIALOG — CADASTRO FUNCIONAL DO PARTICIPANTE (Build C4-A)
 * ========================================================================
 * Editar admissão / cargo / departamento de um vínculo EXISTENTE de
 * cc_participantes (nada é criado nem apagado aqui — a criação/remoção de
 * vínculos continua no "Gerenciar participantes"). NADA é preenchido
 * automaticamente: a admissão começa vazia e só é gravada se o dono
 * informar. Não confundir com vigência salarial (cc_salarios), que continua
 * intocada. Restrito à conta do escritório (regras do backend + guarda da
 * própria aba Contracheques).
 */
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { salvarCadastroFuncional, type CadastroFuncional } from '@/services/ccFuncional'
import { dataBR } from '@/services/ccSalarios'

export interface ParticipanteAlvo {
  vinculoId: string
  nome: string
}

interface Props {
  alvo: ParticipanteAlvo | null
  cadastro: CadastroFuncional | null
  onClose: () => void
  onSalvo: () => void
}

export default function CadastroFuncionalDialog({ alvo, cadastro, onClose, onSalvo }: Props) {
  const { toast } = useToast()

  const [admissao, setAdmissao] = useState('')
  const [cargo, setCargo] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Preenche o formulário SEMPRE que o alvo muda (a admissão NUNCA é
  // presumida: sem cadastro → campo vazio).
  useEffect(() => {
    setAdmissao(cadastro?.admissao ?? '')
    setCargo(cadastro?.cargo ?? '')
    setDepartamento(cadastro?.departamento ?? '')
  }, [alvo, cadastro])

  const salvar = async () => {
    if (!alvo) return
    setSalvando(true)
    try {
      await salvarCadastroFuncional(alvo.vinculoId, {
        admissao: admissao || null,
        cargo: cargo.trim(),
        departamento: departamento.trim(),
      })
      toast({
        title: 'Cadastro funcional salvo',
        description: `${alvo.nome}${
          admissao ? ` — admissão ${dataBR(admissao)}` : ''
        }. Os próximos contracheques impressos já exibem a data.`,
      })
      onSalvo()
      onClose()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Falha ao salvar o cadastro funcional.'
      toast({ title: 'Não foi possível salvar', description: msg, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={!!alvo} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cadastro funcional</DialogTitle>
          <DialogDescription>
            {alvo?.nome} — dados funcionais do participante. Nada é preenchido automaticamente; a
            vigência salarial não é alterada.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cf-admissao">Data de admissão</Label>
            <Input
              id="cf-admissao"
              type="date"
              value={admissao}
              onChange={(e) => setAdmissao(e.target.value)}
            />
            <p className="text-xs text-[#78818E] dark:text-muted-foreground">
              Opcional. Sem data cadastrada, o PDF do contracheque mantém “—”.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cf-cargo">Cargo / função</Label>
            <Input
              id="cf-cargo"
              type="text"
              maxLength={120}
              placeholder="Ex.: Advogado(a)"
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cf-departamento">Setor / departamento</Label>
            <Input
              id="cf-departamento"
              type="text"
              maxLength={120}
              placeholder="Ex.: Cível"
              value={departamento}
              onChange={(e) => setDepartamento(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={salvando}>
            Cancelar
          </Button>
          <Button
            onClick={() => void salvar()}
            disabled={salvando}
            className={cn(salvando && 'opacity-70')}
          >
            {salvando && <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
