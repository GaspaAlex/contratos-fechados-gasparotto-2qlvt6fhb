/**
 * 13º SALÁRIO — COMPOSIÇÃO DA PRIMEIRA PARCELA (Build B2a.2A)
 * ========================================================================
 * Função PURA (sem banco, sem interface, sem persistência): recebe por
 * PARÂMETRO admissão, ano de referência, data de referência (now
 * parametrizado), o histórico de salários com vigências, os contracheques do
 * ano com suas grades, o mês de pagamento da primeira parcela (fev–nov, default
 * novembro) e o critério dos avos — e compõe o resultado reutilizando:
 *
 *   - classificarCompetencias (Build B2a.1, ccDecimoTerceiroIntegracao.ts) para
 *     classificar as 12 competências e extrair comissão/DSR da grade;
 *   - salarioVigenteNaCompetencia (ccContracheque.ts) para o salário
 *     contratual de referência na competência de CORTE (mês ANTERIOR ao
 *     pagamento) — NUNCA o salário de dezembro;
 *   - calcularPrimeiraParcela13o (ccDecimoTerceiro.ts) para TODA a
 *     matemática (avos, médias, rubricas) — nada é recalculado aqui. A entrada
 *     vai em REAIS (os valores da grade já vêm em reais; sem conversão
 *     duplicada) e a saída, em CENTAVOS, é propagada como o motor devolve.
 *
 * Pendências propagadas (distinguindo zero real de contracheque vazio e de
 * competência ausente):
 *   - 'preenchida_sem_variaveis' → zero REAL (integra o divisor do motor);
 *   - 'vazia' / 'ausente' exigíveis (<= mês de referência) → PENDÊNCIA
 *     (insuficiente no motor; não integra o divisor; pendenciaExigivel);
 *   - 'futura' (> mês de referência) NUNCA vira remuneração zero confirmada:
 *     não vai ao motor e fica listada como pendência futura;
 *   - salário de referência ausente na competência de corte → pendência,
 *     erroCalculo e total null (nunca um valor errado).
 *
 * Recusas do motor e ausência de salário NÃO derrubam a resposta: a resposta
 * sai ok=true com erroCalculo, total null e naoDefinitivo=true.
 *
 * A composição da SEGUNDA PARCELA (Build B2a.2B.1) está na seção ao final.
 *
 * A integração tributária (Build B2a.2B.2) está ao final.
 * A composição do ajuste posterior (B2a.2C) está ao final.
 * FORA DO ESCOPO (próximas builds):
 * carregarBase13o (leitura do banco), interface e persistência.
 *
 * ========================================================================
 * SEGUNDA PARCELA (Build B2a.2B.1) — `comporSegundaParcela13o`:
 * classificação (B2a.1) + salário VIGENTE EM DEZEMBRO (ccContracheque) +
 * motor da 2ª parcela (B1b). Diferenças centrais da 1ª parcela:
 *   - avos DEVIDOS até DEZEMBRO (nunca limitados aos adquiridos até nov);
 *   - salário de dezembro NUNCA é o de referência da 1ª parcela;
 *   - variáveis EXCLUSIVAMENTE até novembro (corte nov/ano) — o mês parcial
 *     de admissão entra nas variáveis mesmo sem gerar avo;
 *   - contracheque de DEZEMBRO ausente NÃO impede a conclusão (não é
 *     pendência impeditiva) — a conclusão é matemático-remuneratória e
 *     NÃO representa homologação financeira.
 */
