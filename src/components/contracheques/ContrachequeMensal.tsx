/**
 * CONTRACHEQUE MENSAL — Build C2-A + C4-D2a
 * ========================================================================
 * Correções C2-A sobre o build C2 (v0.0.1149):
 *   • Exclusão/edição agora operam por IDENTIDADE DA LINHA (id do registro ou
 *     índice da lista local) — antes comparavam com as CÓPIAS consolidadas de
 *     calcularDemonstrativo e nunca achavam o lançamento (excluir não removia;
 *     a edição abria vários formulários e aplicava no registro errado).
 *   • Máscara monetária em centavos nos campos de valor (FormLancamento) —
 *     "37449" → "R$ 374,49". Valores JÁ GRAVADOS nunca são reinterpretados:
 *     abrir edição mostra o valor real ("R$ 37.449,00"); só a edição expressa
 *     do proprietário muda o valor.
 *   • Salvamento por PLANO DE SINCRONIZAÇÃO (planejarSyncLancamentos): cria só
 *     o que não existe, atualiza só o que mudou de verdade e exclui por id —
 *     salvar repetidamente não duplica.
 *   • Aviso de alterações não salvas ao trocar de competência/colaborador.
 *
 * C4-D2a — SALÁRIO PROPORCIONAL (interface):
 *   • Bloco "Tipo de salário": integral (padrão) ou proporcional; no
 *     proporcional, o valor calculado pelo MOTOR (calcularSalarioProporcional,
 *     src/lib/ccSalarioProporcional.ts) SUBSTITUI o salário-base do
 *     demonstrativo (não é soma) — totais e líquido da prévia refletem isso.
 *
 * C4-D2b1 — CORREÇÃO DE RENDERIZAÇÃO:
 *   • baseEfetiva devolve null no proporcional enquanto os dias não fecham
 *     (vazios/inválidos) ou não há salário vigente. calcularDemonstrativo só
 *     trata UNDEFINED como "sem salário" — recebendo null, acessava
 *     salario.valor e derrubava a árvore React (TypeError no useMemo). A
 *     chamada agora normaliza null → undefined; dias vazios mostram apenas a
 *     orientação discreta, sem quebrar a página.
 *
 * C4-D2b3 — INTEGRAÇÃO INTERFACE ↔ SERVIço (persistência habilitada):
 *   • SALVAR: prepararSnapshotSalario valida e grava modalidade/dias/divisor +
 *     valor aplicado no salario_base (o proporcional SUBSTITUI, não soma),
 *     via salvarSnapshotSalario (ccContracheques.ts). Incompleto/inválido
 *     recusa e mostra a orientação. Bloqueio temporário removido.
 *   • ABRIR: normalizarSalarioSnapshot restaura modalidade/dias/divisor e o
 *     valor GRAVADO — sem recálculo na leitura; registro antigo (sem os
 *     campos da 0119) lê como integral, intacto.
 *   • IMPRIMIR: o PDF usa calculo.salarioBaseCentavos, que reflete o valor
 *     efetivamente gravado (mesmo mecanismo do D2b1, layout inalterado).
 *
 * NÃO integrado (decisão): motor de Comissão/DSR (ccComissaoDsr.ts) — segue
 * disponível para o C3-B. Cálculos daqui: SOMENTE vencimentos = salário-base +
 * manuais; descontos = manuais; líquido = vencimentos − descontos.
 */
import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { ConfirmacaoContracheques, useConfirmacaoContracheques } from './ConfirmacaoContracheques'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ClipboardCheck,
  CircleCheck,
  FilePenLine,
  Info,
  Loader2,
  Pencil,
  Plus,
  Printer,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { cn } from '@/lib/utils'
import {
  calcularDemonstrativo,
  deCentavos,
  formatarCentavos,
  planejarSyncLancamentos,
  rotuloNatureza,
  type LancamentoInput,
} from '@/lib/ccContracheque'
import {
  adicionarLancamento,
  atualizarLancamento,
  buscarContracheque,
  excluirLancamento,
  getLancamentos,
  obterOuCriarContracheque,
  salvarSnapshotSalario,
  atualizarSituacaoContracheque,
  type ContrachequeRecord,
} from '@/services/ccContracheques'
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
  type EntradaSalvarSnapshotSalario,
  type SalarioSnapshotNormalizado,
} from '@/lib/ccSalarioProporcionalPersistencia'
import FormLancamento, {
  type FormLancamentoValores,
} from '@/components/contracheques/FormLancamento'
import CopiarMesAnteriorDialog from '@/components/contracheques/CopiarMesAnteriorDialog'
import {
  imprimirContracheque,
  mensagemBloqueioImpressao,
  tipoBloqueioImpressao,
} from '@/lib/ccContrachequeImpressao'
import ControleSalarioProporcional, {
  type ModoSalario,
} from '@/components/contracheques/ControleSalarioProporcional'
import ControleSalarioReferencia from '@/components/contracheques/ControleSalarioReferencia'
import {
  desalinhamentoDoAjuste,
  descricaoSalarioBaseImpressao,
  estadoInicialDoAjuste,
  montarEntradaSnapshot,
  parseDias,
  resolverBaseEfetiva,
  resolverBaseIntegral,
  textoParaCentavosOuZero,
} from '@/lib/ccSalarioReferenciaUI'
import { DIVISOR_PROPORCIONAL, calcularSalarioProporcional } from '@/lib/ccSalarioProporcional'
import {
  competenciaAnterior,
  lancamentosManuaisOrigem,
  mensagemPulados,
  planejarCopia,
  type ItemParaCopiar,
} from '@/lib/ccCopiarMesAnterior'
import {
  copiadosEmOrdem,
  moverParaBaixo,
  moverParaCima,
  normalizarOrdens,
  ordemDiferente,
  planejarOrdens,
  planejarOrdensGravacao,
} from '@/lib/ccOrdemLancamentos'

// ——— Tipos ———————————————————————————————————————————————————————————————
export interface LinhaLancamento {
  /** id do registro gravado (null = novo, ainda não salvo). */
  id: string | null
  natureza_tipo: 'vencimento' | 'desconto'
  natureza: string
  descricao: string
  /** SEMPRE em centavos inteiros na tela. */
  valorCentavos: number
  /** C4-F2b: posição manual DENTRO da seção (1..N). null = registro antigo
   * (pré-0122, sem ordem gravada) ou linha nova ainda não salva — exibido na
   * sequência atual até o usuário reorganizar e salvar. */
  ordem: number | null
}

