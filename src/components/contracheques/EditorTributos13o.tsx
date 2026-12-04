/** B2c.3B.2 — administração explícita, rascunho local e histórico somente leitura. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useToast } from '@/hooks/use-toast'
import { ConfirmacaoContracheques, useConfirmacaoContracheques } from './ConfirmacaoContracheques'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { TabelaTributos13o } from '@/lib/ccTributosDecimo'
import {
  abrirFormTabela13o,
  converterFormTabela13o,
  conferirRascunho13o,
  type FormTabela13o,
} from '@/lib/ccEditorTributos13o'
import {
  listarHistoricoCatalogo13o,
  registrarRevisaoCatalogo13o,
  type EdicaoCatalogo13o,
} from '@/services/ccTabelasTributos13o'

function Campo({
  rotulo,
  valor,
  onChange,
  modo = 'text',
  disabled = false,
}: {
  rotulo: string
  valor: string
  onChange: (v: string) => void
  modo?: 'text' | 'decimal' | 'numeric' | 'month'
  disabled?: boolean
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span>{rotulo}</span>
      <Input
        type={modo === 'month' ? 'month' : 'text'}
        inputMode={modo === 'month' ? 'text' : modo}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        autoComplete="off"
      />
    </label>
  )
}
const nome = (t: TabelaTributos13o) => `${t.versao} · ${t.competenciaInicio} a ${t.competenciaFim}`
const erroTexto = (e: unknown) =>
  e instanceof Error ? e.message : 'Falha de comunicação ou validação.'
const ordenar = (ts: TabelaTributos13o[]) =>
  ts.slice().sort((a, b) => a.competenciaInicio.localeCompare(b.competenciaInicio))
type ChaveTexto = Exclude<keyof FormTabela13o, 'inss' | 'irrf'>
function Formulario({ f, alterar }: { f: FormTabela13o; alterar: (f: FormTabela13o) => void }) {
  const campo = (
    k: ChaveTexto,
    rotulo: string,
    modo: 'text' | 'decimal' | 'numeric' | 'month' = 'text',
  ) => (
    <Campo
      key={k}
      rotulo={rotulo}
      valor={f[k]}
      modo={modo}
      onChange={(v) => alterar({ ...f, [k]: v })}
    />
  )
  const moeda = (k: ChaveTexto, r: string) => campo(k, r + ' (R$)', 'decimal')
  return (
    <div className="space-y-4 rounded-md border p-3">
      <p className="text-xs text-muted-foreground">
        Valores em reais com vírgula (ex.: 1621,00), alíquotas em percentual (ex.: 7,5), sem
        separador de milhares. Zero deve ser informado expressamente. Não são preenchidos parâmetros
        oficiais automaticamente.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {campo('id', 'Identificador único (ex.: tributos-13o-AAAA-r1)')}
        {campo('versao', 'Versão única (ex.: AAAA.01)')}
        {campo('inicio', 'Vigência inicial', 'month')}
        {campo('fim', 'Vigência final', 'month')}
      </div>
      <h4 className="font-semibold text-sm">INSS progressivo</h4>
      {moeda('teto', 'Teto')}
      {f.inss.map((x, i) => (
        <div key={i} className="rounded-md border p-2 space-y-2">
          <p className="text-sm font-medium">Faixa {i + 1}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Campo
              rotulo="Limite (R$)"
              valor={x.limite}
              modo="decimal"
              disabled={x.aberto}
              onChange={(v) =>
                alterar({ ...f, inss: f.inss.map((a, j) => (i === j ? { ...a, limite: v } : a)) })
              }
            />
            <Campo
              rotulo="Alíquota (%)"
              valor={x.taxa}
              modo="decimal"
              onChange={(v) =>
                alterar({ ...f, inss: f.inss.map((a, j) => (i === j ? { ...a, taxa: v } : a)) })
              }
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={x.aberto}
              onChange={(e) =>
                alterar({
                  ...f,
                  inss: f.inss.map((a, j) => (i === j ? { ...a, aberto: e.target.checked } : a)),
                })
              }
            />{' '}
            Limite aberto (até o teto; somente na última faixa)
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={f.inss.length === 1}
            onClick={() => alterar({ ...f, inss: f.inss.filter((_, j) => i !== j) })}
          >
            Remover faixa do rascunho
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          alterar({ ...f, inss: [...f.inss, { limite: '', taxa: '', aberto: false }] })
        }
      >
        Adicionar faixa INSS
      </Button>
      <h4 className="font-semibold text-sm">IRRF</h4>
      <div className="grid gap-3 sm:grid-cols-3">
        {moeda('isencao', 'Isenção até')}
        {moeda('dependente', 'Dedução por dependente')}
        {moeda('simplificado', 'Desconto simplificado')}
      </div>
      {f.irrf.map((x, i) => (
        <div key={i} className="rounded-md border p-2 space-y-2">
          <p className="text-sm font-medium">Faixa {i + 1} acima da isenção</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Campo
              rotulo="Limite (R$)"
              valor={x.limite}
              modo="decimal"
              disabled={x.aberto}
              onChange={(v) =>
                alterar({ ...f, irrf: f.irrf.map((a, j) => (i === j ? { ...a, limite: v } : a)) })
              }
            />
            <Campo
              rotulo="Alíquota (%)"
              valor={x.taxa}
              modo="decimal"
              onChange={(v) =>
                alterar({ ...f, irrf: f.irrf.map((a, j) => (i === j ? { ...a, taxa: v } : a)) })
              }
            />
            <Campo
              rotulo="Parcela a deduzir (R$)"
              valor={x.deducao}
              modo="decimal"
              onChange={(v) =>
                alterar({ ...f, irrf: f.irrf.map((a, j) => (i === j ? { ...a, deducao: v } : a)) })
              }
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={x.aberto}
              onChange={(e) =>
                alterar({
                  ...f,
                  irrf: f.irrf.map((a, j) => (i === j ? { ...a, aberto: e.target.checked } : a)),
                })
              }
            />{' '}
            Sem limite (obrigatório na última faixa)
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={f.irrf.length === 1}
            onClick={() => alterar({ ...f, irrf: f.irrf.filter((_, j) => i !== j) })}
          >
            Remover faixa do rascunho
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          alterar({ ...f, irrf: [...f.irrf, { limite: '', taxa: '', deducao: '', aberto: true }] })
        }
      >
        Adicionar faixa IRRF
      </Button>
      <h4 className="font-semibold text-sm">Redução do IRRF</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        {moeda('reducao1', 'Limite da primeira faixa')}
        {moeda('maximo1', 'Redução máxima da primeira faixa')}
        {moeda('reducao2', 'Limite da segunda faixa')}
        {moeda('parcela2', 'Parcela da segunda faixa')}
        {campo('numerador', 'Coeficiente — numerador inteiro', 'numeric')}
        {campo('denominador', 'Coeficiente — denominador inteiro positivo', 'numeric')}
      </div>
      <p className="text-xs text-muted-foreground">
        Coeficiente como fração exata: por exemplo, 0,133145 = 133145 / 1000000. Utilize somente os
        parâmetros oficiais conferidos.
      </p>
      <label className="block space-y-1 text-sm">
        Referências normativas (uma por linha)
        <Textarea
          value={f.referencias}
          onChange={(e) => alterar({ ...f, referencias: e.target.value })}
        />
      </label>
    </div>
  )
}
export default function EditorTributos13o({
  atualizar,
  detalhes,
}: {
  atualizar: () => void
  detalhes: (t: TabelaTributos13o) => ReactNode
}) {
  const [h, setH] = useState<EdicaoCatalogo13o[] | null>(null)
  const [rascunho, setRascunho] = useState<TabelaTributos13o[]>([])
  const [editor, setEditor] = useState<{ indice: number; f: FormTabela13o } | null>(null)
  const [motivo, setMotivo] = useState('')
  const [erros, setErros] = useState<string[]>([])
  const [previa, setPrevia] = useState(false)
  const [conferido, setConferido] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [bloqueado, setBloqueado] = useState(false)
  const [mensagem, setMensagem] = useState('')
  const trava = useRef(false)
  const ativo = useRef(true)
  useEffect(() => {
    ativo.current = true
    return () => {
      ativo.current = false
    }
  }, [])
  const { toast } = useToast()
  const ultima = h?.[h.length - 1]
  const dialogo = useConfirmacaoContracheques<'gravar' | 'recarregar'>(
    JSON.stringify([h, rascunho, editor, motivo, erros, previa, conferido, bloqueado]),
    ocupado,
  )
  const limparPrevia = () => {
    setPrevia(false)
    setConferido(false)
    setErros([])
  }
  async function carregar() {
    if (trava.current) return
    trava.current = true
    setOcupado(true)
    setMensagem('')
    setH(null)
    setRascunho([])
    setEditor(null)
    setMotivo('')
    limparPrevia()
    try {
      const dados = await listarHistoricoCatalogo13o()
      if (ativo.current) {
        setH(dados)
        setRascunho(ordenar(dados[dados.length - 1].tabelas))
        setBloqueado(false)
      }
    } catch (e) {
      if (ativo.current) setMensagem(erroTexto(e))
    } finally {
      trava.current = false
      if (ativo.current) setOcupado(false)
    }
  }
  function incorporar() {
    if (!editor) return
    const v = converterFormTabela13o(editor.f)
    if (v.ok === false) {
      setErros(v.erros)
      return
    }
    setRascunho((old) =>
      ordenar(
        editor.indice < 0
          ? [...old, v.tabela]
          : old.map((t, i) => (i === editor.indice ? v.tabela : t)),
      ),
    )
    setEditor(null)
    limparPrevia()
  }
  function revisar() {
    if (!h || editor) return
    const e = conferirRascunho13o(h, rascunho, motivo)
    setErros(e)
    setPrevia(!e.length)
    setConferido(false)
  }
  async function gravar(aceite = false) {
    if (trava.current || !h || !ultima || !previa || !conferido || editor || bloqueado) return
    const e = conferirRascunho13o(h, rascunho, motivo)
    if (e.length) {
      setErros(e)
      setPrevia(false)
      return
    }
    if (!aceite) {
      dialogo.solicitar('gravar', {
        titulo: 'Registrar edição do catálogo',
        descricao:
          'Registrar esta edição completa no banco compartilhado com produção? As edições anteriores serão preservadas.',
      })
      return
    }
    trava.current = true
    setOcupado(true)
    setMensagem('')
    setBloqueado(true)
    try {
      await registrarRevisaoCatalogo13o(ultima.id, motivo.trim(), rascunho)
      atualizar()
      if (ativo.current)
        toast({
          title: 'Edição registrada',
          description: 'O catálogo e os cálculos serão atualizados.',
        })
    } catch (e) {
      atualizar()
      if (ativo.current) {
        const descricao =
          erroTexto(e) +
          ' O catálogo será recarregado. Consulte o histórico antes de tentar novamente.'
        setMensagem('Não foi possível confirmar a gravação. ' + descricao)
        toast({
          title: 'Não foi possível confirmar a gravação',
          description: descricao,
          variant: 'destructive',
        })
      }
    } finally {
      trava.current = false
      if (ativo.current) {
        setOcupado(false)
        setPrevia(false)
        setConferido(false)
      }
    }
  }
  return (
    <div className="space-y-3 rounded-md border p-3">
      <ConfirmacaoContracheques
        dados={dialogo.dados}
        cancelar={dialogo.cancelar}
        confirmar={() => {
          const acao = dialogo.aceitar()
          if (acao === 'gravar') void gravar(true)
          if (acao === 'recarregar') void carregar()
        }}
      />
      <p className="text-sm text-muted-foreground">
        Monte um rascunho, confira e confirme uma única edição completa. Nenhuma alteração do
        rascunho grava dados. O rascunho é descartado ao fechar esta área ou atualizar a página. O
        histórico permanece imutável. A confirmação altera o catálogo ativo também na produção.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={ocupado}
        onClick={() => {
          if (!h) void carregar()
          else
            dialogo.solicitar('recarregar', {
              titulo: 'Descartar rascunho local',
              descricao: 'Recarregar histórico e descartar o rascunho local?',
              destrutivo: true,
            })
        }}
      >
        {ocupado
          ? 'Aguarde…'
          : h
            ? 'Recarregar histórico / descartar rascunho'
            : 'Carregar histórico e iniciar administração'}
      </Button>
      {mensagem && (
        <p role="alert" className="text-sm text-destructive break-words">
          {mensagem}
        </p>
      )}
      {h && ultima && (
        <>
          <details className="rounded-md border p-2">
            <summary className="cursor-pointer text-sm font-medium">
              Histórico de edições ({h.length})
            </summary>
            <div className="space-y-2 pt-2">
              {h
                .slice()
                .reverse()
                .map((ed) => (
                  <details key={ed.id} className="rounded-md border p-2">
                    <summary className="cursor-pointer text-sm">
                      Edição {ed.numero} {ed.id === ultima.id ? '— ativa' : ''}
                    </summary>
                    <p className="text-sm break-words">{ed.motivo}</p>
                    {ed.criadoEm && <p className="text-xs text-muted-foreground">{ed.criadoEm}</p>}
                    {ed.tabelas.map((t) => (
                      <details key={t.id} className="border rounded p-2 mt-2">
                        <summary className="cursor-pointer text-sm">{nome(t)}</summary>
                        {detalhes(t)}
                      </details>
                    ))}
                  </details>
                ))}
            </div>
          </details>
          <fieldset disabled={ocupado || bloqueado} className="space-y-3 min-w-0">
            <p className="font-medium text-sm">Rascunho baseado na edição {ultima.numero}</p>
            {rascunho.map((t, i) => (
              <div key={t.id + '-' + i} className="border rounded-md p-2 space-y-2">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">{nome(t)}</summary>
                  {detalhes(t)}
                </details>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!!editor || previa}
                    onClick={() => {
                      limparPrevia()
                      setEditor({ indice: i, f: abrirFormTabela13o(t) })
                    }}
                  >
                    Revisar tabela
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!!editor || previa}
                    onClick={() => {
                      limparPrevia()
                      setEditor({ indice: -1, f: abrirFormTabela13o(t, true) })
                    }}
                  >
                    Copiar parâmetros
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!!editor || previa}
                    onClick={() => {
                      limparPrevia()
                      setRascunho((old) => old.filter((_, j) => j !== i))
                    }}
                  >
                    Retirar do rascunho
                  </Button>
                </div>
              </div>
            ))}
            {!editor && !previa && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  limparPrevia()
                  setEditor({ indice: -1, f: abrirFormTabela13o() })
                }}
              >
                Cadastrar nova tabela
              </Button>
            )}
            {editor && (
              <>
                <Formulario
                  f={editor.f}
                  alterar={(f) => {
                    setEditor({ ...editor, f })
                    setErros([])
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={incorporar}>
                    Aplicar ao rascunho
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditor(null)
                      limparPrevia()
                    }}
                  >
                    Cancelar formulário
                  </Button>
                </div>
              </>
            )}
            <label className="block text-sm space-y-1">
              Motivo da edição (obrigatório)
              <Textarea
                value={motivo}
                disabled={previa}
                maxLength={2000}
                onChange={(e) => {
                  setMotivo(e.target.value)
                  limparPrevia()
                }}
              />
            </label>
            {erros.length > 0 && (
              <ul role="alert" className="list-disc pl-5 text-sm text-destructive">
                {erros.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            )}
            {!editor && !previa && (
              <Button type="button" onClick={revisar}>
                Conferir edição antes de salvar
              </Button>
            )}
            {previa && (
              <div className="space-y-3 rounded-md border p-3">
                <h4 className="font-semibold">Conferência final — edição {ultima.numero + 1}</h4>
                <p className="text-sm break-words">Motivo: {motivo.trim()}</p>
                <p className="text-sm">
                  Tabelas retiradas/substituídas:{' '}
                  {ultima.tabelas
                    .filter((t) => !rascunho.some((n) => n.id === t.id))
                    .map(nome)
                    .join('; ') || 'Nenhuma'}
                </p>
                <p className="text-sm">
                  Novos identificadores:{' '}
                  {rascunho
                    .filter((t) => !ultima.tabelas.some((n) => n.id === t.id))
                    .map(nome)
                    .join('; ') || 'Nenhum'}
                </p>
                {rascunho.map((t) => (
                  <details
                    key={t.id}
                    open={!ultima.tabelas.some((n) => n.id === t.id)}
                    className="border rounded p-2"
                  >
                    <summary className="cursor-pointer text-sm font-medium">{nome(t)}</summary>
                    {detalhes(t)}
                  </details>
                ))}
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={conferido}
                    onChange={(e) => setConferido(e.target.checked)}
                  />{' '}
                  Conferi os parâmetros oficiais, as vigências e o motivo; autorizo registrar esta
                  edição.
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={!conferido || ocupado}
                    onClick={() => void gravar()}
                  >
                    Confirmar e registrar edição
                  </Button>
                  <Button type="button" variant="outline" onClick={limparPrevia}>
                    Voltar ao rascunho
                  </Button>
                </div>
              </div>
            )}
          </fieldset>
        </>
      )}
    </div>
  )
}