import { calcularAjustePosterior13o, calcularPrimeiraParcela13o, calcularSegundaParcela13o, DIAS_MINIMOS_AVO, } from './src__lib__ccDecimoTerceiro.mjs';
import { classificarCompetencias, } from './src__lib__ccDecimoTerceiroIntegracao.mjs';
import { deCentavos, salarioVigenteNaCompetencia } from './src__lib__ccContracheque.mjs';
import { calcularTributosAjustePosterior13o, calcularTributosSegundaParcela13o, } from './src__lib__ccTributosDecimo.mjs';
/** Mês de pagamento da 1ª parcela: padrão novembro; permitido fev–nov. */
export const MES_PAGAMENTO_PADRAO = 11;
export const MES_PAGAMENTO_MIN = 2;
export const MES_PAGAMENTO_MAX = 11;
const pad2 = (n) => String(n).padStart(2, '0');
const comp = (mes, ano) => `${ano}-${pad2(mes)}`;
function hojeYMD() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Fonte declarada de uma competência utilizada. */
function fonteDa(c) {
    if (c.classificacao === 'preenchida_com_variaveis')
        return 'grade de lançamentos';
    if (c.classificacao === 'preenchida_sem_variaveis')
        return 'zero_real';
    if (c.classificacao === 'futura' || c.classificacao === 'anterior_admissao')
        return 'nao_utilizada';
    return 'sem_dados'; // vazia | ausente
}
const isFutura = (c) => c.classificacao === 'futura';
const isPreAdmissao = (c) => c.classificacao === 'anterior_admissao';
/** Zero real confirmado (grade com variáveis, ou outras rubricas sem comissão). */
const isZeroReal = (c) => c.classificacao === 'preenchida_com_variaveis' || c.classificacao === 'preenchida_sem_variaveis';
/**
 * Compõe a PRIMEIRA PARCELA do 13º: classificação (B2a.1) + salário vigente na
 * competência de corte (ccContracheque) + motor (ccDecimoTerceiro). Pura:
 * recebe tudo por parâmetro, não consulta o banco, não muta os parâmetros.
 */