interface Props {
  colaboradorId: string
  colaboradorNome: string
  mes: number
  ano: number
  salarioBase: { valor: number } | null
  salarioCentavosGravado: number | null
  /** Recarrega a lista de lançamentos do banco quando muda (key do pai). */
  lancamentosRecordKey: number
  onLancamentosAlterados: () => void
  /** Admissão do colaborador no cadastro funcional (YYYY-MM-DD) — impressa
   * como DD/MM/AAAA; sem cadastro, o PDF mantém "—". */
  admissao?: string | null
}

const NATUREZAS_VENCIMENTO = [
  'Gratificação',
  'Comissão',
  'DSR sobre comissões',
  'Horas extras',
  'Outros vencimentos',
]
const NATUREZAS_DESCONTO = [
  'INSS',
  'Adiantamento salarial',
  'Falta',
  'Parcela de empréstimo',
  'Outros descontos',
]

/** Linha da tela → entrada do serviço (valor em reais, float). O id é
 * PRESERVADO: o plano de sincronização casa tela↔banco por identidade. */
const paraEntrada = (l: LinhaLancamento) => ({
  id: l.id ?? undefined,
  natureza_tipo: l.natureza_tipo,
  natureza: l.natureza,
  descricao: l.descricao || l.natureza || 'Lançamento',
  valor: deCentavos(l.valorCentavos),
})

/** Caixa ALTA preservando acentos e caracteres especiais (pt-BR) — apenas
 * APRESENTACIONAL: o banco nunca é alterado por aqui. */
const caixaAlta = (texto: string): string => texto.toLocaleUpperCase('pt-BR')

/** Registro do serviço → linha da tela (valor em centavos, arredondado). */
const doRecord = (r: {
  id: string
  natureza_tipo: 'vencimento' | 'desconto'
  natureza?: string
  descricao: string
  valor?: number
  /** Posição dentro da seção (migration 0122) — vazio/0 = sem posição. */
  ordem?: number
}): LinhaLancamento => ({
  id: r.id,
  natureza_tipo: r.natureza_tipo,
  natureza: r.natureza || r.descricao,
  // Descrição só o texto informado: quando igual à natureza (preenchida no
  // salvamento por ser obrigatória no banco), a tela mostra vazio.
  descricao: r.descricao === (r.natureza || r.descricao) ? '' : r.descricao,
  valorCentavos: Math.round((r.valor ?? 0) * 100),
  ordem: typeof r.ordem === 'number' && r.ordem > 0 ? r.ordem : null,
})

