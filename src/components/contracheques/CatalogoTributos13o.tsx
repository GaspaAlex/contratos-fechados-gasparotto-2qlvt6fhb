/** B2c.3B.2 — consulta e administração explícita de edições. */
import { useEffect, useState } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { formatarCentavos } from '@/lib/ccContracheque'
import type { TabelaTributos13o } from '@/lib/ccTributosDecimo'
import { listarTabelasTributos13o } from '@/services/ccTabelasTributos13o'
import EditorTributos13o from './EditorTributos13o'

export type EstadoCatalogo13o =
  | { estado: 'carregando' }
  | { estado: 'erro' }
  | { estado: 'pronto'; tabelas: TabelaTributos13o[] }

/** Cada atualização invalida a resposta antiga imediatamente, inclusive antes do efeito. */
export function useCatalogoTributos13o(revisao: number): EstadoCatalogo13o {
  const [leitura, setLeitura] = useState<{ revisao: number; catalogo: EstadoCatalogo13o }>({
    revisao,
    catalogo: { estado: 'carregando' },
  })
  useEffect(() => {
    let ativo = true
    setLeitura({ revisao, catalogo: { estado: 'carregando' } })
    void listarTabelasTributos13o()
      .then((tabelas) => {
        if (ativo) setLeitura({ revisao, catalogo: { estado: 'pronto', tabelas } })
      })
      .catch(() => {
        if (ativo) setLeitura({ revisao, catalogo: { estado: 'erro' } })
      })
    return () => {
      ativo = false
    }
  }, [revisao])
  return leitura.revisao === revisao ? leitura.catalogo : { estado: 'carregando' }
}

const comp = (v: string) => `${v.slice(5)}/${v.slice(0, 4)}`
const dinheiro = (v: number) => formatarCentavos(v)
const percentual = (v: number) =>
  `${(v / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b py-1.5 text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right tabular-nums break-words min-w-0">{valor}</span>
    </div>
  )
}

function Detalhes({ tabela: t }: { tabela: TabelaTributos13o }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-1">
          <h4 className="font-semibold text-sm">INSS progressivo</h4>
          {t.inss.faixas.map((f, i) => (
            <Linha
              key={i}
              rotulo={`Até ${dinheiro(f.limiteCentavos ?? t.inss.tetoCentavos)}`}
              valor={percentual(f.aliquotaPermil)}
            />
          ))}
          <Linha rotulo="Teto do salário de contribuição" valor={dinheiro(t.inss.tetoCentavos)} />
        </div>
        <div className="space-y-1">
          <h4 className="font-semibold text-sm">IRRF</h4>
          <Linha rotulo="Isenção até" valor={dinheiro(t.irrf.isencaoAteCentavos)} />
          {t.irrf.faixas.map((f, i) => (
            <Linha
              key={i}
              rotulo={
                f.limiteCentavos === null
                  ? 'Faixa final (sem limite)'
                  : `Até ${dinheiro(f.limiteCentavos)}`
              }
              valor={`${percentual(f.aliquotaPermil)} · dedução ${dinheiro(f.parcelaDeduzirCentavos)}`}
            />
          ))}
          <Linha rotulo="Dedução por dependente" valor={dinheiro(t.irrf.valorDependenteCentavos)} />
          <Linha
            rotulo="Desconto simplificado"
            valor={dinheiro(t.irrf.descontoSimplificadoCentavos)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <h4 className="font-semibold text-sm">Redução do IRRF</h4>
        <Linha rotulo="Limite da primeira faixa" valor={dinheiro(t.reducao.faixa1AteCentavos)} />
        <Linha
          rotulo="Redução máxima na primeira faixa"
          valor={dinheiro(t.reducao.faixa1MaximoCentavos)}
        />
        <Linha rotulo="Limite da segunda faixa" valor={dinheiro(t.reducao.faixa2AteCentavos)} />
        <Linha
          rotulo="Parcela da segunda faixa"
          valor={dinheiro(t.reducao.faixa2ParcelaCentavos)}
        />
        <Linha
          rotulo="Coeficiente da segunda faixa (fração exata)"
          valor={`${t.reducao.faixa2CoeficienteNumerador}/${t.reducao.faixa2CoeficienteDenominador}`}
        />
      </div>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p className="font-medium">Referências registradas</p>
        <ul className="list-disc pl-4 break-words">
          {t.referencias.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
        <p>Identificador: {t.id}</p>
      </div>
    </div>
  )
}

export default function CatalogoTributos13o({
  catalogo,
  atualizar,
}: {
  catalogo: EstadoCatalogo13o
  atualizar: () => void
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Tabelas tributárias do 13º salário</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {catalogo.estado === 'carregando' && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Consultando tabelas
            cadastradas…
          </p>
        )}
        {catalogo.estado === 'erro' && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível carregar ou validar as tabelas tributárias. Utilize Atualizar dados
            para tentar novamente. Nenhuma tabela será presumida.
          </p>
        )}
        {catalogo.estado === 'pronto' && (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-between px-1 text-[#C9922A] hover:bg-muted hover:text-[#C9922A]"
              >
                Consultar tabelas cadastradas ({catalogo.tabelas.length})
                <ChevronDown className="h-4 w-4" aria-hidden />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-2 pt-2">
              {catalogo.tabelas.map((t) => (
                <Collapsible key={t.id} className="rounded-md border p-3">
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto w-full justify-between whitespace-normal text-left gap-2 px-1"
                    >
                      <span className="min-w-0 break-words">
                        Versão {t.versao} · {comp(t.competenciaInicio)} a {comp(t.competenciaFim)}
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3">
                    <Detalhes tabela={t} />
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}
        {catalogo.estado === 'pronto' && (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="w-full justify-between">
                Administrar tabelas e histórico <ChevronDown className="h-4 w-4" aria-hidden />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3">
              <EditorTributos13o atualizar={atualizar} detalhes={(t) => <Detalhes tabela={t} />} />
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  )
}