export function comporPrimeiraParcela13o(entrada) {
    if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', composicao: null };
    }
    const { ano, admissaoYmd, criterioAvos } = entrada;
    if (criterioAvos !== 'projetados' && criterioAvos !== 'adquiridos') {
        return {
            ok: false,
            erro: "Critério dos avos inválido: use 'projetados' ou 'adquiridos'.",
            composicao: null,
        };
    }
    if (typeof entrada.funcionarioId !== 'string' || !entrada.funcionarioId.trim()) {
        return {
            ok: false,
            erro: 'Identificador do colaborador ausente (necessário para resolver as vigências de salário).',
            composicao: null,
        };
    }
    // Mês de pagamento: fev–nov (default novembro).
    const mesPagamento = entrada.mesPagamento == null || entrada.mesPagamento === 0
        ? MES_PAGAMENTO_PADRAO
        : entrada.mesPagamento;
    if (typeof mesPagamento !== 'number' ||
        !Number.isInteger(mesPagamento) ||
        mesPagamento < MES_PAGAMENTO_MIN ||
        mesPagamento > MES_PAGAMENTO_MAX) {
        return {
            ok: false,
            erro: `Mês de pagamento da primeira parcela inválido: use ${MES_PAGAMENTO_MIN} (fevereiro) a ${MES_PAGAMENTO_MAX} (novembro).`,
            composicao: null,
        };
    }
    // Competência de corte: mês ANTERIOR ao pagamento (médias + salário ref).
    const corte = mesPagamento === 1 ? { mes: 12, ano: ano - 1 } : { mes: mesPagamento - 1, ano };
    const competenciaCorte = comp(corte.mes, corte.ano);
    // ---- CLASSIFICAÇÃO (B2a.1) — a única fonte das variáveis ----------------
    const classif = classificarCompetencias({
        ano,
        admissaoYmd,
        dataReferenciaYmd: entrada.dataReferenciaYmd,
        contracheques: Array.isArray(entrada.contracheques) ? entrada.contracheques : [],
        salarios: [],
    });
    if (!classif.ok) {
        return { ok: false, erro: classif.erro, composicao: null };
    }
    const classificacao = classif.classificacao;
    // ---- SALÁRIO DE REFERÊNCIA (vigência na competência de corte) -----------
    // Serviço existente salarioVigenteNaCompetencia; NUNCA o salário de dez.
    const vigencia = salarioVigenteNaCompetencia(Array.isArray(entrada.salarios) ? entrada.salarios : [], entrada.funcionarioId, corte.mes, corte.ano);
    const salarioReferencia = vigencia ? vigencia.valor : null;
    // ---- COMPETÊNCIAS UTILIZADAS --------------------------------------------
    const competenciasUtilizadas = classificacao.competencias.map((c) => ({
        competencia: c.competencia,
        mes: c.mes,
        ano: c.ano,
        classificacao: c.classificacao,
        fonte: fonteDa(c),
        comissao: c.comissao,
        dsr: c.dsr,
        usadaNoCalculo: c.competencia <= competenciaCorte && !isFutura(c) && !isPreAdmissao(c) && isZeroReal(c),
    }));
    // ---- PENDÊNCIAS PROPAGADAS ----------------------------------------------
    const pendencias = [];
    for (const c of classificacao.competencias) {
        if (c.competencia > competenciaCorte)
            continue;
        if (isFutura(c)) {
            pendencias.push({
                competencia: c.competencia,
                motivo: 'Competência futura — aguardando fechamento; NÃO tratada como remuneração zero confirmada.',
                exigivel: false,
                futura: true,
            });
            continue;
        }
        if (c.pendenciaExigivel) {
            pendencias.push({
                competencia: c.competencia,
                motivo: c.classificacao === 'ausente'
                    ? 'Contracheque ainda não criado — variáveis não confirmadas.'
                    : 'Contracheque ainda não preenchido ou conferido — variáveis não confirmadas.',
                exigivel: true,
                futura: false,
            });
        }
    }
    const pendenciaCompetencias = pendencias.some((p) => p.exigivel);
    const competenciaCorteClass = classificacao.competencias.find((c) => c.mes === corte.mes && c.ano === corte.ano);
    const corteFuturo = !!competenciaCorteClass && isFutura(competenciaCorteClass);
    // ---- MOTOR (toda a matemática vem dele) ---------------------------------
    // Limite dos avos adquiridos: o MENOR entre (a) o mês/ano do PAGAMENTO da
    // primeira parcela e (b) a competência temporal disponível na data de
    // referência (mês da referência; referência em ano posterior ao calculado →
    // dez/ano). Assim, um pagamento em novembro limita os avos a novembro mesmo
    // quando a referência já está em dezembro — competência NÃO PAGA ainda não
    // é avo adquirido.
    const refAno = classificacao.dataReferenciaYmd.slice(0, 4);
    const competenciaReferencia = refAno > String(ano)
        ? { mes: 12, ano }
        : refAno < String(ano)
            ? { mes: classificacao.mesReferencia, ano: Number(refAno) }
            : { mes: classificacao.mesReferencia, ano };
    const limiteAvosAdquiridos = competenciaReferencia.ano < ano
        ? competenciaReferencia
        : { mes: Math.min(mesPagamento, competenciaReferencia.mes), ano };
    let erroCalculo = null;
    let memoria = null;
    if (salarioReferencia == null) {
        erroCalculo =
            'Salário de referência ausente: nenhuma vigência de salário cobre a competência de corte (' +
                competenciaCorte +
                ').';
    }
    else {
        // Variáveis efetivas (REAIS, como vêm da grade): competências dentro do
        // vínculo e não futuras; vazia/ausente exigível = insuficiente (pendência
        // do motor); zero real é zero real e integra o divisor.
        const variaveis = classificacao.competencias
            .filter((c) => !isFutura(c) && !isPreAdmissao(c))
            .map((c) => ({
            mes: c.mes,
            ano: c.ano,
            comissao: c.comissao, // reais — o motor converte para centavos
            dsr: c.dsr,
            insuficiente: c.pendenciaExigivel,
        }));
        const avosAte = limiteAvosAdquiridos;
        const motor = calcularPrimeiraParcela13o({
            admissaoYmd,
            anoReferencia: ano,
            salarioContratual: salarioReferencia, // reais — o motor converte
            criterioAvos,
            avosAteCompetencia: avosAte,
            corteMedias: corte,
            competenciaPagamento: { mes: mesPagamento, ano },
            variaveis,
        });
        if (motor.ok) {
            memoria = motor.memoria;
        }
        else {
            erroCalculo = motor.erro;
        }
    }
    const salarioPendencia = salarioReferencia == null && !corteFuturo
        ? [
            {
                competencia: competenciaCorte,
                motivo: erroCalculo ?? 'Salário de referência ausente.',
                exigivel: true,
                futura: false,
            },
        ]
        : erroCalculo
            ? [
                {
                    competencia: competenciaCorte,
                    motivo: erroCalculo,
                    exigivel: false,
                    futura: corteFuturo,
                },
            ]
            : [];
    const pendenciaExigivel = pendenciaCompetencias || salarioPendencia.some((p) => p.exigivel);
    const totalPrimeiraParcelaCentavos = memoria ? memoria.totalPrimeiraParcelaCentavos : null;
    return {
        ok: true,
        erro: null,
        composicao: {
            ano,
            dataReferenciaYmd: classificacao.dataReferenciaYmd,
            mesPagamento,
            corteMedias: corte,
            salarioReferencia,
            competenciaSalarioReferencia: competenciaCorte,
            criterioAvos,
            competenciaAvos: {
                criterio: criterioAvos,
                // Adquiridos: MENOR entre o mês de pagamento e a competência de
                // referência (mesma regra do avosAte passado ao motor).
                competencia: criterioAvos === 'adquiridos'
                    ? comp(limiteAvosAdquiridos.mes, limiteAvosAdquiridos.ano)
                    : comp(12, ano),
            },
            classificacao,
            competenciasUtilizadas,
            memoria,
            pendencias: [...salarioPendencia, ...pendencias],
            pendenciaExigivel,
            naoDefinitivo: pendenciaExigivel ||
                pendencias.some((p) => p.futura) ||
                totalPrimeiraParcelaCentavos == null,
            erroCalculo,
            totalPrimeiraParcelaCentavos,
        },
    };
}
/** Composição remuneratória pura, sem tributos, adiantamentos ou banco. */
export function comporSegundaParcela13o(entrada) {
    if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', composicao: null };
    }
    const { ano, funcionarioId } = entrada;
    if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
        return { ok: false, erro: 'Ano de referência inválido.', composicao: null };
    }
    const admissaoYmd = String(entrada.admissaoYmd ?? '').trim();
    const [adAno, adMes, adDia] = admissaoYmd.split('-').map(Number);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(admissaoYmd) ||
        adAno < 1900 ||
        adMes < 1 ||
        adMes > 12 ||
        adDia < 1 ||
        adDia > new Date(adAno, adMes, 0).getDate()) {
        return { ok: false, erro: 'Data de admissão inválida.', composicao: null };
    }
    if (adAno > ano) {
        return { ok: false, erro: 'Sem vínculo no ano de referência.', composicao: null };
    }
    if (typeof funcionarioId !== 'string' || !funcionarioId.trim()) {
        return { ok: false, erro: 'Identificador do colaborador ausente.', composicao: null };
    }
    const classif = classificarCompetencias({
        ano,
        admissaoYmd,
        dataReferenciaYmd: entrada.dataReferenciaYmd,
        contracheques: Array.isArray(entrada.contracheques) ? entrada.contracheques : [],
        salarios: [],
    });
    if (!classif.ok)
        return { ok: false, erro: classif.erro, composicao: null };
    const classificacao = classif.classificacao;
    const corteVariaveis = { mes: 11, ano };
    const vigencia = salarioVigenteNaCompetencia(Array.isArray(entrada.salarios) ? entrada.salarios : [], funcionarioId, 12, ano);
    const salarioDezembro = vigencia ? vigencia.valor : null;
    // O motor B1b recebe avos prontos. A regra de vínculo usa a constante do
    // motor B1a, mas não chama o cálculo da primeira parcela (que recusa zero avo).
    const inicioMes = adAno === ano ? adMes : 1;
    const avos = adAno < ano
        ? 12
        : 12 - adMes + (new Date(adAno, adMes, 0).getDate() - adDia + 1 >= DIAS_MINIMOS_AVO ? 1 : 0);
    // B1b inicia sua janela na data passada. Limitar a janeiro do ano evita
    // pendências de anos anteriores. A admissão REAL permanece acima e na saída.
    const inicioJanelaMotorYmd = adAno < ano ? `${ano}-01-01` : admissaoYmd;
    const dentroDaJanela = (c) => c.mes >= inicioMes && c.mes <= 11;
    const competenciasUtilizadas = classificacao.competencias.map((c) => ({
        competencia: c.competencia,
        mes: c.mes,
        ano: c.ano,
        classificacao: c.classificacao,
        fonte: dentroDaJanela(c) ? fonteDa(c) : 'nao_utilizada',
        comissao: c.comissao,
        dsr: c.dsr,
        usadaNoCalculo: dentroDaJanela(c) && isZeroReal(c),
    }));
    const pendenciasImpeditivas = [];
    const pendenciasInformativas = [];
    let futuraNecessaria = false;
    for (const c of classificacao.competencias) {
        if (c.mes < inicioMes)
            continue;
        if (isFutura(c)) {
            if (dentroDaJanela(c))
                futuraNecessaria = true;
            pendenciasInformativas.push({
                competencia: c.competencia,
                motivo: 'Competência futura — aguardando fechamento.',
                exigivel: false,
                futura: true,
                impeditiva: false,
            });
        }
        else if (c.pendenciaExigivel) {
            const impeditiva = dentroDaJanela(c);
            const pendencia = {
                competencia: c.competencia,
                motivo: impeditiva
                    ? 'Competência vazia ou ausente — variável não confirmada.'
                    : 'Contracheque de dezembro pendente — relevante apenas para o ajuste posterior.',
                exigivel: true,
                futura: false,
                impeditiva,
            };
            (impeditiva ? pendenciasImpeditivas : pendenciasInformativas).push(pendencia);
        }
    }
    let memoria = null;
    let erroCalculo = null;
    if (salarioDezembro == null || !Number.isFinite(salarioDezembro) || salarioDezembro <= 0) {
        erroCalculo = 'Salário contratual de dezembro ausente ou inválido.';
    }
    else {
        const motor = calcularSegundaParcela13o({
            admissaoYmd: inicioJanelaMotorYmd,
            anoReferencia: ano,
            salarioDezembro,
            avos,
            corteVariaveis,
            variaveis: classificacao.competencias
                .filter((c) => dentroDaJanela(c) && !isFutura(c) && !isPreAdmissao(c))
                .map((c) => ({
                mes: c.mes,
                ano: c.ano,
                comissao: c.comissao,
                dsr: c.dsr,
                insuficiente: c.pendenciaExigivel,
            })),
        });
        if (motor.ok)
            memoria = motor.memoria;
        else
            erroCalculo = motor.erro;
    }
    if (erroCalculo) {
        pendenciasImpeditivas.push({
            competencia: comp(12, ano),
            motivo: erroCalculo,
            exigivel: true,
            futura: false,
            impeditiva: true,
        });
    }
    const naoDefinitivo = !memoria || !memoria.definitivo || pendenciasImpeditivas.length > 0 || futuraNecessaria;
    return {
        ok: true,
        erro: null,
        composicao: {
            ano,
            admissaoYmd,
            dataReferenciaYmd: classificacao.dataReferenciaYmd,
            inicioJanelaMotorYmd,
            avos,
            salarioDezembro,
            corteVariaveis,
            classificacao,
            competenciasUtilizadas,
            memoria,
            pendenciasImpeditivas,
            pendenciasInformativas,
            pendenciaExigivel: pendenciasImpeditivas.some((p) => p.exigivel),
            naoDefinitivo,
            erroCalculo,
            conclusaoRemuneratoria: !memoria
                ? 'erro_que_impossibilita'
                : naoDefinitivo
                    ? 'provisorio'
                    : 'completo',
        },
    };
}
/** Reutiliza B2a.2B.1 e B1c, sem recalcular tributos nem deduzir adiantamentos duas vezes. */
export function comporSegundaParcela13oComTributos(entrada) {
    const base = comporSegundaParcela13o(entrada);
    if (!base.ok)
        return { ok: false, erro: base.erro, composicao: null };
    const remuneracao = base.composicao;
    const bruto = remuneracao.memoria?.decimoTerceiroBrutoCentavos ?? null;
    const adiantamentosInformados = Array.isArray(entrada.adiantamentosSimulados);
    const pendencias = remuneracao.pendenciasImpeditivas.map((p) => ({
        competencia: p.competencia,
        motivo: p.motivo,
    }));
    // Uma competência futura de jan–nov necessária ao bruto ainda impede a
    // conclusão, embora não seja atraso. Dezembro não entra nesta lista.
    for (const p of remuneracao.pendenciasInformativas) {
        if (p.futura && p.competencia <= comp(11, remuneracao.ano)) {
            pendencias.push({ competencia: p.competencia, motivo: p.motivo });
        }
    }
    // Preservar pendências adicionais do motor, sem duplicar a competência.
    for (const p of remuneracao.memoria?.pendencias ?? []) {
        if (!pendencias.some((existente) => existente.competencia === p.competencia)) {
            pendencias.push(p);
        }
    }
    let memoriaTributaria = null;
    let erroTributos = null;
    if (bruto !== null) {
        if (entrada.adiantamentosSimulados != null && !adiantamentosInformados) {
            erroTributos = 'Adiantamentos simulados devem ser uma lista de valores em reais.';
        }
        else {
            const tributos = calcularTributosSegundaParcela13o({
                anoReferencia: remuneracao.ano,
                // Única conversão na fronteira: o motor tributário recebe reais.
                decimoBruto: deCentavos(bruto),
                adiantamentos: entrada.adiantamentosSimulados,
                dependentes: entrada.dependentes,
                outrasDeducoesIrrf: entrada.outrasDeducoesIrrf,
                semDescontoInss: entrada.semDescontoInss,
                tabelasTributos: entrada.tabelasTributos,
                pendenciasCalculoBruto: pendencias,
            });
            if (tributos.ok)
                memoriaTributaria = tributos.memoria;
            else
                erroTributos = tributos.erro;
        }
    }
    if (erroTributos)
        pendencias.push({ competencia: null, motivo: erroTributos });
    const saldo = memoriaTributaria?.saldoLiquidoCentavos ?? null;
    const totalAdiantamentos = memoriaTributaria?.totalAdiantamentosCentavos ?? null;
    return {
        ok: true,
        erro: null,
        composicao: {
            remuneracao,
            memoriaTributaria,
            brutoCentavos: bruto,
            inssCentavos: memoriaTributaria?.semDescontoInss
                ? 0
                : (memoriaTributaria?.inss?.totalInssCentavos ?? null),
            irrfCentavos: memoriaTributaria?.irrf?.irrfFinalCentavos ?? null,
            totalAdiantamentosSimuladosCentavos: adiantamentosInformados ? totalAdiantamentos : null,
            // Recupera o líquido antes dos adiantamentos a partir do saldo do motor.
            liquidoSemAdiantamentosCentavos: saldo !== null && totalAdiantamentos !== null ? saldo + totalAdiantamentos : null,
            saldoLiquidoSimuladoCentavos: adiantamentosInformados ? saldo : null,
            adiantamentosInformados,
            saldoNegativo: adiantamentosInformados && (memoriaTributaria?.saldoNegativo ?? false),
            pendencias: memoriaTributaria?.pendencias ?? pendencias,
            erroTributos,
            matematicamenteCompleto: !remuneracao.naoDefinitivo && memoriaTributaria?.definitivo === true,
            modo: 'simulacao',
        },
    };
}
/** Validação civil sem aceitar datas inexistentes por normalização de Date. */
function dataCivilValidaAjuste(ymd) {
    if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd))
        return false;
    const [a, m, d] = ymd.split('-').map(Number);
    return a >= 1900 && a <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(a, m, 0).getDate();
}
/**
 * Composição pura: classificação anual + ajuste remuneratório + ajuste tributário.
 * Usa a admissão REAL, não lê salário atual, não refaz o fechamento anterior e
 * não grava nada. Competências futuras não são zero nem atraso. O resultado
 * pode ser provisório; a classificação e as pendências preservam as distinções.
 */