export default function ContrachequeMensal({
  colaboradorId,
  colaboradorNome,
  mes,
  ano,
  salarioBase,
  salarioCentavosGravado,
  lancamentosRecordKey,
  onLancamentosAlterados,
  admissao,
}: Props) {
  const { toast } = useToast()
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [contrachequeId, setContrachequeId] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<ContrachequeRecord['status'] | null>(null)
  const [mudandoSituacao, setMudandoSituacao] = useState(false)
  const [linhas, setLinhas] = useState<LinhaLancamento[]>([])
  const [banco, setBanco] = useState<LinhaLancamento[]>([])
  const [adicionarTipo, setAdicionarTipo] = useState<'vencimento' | 'desconto' | null>(null)
  const [editandoKey, setEditandoKey] = useState<string | null>(null)

  // ——— Copiar mês anterior (C2-B) —————————————————————————————————————————
  const [dialogCopiarAberto, setDialogCopiarAberto] = useState(false)
  const [copiarCarregando, setCopiarCarregando] = useState(false)
  const [copiarSemOrigem, setCopiarSemOrigem] = useState(false)
  const [copiarItens, setCopiarItens] = useState<ItemParaCopiar[]>([])
  const anterior = useMemo(() => competenciaAnterior(mes, ano), [mes, ano])
  const origemRotulo = useMemo(
    () => `${String(anterior.mes).padStart(2, '0')}/${anterior.ano}`,
    [anterior],
  )

  // ——— Carga ————————————————————————————————————————————————————————————
  useEffect(() => {
    let vivo = true
    setCarregando(true)
    setSituacao(null)
    setContrachequeId(null)
    ;(async () => {
      try {
        const record = await obterOuCriarContracheque({
          funcionarioId: colaboradorId,
          funcionarioNome: colaboradorNome,
          mes,
          ano,
          salarioBase: salarioBase ? salarioBase.valor : 0,
          salarioNaoCadastrado: !salarioBase,
        })
        if (!vivo) return
        setContrachequeId(record.id)
        // C4-D2b3: restaura o snapshot salarial GRAVADO (modalidade, dias,
        // divisor e valor aplicado). Registro antigo sem os campos da 0119
        // lê como integral — nada é recalculado na leitura.
        // C4-E2: restaura TAMBÉM o ajuste manual do salário de referência
        // (checkbox + campo mascarado) exatamente como foi salvo.
        const snap = normalizarSalarioSnapshot(record)
        setSnapshot(snap)
        setModoSalario(snap.modalidade)
        setDiasTexto(snap.diasRemunerados !== null ? String(snap.diasRemunerados) : '')
        const ajuste = estadoInicialDoAjuste(snap)
        setUsarReferenciaManual(ajuste.usarReferenciaManual)
        setReferenciaManualTexto(ajuste.referenciaManualTexto)
        const lancs = await getLancamentos(record.id)
        if (!vivo) return
        // C4-F2b: o serviço já devolve na ordem de exibição (ordem gravada da
        // 0122 e, sem ela, a ordem de criação — contracheques antigos abrem
        // exatamente como hoje). A ordem CRUA fica no `banco`: é o ponto de
        // restauração do "Descartar" e a referência do "não salvo".
        const doBanco = lancs.map(doRecord)
        setBanco(doBanco)
        setLinhas(doBanco)
        setSituacao(record.status)
        setAdicionarTipo(null)
        setEditandoKey(null)
      } catch (erro) {
        if (!vivo) return
        toast({
          title: 'Erro ao carregar o contracheque',
          description: getErrorMessage(erro),
          variant: 'destructive',
        })
      } finally {
        if (vivo) setCarregando(false)
      }
    })()
    return () => {
      vivo = false
    }
    // Recarrega quando o pai muda de colaborador/competência ou pede reload.
  }, [colaboradorId, mes, ano, lancamentosRecordKey, toast])

  // ——— Salário proporcional (C4-D2a interface + C4-D2b3 persistência) ————————
  // ——— + SALÁRIO DE REFERÊNCIA MANUAL (C4-E2) ————————————————————————————
  const [modoSalario, setModoSalario] = useState<ModoSalario>('integral')
  const [diasTexto, setDiasTexto] = useState('')
  /** C4-E2: ajuste manual ativo na TELA (checkbox "salário diferente"). */
  const [usarReferenciaManual, setUsarReferenciaManual] = useState(false)
  /** C4-E2: texto mascarado do campo "Salário de referência" ("1.621,00"). */
  const [referenciaManualTexto, setReferenciaManualTexto] = useState('')
  /** Snapshot salarial do REGISTRO carregado (o que está gravado no banco). */
  const [snapshot, setSnapshot] = useState<SalarioSnapshotNormalizado | null>(null)

  /** Salário VIGENTE na competência (contratual) — o mesmo recebido como
   * salarioBase (resolvido pelo pai via salarioVigenteNaCompetencia);
   * em centavos para o controle e para o motor. NADA é presumido da admissão. */
  const salarioVigenteCentavos = useMemo(
    () => (salarioBase ? Math.round(salarioBase.valor * 100) : null),
    [salarioBase],
  )

  /** C4-E2: referência manual DIGITADA, em centavos (0 = campo vazio/zero —
   * sem ajuste efetivo; o checkbox pode estar ligado enquanto o dono digita). */
  const referenciaManualCentavosTela = useMemo(
    () => textoParaCentavosOuZero(referenciaManualTexto),
    [referenciaManualTexto],
  )

  /** Base INTEGRAL do demonstrativo — regra inteira em resolverBaseIntegral
   * (ccSalarioReferenciaUI.ts, testada pela suíte CONTRACHEQUES_E2):
   *  • ajuste manual ativo com valor > 0: a referência informada;
   *  • registro proporcional salvo: o salário contratual (o salario_base
   *    gravado carrega o valor proporcional, não é base integral);
   *  • registro integral: o valor GRAVADO (reabrir nunca recalcula); sem
   *    gravado, o salário contratual vigente da competência.
   * O valor aplicado segue indo no salario_base — não é criado um segundo
   * salário-base. */
  const baseIntegralCentavos = useMemo(
    () =>
      resolverBaseIntegral({
        usarReferenciaManual,
        referenciaManualCentavos: referenciaManualCentavosTela,
        snapshot,
        salarioContratualCentavos: salarioVigenteCentavos,
        salarioCentavosGravado,
      }),
    [
      usarReferenciaManual,
      referenciaManualCentavosTela,
      snapshot,
      salarioVigenteCentavos,
      salarioCentavosGravado,
    ],
  )
  const baseIntegral = useMemo(
    () => (baseIntegralCentavos !== null ? { valor: baseIntegralCentavos / 100 } : null),
    [baseIntegralCentavos],
  )

  /** Base EFETIVA do demonstrativo — regra inteira em resolverBaseEfetiva
   * (ccSalarioReferenciaUI.ts, testada pela suíte CONTRACHEQUES_E2): no
   * proporcional, o valor GRAVADO prevalece enquanto os dias digitados forem
   * os mesmos do snapshot; mudando os dias, o MOTOR recalcula sobre a
   * referência manual (se ativa) ou sobre o salário contratual. */
  const baseEfetivaCentavos = useMemo(
    () =>
      resolverBaseEfetiva({
        modo: modoSalario,
        usarReferenciaManual,
        referenciaManualCentavos: referenciaManualCentavosTela,
        diasTexto,
        snapshot,
        baseIntegralCentavos,
        salarioContratualCentavos: salarioVigenteCentavos,
      }),
    [
      modoSalario,
      usarReferenciaManual,
      referenciaManualCentavosTela,
      diasTexto,
      snapshot,
      baseIntegralCentavos,
      salarioVigenteCentavos,
    ],
  )
  const baseEfetiva = useMemo(
    () => (baseEfetivaCentavos !== null ? { valor: baseEfetivaCentavos / 100 } : null),
    [baseEfetivaCentavos],
  )

  /** C4-E2b: BASE do bloco proporcional na UI — a referência manual quando
   * ativa com valor > 0; o salário contratual caso contrário (checkbox ligado
   * com campo vazio/zero NÃO é ajuste efetivo — cai no salário do cadastro). */
  const baseProporcionalCentavos = useMemo((): number | null => {
    if (usarReferenciaManual && referenciaManualCentavosTela > 0)
      return referenciaManualCentavosTela
    return salarioVigenteCentavos
  }, [usarReferenciaManual, referenciaManualCentavosTela, salarioVigenteCentavos])

  /** Texto do motivo do bloqueio no modo proporcional (discreto: enquanto o
   * cálculo não fecha, mostra só o que falta; fechando, a orientação da
   * limitação temporária). null = sem bloqueio (modo integral). */
  const motivoBloqueioProporcional = useMemo(() => {
    if (modoSalario !== 'proporcional') return null
    if (baseProporcionalCentavos === null)
      return usarReferenciaManual
        ? 'Informe o salário de referência (maior que zero) para calcular o valor proporcional.'
        : 'Salário não cadastrado para esta competência — o modo proporcional precisa de uma vigência salarial ou de um salário de referência.'
    const dias = parseDias(diasTexto)
    if (dias === null)
      return 'Informe os dias remunerados (1 a 31) para calcular o valor proporcional.'
    const res = calcularSalarioProporcional({
      salario: baseProporcionalCentavos / 100,
      dias,
      divisor: DIVISOR_PROPORCIONAL,
    })
    if (!res.ok) return res.erro
    return null
  }, [modoSalario, baseProporcionalCentavos, usarReferenciaManual, diasTexto])

  /** Nota exibida na linha do salário-base dos vencimentos: identifica a
   * origem do valor (cadastro no integral; dias/divisor no proporcional;
   * referência manual quando ativa com valor > 0). */
  const notaSalarioBase = useMemo(() => {
    if (usarReferenciaManual && referenciaManualCentavosTela > 0)
      return modoSalario === 'proporcional'
        ? `Proporcional sobre a referência informada (${parseDias(diasTexto) !== null ? `${parseDias(diasTexto)} dias` : 'dias não informados'} ÷ ${DIVISOR_PROPORCIONAL})`
        : 'Salário de referência informado'
    if (modoSalario !== 'proporcional') return 'Automático do cadastro'
    const dias = parseDias(diasTexto)
    return `Proporcional (${dias !== null ? `${dias} dias` : 'dias não informados'} ÷ ${DIVISOR_PROPORCIONAL})`
  }, [usarReferenciaManual, referenciaManualCentavosTela, modoSalario, diasTexto])

  // ——— Cálculo puro dos totais (a partir das LINHAS DA TELA) ————————————
  const calculo = useMemo(() => {
    const entradas: LancamentoInput[] = linhas.map((l) => ({
      id: l.id ?? undefined,
      natureza_tipo: l.natureza_tipo,
      natureza: l.natureza,
      descricao: l.descricao,
      valor: deCentavos(l.valorCentavos),
    }))
    // C4-D2b1: calcularDemonstrativo distingue apenas UNDEFINED ("sem salário")
    // — null aqui (dias proporcional vazios/inválidos ou sem vigência) chega
    // como objeto e explode em salario.valor. Normaliza antes de calcular.
    return calcularDemonstrativo(baseEfetiva ?? undefined, entradas)
  }, [linhas, baseEfetiva])

  // ——— Aviso de alterações não salvas ————————————————————————————————————
  /** C4-D2b3: modalidade/dias diferentes do snapshot GRAVADO também são
   * alteração não salva (afetam totais, líquido e o PDF). C4-E2: o ajuste
   * manual da referência (checkbox/valor) também conta como não salvo. */
  const salarioDesalinhado = useMemo(() => {
    if (!snapshot)
      return (
        modoSalario !== 'integral' ||
        desalinhamentoDoAjuste(null, usarReferenciaManual, referenciaManualTexto)
      )
    if (snapshot.modalidade !== modoSalario) return true
    const diasDiferentes =
      modoSalario === 'proporcional' && parseDias(diasTexto) !== snapshot.diasRemunerados
    // C4-E2b: a edição da referência manual conta como alteração não salva
    // TAMBÉM no modo proporcional (antes só era avaliada na integral).
    return (
      diasDiferentes ||
      desalinhamentoDoAjuste(snapshot, usarReferenciaManual, referenciaManualTexto)
    )
  }, [snapshot, modoSalario, diasTexto, usarReferenciaManual, referenciaManualTexto])

  const haAlteracoesNaoSalvas = useMemo(() => {
    const plano = planejarSyncLancamentos(linhas.map(paraEntrada), banco.map(paraEntrada))
    // C4-F2b: a REORDENAÇÃO (setas) também é alteração não salva — compara a
    // posição 1..N por seção da tela com a da ordem carregada. Registro antigo
    // sem ordem abre SEM aviso (a sequência inicial é idêntica à de sempre).
    const ordemMudou = ordemDiferente(planejarOrdensGravacao(linhas).porId, planejarOrdens(banco))
    return (
      plano.criar.length + plano.atualizar.length + plano.excluir.length > 0 ||
      ordemMudou ||
      salarioDesalinhado
    )
  }, [linhas, banco, salarioDesalinhado])

  const descartarAlteracoes = () => {
    setLinhas(banco)
    setModoSalario(snapshot?.modalidade ?? 'integral')
    setDiasTexto(snapshot?.diasRemunerados != null ? String(snapshot.diasRemunerados) : '')
    const ajuste = estadoInicialDoAjuste(snapshot)
    setUsarReferenciaManual(ajuste.usarReferenciaManual)
    setReferenciaManualTexto(ajuste.referenciaManualTexto)
    setAdicionarTipo(null)
    setEditandoKey(null)
  }

  // ——— Mutações locais ————————————————————————————————————————————————————
  const adicionar = (tipo: 'vencimento' | 'desconto', valores: FormLancamentoValores) => {
    setLinhas((atual) => [
      ...atual,
      {
        id: null,
        natureza_tipo: valores.natureza_tipo,
        natureza: valores.natureza,
        descricao: valores.descricao,
        valorCentavos: valores.valorCentavos,
        ordem: null,
      },
    ])
    setAdicionarTipo(null)
  }

  const salvarEdicao = (key: string, valores: FormLancamentoValores) => {
    setLinhas((atual) =>
      atual.map((l, i) =>
        linhaKey(l, i) === key
          ? {
              ...l,
              natureza_tipo: valores.natureza_tipo,
              natureza: valores.natureza,
              descricao: valores.descricao,
              valorCentavos: valores.valorCentavos,
            }
          : l,
      ),
    )
    setEditandoKey(null)
  }

  /** Exclui EXATAMENTE a linha escolhida (identidade por id/índice). */
  const excluir = (key: string) => {
    setLinhas((atual) => atual.filter((l, i) => linhaKey(l, i) !== key))
  }

  /** C4-F2b: move o lançamento UMA posição dentro da PRÓPRIA seção (setas
   * subir/descer). Regras inteiras na lib ccOrdemLancamentos — nunca mistura
   * vencimentos com descontos; o salário-base não é lançamento e segue fixo
   * no topo. Muda SOMENTE o estado da tela (nada vai ao banco aqui): a ordem
   * é persistida no "Salvar rascunho" e o "Descartar" restaura a gravada. */
  const mover = (key: string, direcao: -1 | 1) => {
    setLinhas((atual) => {
      const indice = atual.findIndex((l, i) => linhaKey(l, i) === key)
      if (indice === -1) return atual
      const movida = direcao === -1 ? moverParaCima(atual, indice) : moverParaBaixo(atual, indice)
      return movida === atual ? atual : normalizarOrdens(movida)
    })
  }

  // ——— Salvamento (plano de sincronização) ————————————————————————————————
  const salvar = async () => {
    if (situacao !== 'rascunho' || mudandoSituacao || salvando) return
    // C4-D2b3: snapshot salarial validado ANTES de qualquer gravação —
    // proporcional incompleto (dias vazios/fora de 1..31, sem valor) não salva
    // e mostra a orientação existente.
    if (motivoBloqueioProporcional) {
      toast({
        title: 'Salvamento bloqueado',
        description: motivoBloqueioProporcional,
        variant: 'destructive',
      })
      return
    }
    if (!contrachequeId) {
      toast({
        title: 'Não foi possível salvar',
        description: 'Abra a competência novamente — o demonstrativo não está identificado.',
        variant: 'destructive',
      })
      return
    }
    const entradaSalario: EntradaSalvarSnapshotSalario = montarEntradaSnapshot({
      modo: modoSalario,
      diasTexto,
      baseIntegralCentavos,
      baseEfetivaCentavos,
      usarReferenciaManual,
      referenciaManualCentavos: referenciaManualCentavosTela,
    })
    const preparo = prepararSnapshotSalario(entradaSalario)
    if (!preparo.ok) {
      toast({
        title: 'Não foi possível salvar',
        description: preparo.erro ?? 'Snapshot salarial inválido.',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      // Grava modalidade/dias/divisor + valor aplicado (salario_base) — o
      // proporcional SUBSTITUI o salário-base deste contracheque, nunca soma.
      const atual = await buscarContracheque(colaboradorId, mes, ano)
      if (!atual || atual.id !== contrachequeId || atual.status !== 'rascunho') {
        throw new Error('A situação do contracheque mudou. Reabra a competência antes de editar.')
      }
      await salvarSnapshotSalario(contrachequeId, entradaSalario)
      const plano = planejarSyncLancamentos(linhas.map(paraEntrada), banco.map(paraEntrada))
      for (const l of plano.excluir) {
        await excluirLancamento(l.id)
      }
      // C4-F2b: posição 1..N por seção de CADA linha da tela — existentes vão
      // no update, novas no create. Apenas ESTE demonstrativo é tocado (nenhuma
      // atualização em massa) e somente quando a posição mudou de verdade.
      const gravacao = planejarOrdensGravacao(linhas)
      const bancoOrdem = new Map(banco.map((b) => [b.id, b.ordem]))
      const idsEmAtualizacao = new Set(plano.atualizar.map((a) => a.id))
      for (let i = 0; i < plano.criar.length; i++) {
        const ordemNova = gravacao.novos[i]
        await adicionarLancamento(contrachequeId, {
          ...plano.criar[i],
          ...(ordemNova !== undefined ? { ordem: ordemNova } : {}),
        })
      }
      for (const l of plano.atualizar) {
        await atualizarLancamento(l.id, {
          ...l.dados,
          ...(gravacao.porId.has(l.id) ? { ordem: gravacao.porId.get(l.id) } : {}),
        })
      }
      // Ordem alterada SEM mudança de conteúdo (só setas): update apenas do
      // campo `ordem`, somente nas linhas cuja posição difere da gravada.
      for (const [id, alvo] of gravacao.porId) {
        if (idsEmAtualizacao.has(id)) continue
        if (bancoOrdem.get(id) !== alvo) {
          await atualizarLancamento(id, { ordem: alvo })
        }
      }
      const lancs = await getLancamentos(contrachequeId)
      const doBanco = lancs.map(doRecord)
      setBanco(doBanco)
      setLinhas(doBanco)
      setAdicionarTipo(null)
      setEditandoKey(null)
      // Reflete o gravado no estado local (sem rebuscar nem recalcular).
      setSnapshot(normalizarSalarioSnapshot(preparo.payload as CamposSalarioSnapshot))
      toast({
        title: 'Rascunho salvo',
        description: 'Os lançamentos deste demonstrativo foram gravados.',
      })
      onLancamentosAlterados()
    } catch (erro) {
      setSituacao(null)
      toast({
        title: 'Erro ao salvar o rascunho',
        description: getErrorMessage(erro),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const travaSituacao = useRef(false)
  const dialogoSituacao = useConfirmacaoContracheques<ContrachequeRecord['status']>(
    JSON.stringify([
      colaboradorId,
      colaboradorNome,
      mes,
      ano,
      lancamentosRecordKey,
      contrachequeId,
      situacao,
      linhas,
      banco,
      snapshot,
      baseEfetivaCentavos,
      motivoBloqueioProporcional,
      haAlteracoesNaoSalvas,
      editandoKey,
      adicionarTipo,
      dialogCopiarAberto,
      copiarCarregando,
    ]),
    carregando ||
      salvando ||
      mudandoSituacao ||
      haAlteracoesNaoSalvas ||
      editandoKey !== null ||
      adicionarTipo !== null ||
      dialogCopiarAberto ||
      copiarCarregando,
  )
  const alterarSituacao = async (destino: ContrachequeRecord['status'], aceite = false) => {
    if (
      !contrachequeId ||
      !situacao ||
      carregando ||
      salvando ||
      mudandoSituacao ||
      travaSituacao.current ||
      destino === situacao
    )
      return
    if (
      haAlteracoesNaoSalvas ||
      editandoKey !== null ||
      adicionarTipo !== null ||
      dialogCopiarAberto ||
      copiarCarregando
    ) {
      toast({
        title: 'Conclua ou descarte as alterações antes de mudar a situação.',
        variant: 'destructive',
      })
      return
    }
    if (
      destino !== 'rascunho' &&
      !(situacao === 'pago' && destino === 'fechado') &&
      (motivoBloqueioProporcional ||
        baseEfetivaCentavos == null ||
        baseEfetivaCentavos <= 0 ||
        baseEfetivaCentavos !== snapshot?.valorAplicadoCentavos)
    ) {
      toast({
        title: 'Confira e salve o salário antes de confirmar a competência.',
        variant: 'destructive',
      })
      return
    }
    const mensagem =
      destino === 'pago'
        ? 'Confirmar que a remuneração desta competência foi efetivamente paga? Nenhum pagamento será efetuado pelo sistema.'
        : destino === 'fechado'
          ? situacao === 'pago'
            ? 'Desfazer a confirmação de pagamento e manter o contracheque conferido?'
            : 'Confirmar que todos os valores desta competência estão conferidos, inclusive a ausência de comissões quando aplicável?'
          : 'Reabrir o contracheque para edição? A confirmação anterior será retirada.'
    if (!aceite) {
      const titulo =
        destino === 'pago'
          ? 'Confirmar pagamento'
          : destino === 'rascunho'
            ? 'Reabrir contracheque'
            : situacao === 'pago'
              ? 'Desfazer confirmação de pagamento'
              : 'Conferir contracheque'
      dialogoSituacao.solicitar(destino, {
        titulo,
        descricao: `${colaboradorNome} — ${String(mes).padStart(2, '0')}/${ano}\n${mensagem}`,
        destrutivo: destino === 'rascunho' || situacao === 'pago',
      })
      return
    }
    travaSituacao.current = true
    setMudandoSituacao(true)
    try {
      await atualizarSituacaoContracheque(contrachequeId, situacao, destino)
      setSituacao(destino)
      onLancamentosAlterados()
      toast({ title: 'Situação do contracheque atualizada.' })
    } catch (erro) {
      setSituacao(null)
      toast({
        title: 'Não foi possível atualizar a situação. Reabra a competência.',
        description: getErrorMessage(erro),
        variant: 'destructive',
      })
    } finally {
      travaSituacao.current = false
      setMudandoSituacao(false)
    }
  }

  // ——— Copiar lançamentos do mês anterior (C2-B) ———————————————————————————
  const abrirCopiar = useCallback(async () => {
    if (!contrachequeId) {
      toast({
        title: 'Não foi possível copiar',
        description: 'Abra a competência novamente — o demonstrativo não está identificado.',
        variant: 'destructive',
      })
      return
    }
    setDialogCopiarAberto(true)
    setCopiarCarregando(true)
    setCopiarSemOrigem(false)
    setCopiarItens([])
    try {
      const origem = await buscarContracheque(colaboradorId, anterior.mes, anterior.ano)
      if (!origem) {
        setCopiarSemOrigem(true)
        return
      }
      const lancs = await getLancamentos(origem.id)
      const itens = lancamentosManuaisOrigem(lancs)
      setCopiarItens(itens)
    } catch (erro) {
      setDialogCopiarAberto(false)
      toast({
        title: 'Erro ao buscar o mês anterior',
        description: getErrorMessage(erro),
        variant: 'destructive',
      })
    } finally {
      setCopiarCarregando(false)
    }
  }, [anterior.mes, anterior.ano, colaboradorId, contrachequeId, toast])

  // ——— Impressão / PDF (C2-C) ————————————————————————————————————————————————
  /** Abre a impressão do navegador com os dados do demonstrativo SALVO. Regra
   * de bloqueio pura: sem demonstrativo salvo, ou com alterações não salvas,
   * a impressão é recusada com aviso (salvar/descartar) — nada é gravado. */
  const imprimir = () => {
    const bloqueio = tipoBloqueioImpressao(
      contrachequeId ? { id: contrachequeId } : null,
      haAlteracoesNaoSalvas,
    )
    if (bloqueio) {
      toast({
        title: 'Impressão bloqueada',
        description: mensagemBloqueioImpressao(bloqueio),
        variant: 'destructive',
      })
      return
    }
    try {
      imprimirContracheque({
        colaboradorNome,
        mes,
        ano,
        dataEmissao: new Date(),
        salarioBaseCentavos: calculo.salarioBaseCentavos,
        // C4-E3: descrição do salário-base gerada EXCLUSIVAMENTE dos parâmetros
        // JÁ GRAVADOS no snapshot (a impressão só ocorre sem alterações
        // pendentes — regra de bloqueio acima —, logo o snapshot é o gravado).
        // Integral sem ajuste → null → PDF mantém a apresentação atual.
        descricaoSalarioBase: descricaoSalarioBaseImpressao(snapshot),
        // Admissão vem do CADASTRO FUNCIONAL (cc_participantes.admissao,
        // migration 0118), carregado pela aba. Sem cadastro → null → "—".
        admissao: admissao ?? null,
        demonstrativo: calculo,
        // C4-F2c: a impressão uses a ordem GRAVADA no banco (estado `banco`,
        // restaurado no "Descartar") — NUNCA uma reorganização em tela ainda
        // não salva (a regra de bloqueio acima já recusa alterações pendentes).
        // Sem ordem (registro antigo pré-0122) = sequência original, sem backfill.
        ordensGravadas: new Map(
          banco
            .filter((b) => b.id && typeof b.ordem === 'number' && b.ordem > 0)
            .map((b) => [b.id as string, b.ordem as number]),
        ),
      })
    } catch (erro) {
      toast({
        title: 'Não foi possível imprimir',
        description: getErrorMessage(erro),
        variant: 'destructive',
      })
    }
  }

  /** Aplica os itens marcados ao ESTADO da tela: proteção contra duplicidade
   * (compara com o que já existe no destino), linhas NOVAS (id: null) — nada é
   * gravado; o salvamento segue o fluxo normal do rascunho. */
  const confirmarCopiar = (selecionados: ItemParaCopiar[]) => {
    const res = planejarCopia(
      selecionados,
      linhas.map((l) => ({
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza,
        descricao: l.descricao,
        valorCentavos: l.valorCentavos,
      })),
    )
    if (res.copiados.length > 0) {
      // C4-F2d: entra APÓS as linhas existentes da própria seção (append ao
      // fim) na MESMA ORDEM RELATIVA do mês de origem (copiadosEmOrdem — a
      // mesma lib da tela/impressão); a ordem dos existentes não muda. A
      // numeração 1..N por seção acontece no "Salvar rascunho"
      // (planejarOrdensGravacao da lib — sem posições duplicadas: cada linha
      // da seção recebe uma posição única, novas incluídas).
      const copiados = copiadosEmOrdem(res.copiados).map((c) => ({
        id: null, // linha NOVA — nunca reaproveita o id da origem
        natureza_tipo: c.natureza_tipo,
        natureza: c.natureza,
        // Descrição só o texto informado: o salvamento grava a natureza no
        // campo descrição quando ele está vazio — não exibir isso como texto.
        descricao: c.descricao === c.natureza ? '' : c.descricao,
        valorCentavos: c.valorCentavos,
        ordem: null,
      }))
      setLinhas((atual) => normalizarOrdens([...atual, ...copiados]))
    }
    setDialogCopiarAberto(false)
    if (res.copiados.length === 0 && res.pulados.length === 0) {
      toast({ title: 'Nada selecionado', description: 'Nenhum lançamento foi copiado.' })
      return
    }
    if (res.copiados.length === 0 && res.pulados.length > 0) {
      toast({
        title: 'Nada foi copiado',
        description: mensagemPulados(res.pulados),
        variant: 'destructive',
      })
      return
    }
    toast({
      title:
        res.copiados.length === 1
          ? '1 lançamento copiado'
          : `${res.copiados.length} lançamentos copiados`,
      description:
        (res.pulados.length > 0 ? mensagemPulados(res.pulados) + ' ' : '') +
        'Eles aparecem na tela com borda pontilhada — revise, edite ou exclua antes de "Salvar rascunho".',
    })
  }

  // ——— Render ————————————————————————————————————————————————————————————
  if (carregando) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Carregando contracheque">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <ConfirmacaoContracheques
        dados={dialogoSituacao.dados}
        cancelar={dialogoSituacao.cancelar}
        confirmar={() => {
          const destino = dialogoSituacao.aceitar()
          if (destino) void alterarSituacao(destino, true)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          {situacao === 'pago' ? (
            <CircleCheck className="h-4 w-4 text-emerald-600" aria-hidden />
          ) : situacao === 'fechado' ? (
            <ClipboardCheck className="h-4 w-4 text-[#C9922A]" aria-hidden />
          ) : (
            <FilePenLine className="h-4 w-4 text-muted-foreground" aria-hidden />
          )}
          {situacao === 'pago'
            ? 'Pago'
            : situacao === 'fechado'
              ? 'Conferido — aguardando pagamento'
              : situacao === 'rascunho'
                ? 'Rascunho'
                : 'Situação indisponível — reabra a competência'}
        </span>
        <div className="flex flex-wrap gap-2">
          {situacao === 'rascunho' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                salvando ||
                mudandoSituacao ||
                haAlteracoesNaoSalvas ||
                editandoKey !== null ||
                adicionarTipo !== null
              }
              onClick={() => void alterarSituacao('fechado')}
            >
              <ClipboardCheck className="h-4 w-4 mr-1" aria-hidden /> Conferir
            </Button>
          )}
          {situacao === 'fechado' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mudandoSituacao}
              onClick={() => void alterarSituacao('pago')}
            >
              <CircleCheck className="h-4 w-4 mr-1 text-emerald-600" aria-hidden /> Confirmar
              pagamento
            </Button>
          )}
          {situacao === 'pago' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={mudandoSituacao}
              onClick={() => void alterarSituacao('fechado')}
            >
              Desfazer confirmação de pagamento
            </Button>
          )}
          {situacao === 'fechado' && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={mudandoSituacao}
              onClick={() => void alterarSituacao('rascunho')}
            >
              Reabrir para edição
            </Button>
          )}
        </div>
      </div>
      {haAlteracoesNaoSalvas && !salvando && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900 dark:bg-amber-950"
          role="status"
        >
          <span className="flex items-center gap-2">
            <TriangleAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />
            Há alterações não salvas neste demonstrativo.
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={descartarAlteracoes}>
            Descartar
          </Button>
        </div>
      )}

      {/* C4-D2b3: aviso discreto do modo proporcional — só restam orientações
          de preenchimento (sem vigência, dias vazios/inválidos); o salvamento
          proporcional está habilitado. */}
      {motivoBloqueioProporcional && (
        <div
          className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100"
          role="status"
        >
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden />
            {motivoBloqueioProporcional}
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Contracheque de {colaboradorNome} — {String(mes).padStart(2, '0')}/{ano}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <fieldset
            disabled={situacao !== 'rascunho' || salvando || mudandoSituacao}
            className="min-w-0 space-y-6"
          >
            {/* C4-E2b: ajuste manual do salário de referência (checkbox "Utilizar
              salário diferente" + campo mascarado + voltar ao cadastro) —
              componente dedicado, persistido pelo fluxo existente. */}
            <ControleSalarioReferencia
              usarDiferente={usarReferenciaManual}
              textoReferencia={referenciaManualTexto}
              salarioVigenteCentavos={salarioVigenteCentavos}
              referenciaGravadaCentavos={snapshot?.referenciaManualCentavos ?? null}
              onUsarDiferenteChange={setUsarReferenciaManual}
              onTextoChange={setReferenciaManualTexto}
              onVoltarAoCadastro={() => {
                setUsarReferenciaManual(false)
                setReferenciaManualTexto('')
              }}
            />

            {/* C4-D2a: escolha integral × proporcional + cálculo pelo motor */}
            <ControleSalarioProporcional
              modo={modoSalario}
              dias={diasTexto}
              usarReferenciaManual={usarReferenciaManual}
              baseProporcionalCentavos={baseProporcionalCentavos}
              onModoChange={setModoSalario}
              onDiasChange={setDiasTexto}
            />

            {/* Vencimentos */}
            <SecaoLancamentos
              titulo="Vencimentos"
              tipo="vencimento"
              linhas={linhas}
              naturezas={NATUREZAS_VENCIMENTO}
              salarioBaseCentavos={calculo.salarioBaseCentavos}
              salarioBaseNota={notaSalarioBase}
              editandoKey={editandoKey}
              onAdicionar={() => setAdicionarTipo('vencimento')}
              onEditar={setEditandoKey}
              onExcluir={excluir}
              onMover={mover}
              onSalvarEdicao={salvarEdicao}
              onCancelarEdicao={() => setEditandoKey(null)}
              adicionarAberto={adicionarTipo === 'vencimento'}
              onFecharAdicao={() => setAdicionarTipo(null)}
              onAdicionarConfirmado={adicionar}
            />

            {/* Descontos */}
            <SecaoLancamentos
              titulo="Descontos"
              tipo="desconto"
              linhas={linhas}
              naturezas={NATUREZAS_DESCONTO}
              salarioBaseCentavos={null}
              salarioBaseNota=""
              editandoKey={editandoKey}
              onAdicionar={() => setAdicionarTipo('desconto')}
              onEditar={setEditandoKey}
              onExcluir={excluir}
              onMover={mover}
              onSalvarEdicao={salvarEdicao}
              onCancelarEdicao={() => setEditandoKey(null)}
              adicionarAberto={adicionarTipo === 'desconto'}
              onFecharAdicao={() => setAdicionarTipo(null)}
              onAdicionarConfirmado={adicionar}
            />
          </fieldset>
          {/* Totais */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <TotalBox
              rotulo="Total de vencimentos"
              centavos={calculo.totalVencimentosCentavos}
              destaque
            />
            <TotalBox
              rotulo="Total de descontos"
              centavos={calculo.totalDescontosCentavos}
              negativo
            />
            <TotalBox rotulo="Líquido" centavos={calculo.liquidoCentavos} destaque />
          </div>
          {calculo.duplicados.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Atenção: há lançamentos com natureza e valor repetidos (
              {calculo.duplicados.join('; ')}) — confira antes de salvar.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={salvar}
              disabled={salvando || mudandoSituacao || situacao !== 'rascunho'}
            >
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Salvar rascunho
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={abrirCopiar}
              disabled={
                salvando ||
                mudandoSituacao ||
                situacao !== 'rascunho' ||
                editandoKey !== null ||
                adicionarTipo !== null
              }
              aria-label="Copiar lançamentos do mês anterior"
            >
              <Copy className="h-4 w-4" aria-hidden />
              Copiar lançamentos do mês anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={imprimir}
              disabled={
                salvando ||
                mudandoSituacao ||
                !situacao ||
                editandoKey !== null ||
                adicionarTipo !== null
              }
              aria-label="Imprimir / Salvar PDF"
            >
              <Printer className="h-4 w-4" aria-hidden />
              Imprimir / Salvar PDF
            </Button>
            <p className="text-xs text-muted-foreground">
              O salário-base é preenchido automaticamente do cadastro; os demais valores são
              lançamentos manuais.
            </p>
          </div>
        </CardContent>
      </Card>

      <CopiarMesAnteriorDialog
        open={dialogCopiarAberto}
        origemRotulo={origemRotulo}
        carregando={copiarCarregando}
        semOrigem={copiarSemOrigem}
        itens={copiarItens}
        onOpenChange={setDialogCopiarAberto}
        onConfirmar={confirmarCopiar}
      />
    </div>
  )
}

// ——— Helpers de chave de linha ————————————————————————————————————————————
function linhaKey(l: LinhaLancamento, indice: number): string {
  return l.id ?? `novo-${indice}`
}

// ——— Seção de lançamentos (vencimentos ou descontos) ———————————————————————
interface SecaoProps {
  titulo: string
  tipo: 'vencimento' | 'desconto'
  linhas: LinhaLancamento[]
  naturezas: string[]
  salarioBaseCentavos: number | null
  /** Nota exibida na linha do salário-base (ex.: "Automático do cadastro" ou
   * "Proporcional (15 dias ÷ 30)") — calculada no componente. */
  salarioBaseNota: string
  editandoKey: string | null
  adicionarAberto: boolean
  onAdicionar: () => void
  onFecharAdicao: () => void
  onAdicionarConfirmado: (tipo: 'vencimento' | 'desconto', v: FormLancamentoValores) => void
  onEditar: (key: string) => void
  onExcluir: (key: string) => void
  /** C4-F2b: sobe/desce o lançamento UMA posição dentro da seção. */
  onMover: (key: string, direcao: -1 | 1) => void
  onSalvarEdicao: (key: string, v: FormLancamentoValores) => void
  onCancelarEdicao: () => void
}

function SecaoLancamentos({
  titulo,
  tipo,
  linhas,
  naturezas,
  salarioBaseCentavos,
  salarioBaseNota,
  editandoKey,
  adicionarAberto,
  onAdicionar,
  onFecharAdicao,
  onAdicionarConfirmado,
  onEditar,
  onExcluir,
  onMover,
  onSalvarEdicao,
  onCancelarEdicao,
}: SecaoProps) {
  const rotuloTipo = tipo === 'vencimento' ? 'Vencimento' : 'Desconto'
  const doTipo = linhas.map((l, i) => ({ l, i })).filter(({ l }) => l.natureza_tipo === tipo)
  // C4-F2b: bordas da SEÇÃO — sem seta acima no 1º nem abaixo no último.
  const primeiroIndice = doTipo.length > 0 ? doTipo[0].i : -1
  const ultimoIndice = doTipo.length > 0 ? doTipo[doTipo.length - 1].i : -1

  return (
    <section aria-label={titulo} className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onAdicionar}
          disabled={adicionarAberto || editandoKey !== null}
          aria-label={`Adicionar ${rotuloTipo.toLowerCase()}`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Adicionar
        </Button>
      </div>

      {/* Cabeçalho — colunas: Natureza | Descrição | Ações | Valor. Ações com
          150px comporta os 4 botões sem transbordar sobre o Valor. */}
      <div className="hidden sm:grid grid-cols-[1fr_1fr_150px_140px] gap-2 px-2 text-xs font-medium text-muted-foreground">
        <span>Natureza</span>
        <span>Descrição</span>
        <span className="text-right">Ações</span>
        <span className="text-right">Valor</span>
      </div>

      {/* Linha do salário-base (vencimentos, apenas visual) — no modo
          proporcional mostra o valor proporcional calculado pelo motor. */}
      {tipo === 'vencimento' && salarioBaseCentavos !== null && (
        <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_150px_140px] gap-2 px-2 py-1.5 rounded border text-sm">
          <span className="font-medium">Salário-base</span>
          <span className="hidden sm:block text-muted-foreground">{salarioBaseNota}</span>
          <span className="order-3 sm:order-4 text-right tabular-nums">
            {formatarCentavos(salarioBaseCentavos)}
          </span>
          <span className="order-4 sm:order-3" />
        </div>
      )}

      {/* Lançamentos do tipo */}
      {doTipo.map(({ l, i }) => {
        const key = linhaKey(l, i)
        const emEdicao = editandoKey === key
        if (emEdicao) {
          return (
            <FormLancamento
              key={key}
              tipo={tipo}
              naturezas={naturezas}
              inicial={{
                natureza_tipo: l.natureza_tipo,
                natureza: l.natureza,
                descricao: l.descricao,
                valorCentavos: l.valorCentavos,
              }}
              rotuloTipo={rotuloTipo}
              onConfirmar={(v) => onSalvarEdicao(key, v)}
              onCancelar={onCancelarEdicao}
            />
          )
        }
        return (
          <div
            key={key}
            className={cn(
              'grid grid-cols-2 sm:grid-cols-[1fr_1fr_150px_140px] gap-2 px-2 py-1.5 rounded border text-sm',
              l.id === null && 'border-dashed',
            )}
          >
            <span className="font-medium truncate">{caixaAlta(rotuloNatureza(l.natureza))}</span>
            <span className="truncate text-muted-foreground">{caixaAlta(l.descricao || '—')}</span>
            {/* Ações ANTES do Valor (ordem visual desktop). No mobile
                (grid-cols-2) o `order` devolve o Valor para antes dos botões:
                linha 1 = Natureza/Descrição, linha 2 = Valor/Ações. */}
            <span className="order-4 sm:order-3 flex justify-end gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-1.5"
                onClick={() => onMover(key, -1)}
                aria-label={`Mover ${rotuloNatureza(l.natureza)} para cima`}
                title="Mover para cima"
                disabled={editandoKey !== null || adicionarAberto || i === primeiroIndice}
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-1.5"
                onClick={() => onMover(key, 1)}
                aria-label={`Mover ${rotuloNatureza(l.natureza)} para baixo`}
                title="Mover para baixo"
                disabled={editandoKey !== null || adicionarAberto || i === ultimoIndice}
              >
                <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                onClick={() => onEditar(key)}
                aria-label={`Editar ${rotuloNatureza(l.natureza)}`}
                disabled={editandoKey !== null || adicionarAberto}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-destructive hover:text-destructive"
                onClick={() => onExcluir(key)}
                aria-label={`Excluir ${rotuloNatureza(l.natureza)}`}
                disabled={editandoKey !== null || adicionarAberto}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </span>
            <span className="order-3 sm:order-4 text-right tabular-nums">
              {formatarCentavos(l.valorCentavos)}
            </span>
          </div>
        )
      })}

      {/* Formulário de adição (um por seção, nunca dois ao mesmo tempo) */}
      {adicionarAberto && (
        <FormLancamento
          tipo={tipo}
          naturezas={naturezas}
          rotuloTipo={rotuloTipo}
          onConfirmar={(v) => onAdicionarConfirmado(tipo, v)}
          onCancelar={onFecharAdicao}
        />
      )}
    </section>
  )
}

// ——— Caixa de total ————————————————————————————————————————————————————————
function TotalBox({
  rotulo,
  centavos,
  destaque,
  negativo,
}: {
  rotulo: string
  centavos: number
  destaque?: boolean
  negativo?: boolean
}) {
  return (
    <div className={cn('rounded-lg border px-3 py-2', destaque && 'bg-muted/50')}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={cn('text-lg font-semibold tabular-nums', negativo && 'text-destructive')}>
        {formatarCentavos(centavos)}
      </p>
    </div>
  )
}