export function comporAjustePosterior13oComTributos(entrada) {
    const recusar = (erro) => ({
        ok: false,
        erro,
        composicao: null,
    });
    if (!entrada || typeof entrada !== 'object')
        return recusar('Entrada ausente ou inválida.');
    const { ano, admissaoYmd, fechamentoAnterior: anterior } = entrada;
    if (!Number.isInteger(ano) || ano < 1900 || ano > 2999)
        return recusar('Ano de referência inválido.');
    if (!dataCivilValidaAjuste(admissaoYmd))
        return recusar('Data de admissão inválida ou ausente.');
    const adAno = Number(admissaoYmd.slice(0, 4));
    const adMes = Number(admissaoYmd.slice(5, 7));
    if (adAno > ano)
        return recusar('Sem vínculo no ano de referência.');
    const ref = entrada.dataReferenciaYmd ?? hojeYMD();
    if (!dataCivilValidaAjuste(ref))
        return recusar('Data de referência inválida.');
    if (!Array.isArray(entrada.contracheques))
        return recusar('Lista de contracheques inválida ou ausente.');
    if (!anterior || typeof anterior !== 'object')
        return recusar('Fechamento anterior obrigatório para simulação.');
    const moedaValida = (v) => typeof v === 'number' &&
        Number.isFinite(v) &&
        v >= 0 &&
        Number.isSafeInteger(Math.round(v * 100));
    const reflexoValido = (r) => !!r && moedaValida(r.somaAteNovembro) && moedaValida(r.reflexoApurado) && r.divisor === 11;
    if (!reflexoValido(anterior.comissoesAnteriores) || !reflexoValido(anterior.dsrAnteriores)) {
        return recusar('Reflexos anteriores inválidos ou ausentes: informe soma, divisor 11 e reflexo de cada rubrica.');
    }
    if (![
        anterior.decimoBrutoOriginal,
        anterior.inssAnteriormenteRetido,
        anterior.irrfAnteriormenteRetido,
    ].every(moedaValida)) {
        return recusar('Informe bruto original, INSS e IRRF anteriormente retidos, em reais, inclusive zero explícito.');
    }
    const brutoOriginalCentavos = Math.round(anterior.decimoBrutoOriginal * 100);
    // Consistência do fechamento: a parte fixa implícita não pode ser negativa.
    // Não recalcula os reflexos históricos nem os compara com dados atuais.
    if (brutoOriginalCentavos <
        Math.round(anterior.comissoesAnteriores.reflexoApurado * 100) +
            Math.round(anterior.dsrAnteriores.reflexoApurado * 100)) {
        return recusar('Bruto original incompatível com os reflexos anteriores informados.');
    }
    const classif = classificarCompetencias({
        ano,
        admissaoYmd,
        dataReferenciaYmd: ref,
        contracheques: entrada.contracheques,
    });
    if (!classif.ok)
        return recusar(classif.erro);
    const classificacao = classif.classificacao;
    const inicioMes = adAno === ano ? adMes : 1;
    const dentro = (c) => c.mes >= inicioMes;
    const competenciasUtilizadas = classificacao.competencias.map((c) => ({
        competencia: c.competencia,
        mes: c.mes,
        ano: c.ano,
        classificacao: c.classificacao,
        fonte: dentro(c) ? fonteDa(c) : 'nao_utilizada',
        comissao: c.comissao,
        dsr: c.dsr,
        usadaNoCalculo: dentro(c) && isZeroReal(c),
    }));
    const pendenciasCompetencias = classificacao.competencias
        .filter((c) => dentro(c) && !isZeroReal(c))
        .map((c) => ({
        competencia: c.competencia,
        motivo: isFutura(c)
            ? 'Competência futura — aguardando fechamento.'
            : c.classificacao === 'vazia'
                ? 'Contracheque vazio — variável não confirmada.'
                : 'Competência ausente — variável não confirmada.',
        exigivel: c.pendenciaExigivel,
        futura: isFutura(c),
    }));
    const pendencias = pendenciasCompetencias.map(({ competencia, motivo }) => ({ competencia, motivo }));
    const motor = calcularAjustePosterior13o({
        anoReferencia: ano,
        admissaoYmd,
        variaveis: classificacao.competencias
            .filter((c) => dentro(c) && !isFutura(c) && c.temRegistro)
            .map((c) => ({
            mes: c.mes,
            ano: c.ano,
            comissao: c.comissao,
            dsr: c.dsr,
            insuficiente: !isZeroReal(c),
        })),
        comissoesAnteriores: anterior.comissoesAnteriores,
        dsrAnteriores: anterior.dsrAnteriores,
    });
    const memoriaRemuneratoria = motor.memoria;
    const erroCalculo = motor.erro;
    if (erroCalculo)
        pendencias.push({ competencia: null, motivo: erroCalculo });
    for (const p of memoriaRemuneratoria?.pendencias ?? []) {
        if (!pendencias.some((e) => e.competencia === p.competencia))
            pendencias.push(p);
    }
    let memoriaTributaria = null;
    let erroTributos = null;
    if (memoriaRemuneratoria) {
        if (entrada.outrasDeducoesIrrf !== undefined && !moedaValida(entrada.outrasDeducoesIrrf)) {
            erroTributos = 'Outras deduções do IRRF inválidas: informe valor não negativo em reais.';
        }
        else {
            const tributos = calcularTributosAjustePosterior13o({
                anoReferencia: ano,
                decimoBrutoOriginal: anterior.decimoBrutoOriginal,
                ajusteBruto: deCentavos(memoriaRemuneratoria.ajusteBrutoCentavos),
                inssAnteriormenteRetido: anterior.inssAnteriormenteRetido,
                irrfAnteriormenteRetido: anterior.irrfAnteriormenteRetido,
                dependentes: entrada.dependentes,
                outrasDeducoesIrrf: entrada.outrasDeducoesIrrf,
                semDescontoInss: entrada.semDescontoInss,
                tabelasTributos: entrada.tabelasTributos,
                pendenciasAjusteBruto: pendencias,
            });
            memoriaTributaria = tributos.memoria;
            erroTributos = tributos.erro;
        }
    }
    if (erroTributos)
        pendencias.push({ competencia: null, motivo: erroTributos });
    return {
        ok: true,
        erro: null,
        composicao: {
            ano,
            admissaoYmd,
            dataReferenciaYmd: classificacao.dataReferenciaYmd,
            classificacao,
            competenciasUtilizadas,
            dezembro: classificacao.competencias[11],
            memoriaRemuneratoria,
            memoriaTributaria,
            brutoOriginalCentavos,
            ajusteBrutoCentavos: memoriaRemuneratoria?.ajusteBrutoCentavos ?? null,
            brutoRevisadoCentavos: memoriaTributaria?.brutoRevisadoCentavos ?? null,
            inssRevisadoCentavos: memoriaTributaria?.semDescontoInss
                ? 0
                : (memoriaTributaria?.inssRevisado?.totalInssCentavos ?? null),
            irrfRevisadoCentavos: memoriaTributaria?.irrfRevisado?.irrfFinalCentavos ?? null,
            diferencaInssCentavos: memoriaTributaria?.inssDiferencaCentavos ?? null,
            diferencaIrrfCentavos: memoriaTributaria?.irrfDiferencaCentavos ?? null,
            ajusteLiquidoSimuladoCentavos: memoriaTributaria?.ajusteLiquidoCentavos ?? null,
            pendenciasCompetencias,
            pendencias: memoriaTributaria?.pendencias ?? pendencias,
            erroCalculo,
            erroTributos,
            matematicamenteCompleto: memoriaRemuneratoria?.definitivo === true &&
                memoriaTributaria?.definitivo === true &&
                pendencias.length === 0,
            modo: 'simulacao',
        },
    };
}
