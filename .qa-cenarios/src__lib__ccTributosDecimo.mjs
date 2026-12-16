/**
 * BUILD B1c — MOTOR TRIBUTÁRIO DO 13º SALÁRIO
 * ========================================================================
 * Biblioteca PURA (sem banco, sem interface, sem persistência) — continua
 * o motor do 13º (ccDecimoTerceiro.ts, B1a/B1b) com a camada TRIBUTÁRIA:
 *
 *  - INSS DO EMPREGADO (tabela 2026 — Portaria Interministerial MPS/MF nº
 *    13/2026; IN RFB 2.110/2022): base = valor INTEGRAL do 13º bruto, ANTES
 *    dos adiantamentos. Não soma remuneração mensal, não desconta INSS na
 *    1ª parcela e não eleva o 13º proporcional ao salário mínimo.
 *    CRITÉRIO DE CENTAVOS (Manual de Orientação do eSocial, evento S-5001,
 *    item 2.13): contribuição de CADA FAIXA calculada separadamente e
 *    TRUNCADA em 2 casas; só depois somadas (NÃO é ARRED por faixa).
 *    Aritmética decimal segura em BigInt/centavos — sem erro de ponto
 *    flutuante no truncamento. As rubricas remuneratórias do motor B1a/B1b
 *    preservam o ARRED delas; aqui o TRUNCAMENTO é só do tributo.
 *  - IRRF DO 13º (tributação exclusiva na fonte, separada dos rendimentos
 *    mensais — tabela 2026): base = direito integral ao 13º, antes dos
 *    adiantamentos, deduzidas as deduções do PRÓPRIO 13º (INSS do 13º,
 *    dependentes × 189,59 e demais deduções informadas por parâmetro) OU o
 *    desconto simplificado de 607,20 — usa-se a alternativa MAIS BENÉFICA,
 *    sem acumular as duas; nada é presumido além do informado.
 *  - REDUÇÃO DO IRRF (Lei nº 15.270/2025; art. 3º-A, § 3º, da Lei 9.250/95,
 *    aplicada também ao 13º): a faixa é identificada pelo rendimento
 *    tributável INTEGRAL (antes das deduções). Até 5.000,00: redução
 *    limitada a 312,89 E ao imposto apurado. De 5.000,01 a 7.350,00:
 *    978,62 − 0,133145 × rendimento (limitada ao imposto, nunca negativa).
 *    Acima de 7.350,00: sem redução. Nada de IRRF na 1ª parcela.
 *  - SALDO LÍQUIDO DA 2ª PARCELA = 13º bruto integral − adiantamentos
 *    efetivamente pagos − INSS − IRRF. Saldo negativo é apenas INFORMADO
 *    (sem cobrança/compensação automática). Cálculo com pendências NÃO é
 *    definitivo.
 *  - AJUSTE POSTERIOR TRIBUTÁRIO: INSS e IRRF recalculados sobre o 13º
 *    INTEGRAL revisado (não sobre a diferença); tributos ANTERIORMENTE
 *    retidos entram por parâmetro e são deduzidos; ajuste líquido =
 *    ajuste bruto − diferenças de INSS e IRRF (negativo só informado).
 *    Tabelas da QUITAÇÃO ORIGINAL e da competência previdenciária: o
 *    ajuste do 13º do ano N usa a competência DEZEMBRO/N (IN RFB 1.500/14
 *    art. 13 § 3º; IN RFB 2.110/22 art. 68, parágrafo único) — 13º/2026
 *    ajustado em jan/2027 usa as tabelas de dez/2026.
 *  - TABELAS POR VIGÊNCIA: cada função recebe a lista de tabelas por
 *    parâmetro (identificação/versão, vigência por competência, faixas,
 *    teto, deduções do IRRF, parâmetros da redução e referências).
 *    NÃO há tabela automática para anos sem vigência expressa: sem tabela
 *    aplicável a função devolve pendência EXPLÍCITA e marca o cálculo
 *    NÃO definitivo (nunca usa a tabela de 2026 para 2027+).
 *  - MEMÓRIA DE CÁLCULO completa em todos os resultados (base, tabela
 *    usada, faixas do INSS com base/alíquota/contribuição, deduções,
 *    critério mais vantajoso, alíquota/parcela, imposto antes da redução,
 *    redutor aplicado, IRRF final, adiantamentos, saldo, tributos
 *    anteriores/revisados do ajuste e pendências).
 *  - FORA do escopo: tributos patronais, FGTS, rescisões, vínculos
 *    concomitantes, interface, coleções e migrations.
 */
/** Tabela 2026 (Portaria Interministerial MPS/MF nº 13/2026; Lei 15.270/2025). */
export const TABELA_TRIBUTOS_13O_2026 = {
    id: 'tributos-13o-2026',
    versao: '2026.01',
    competenciaInicio: '2026-01',
    competenciaFim: '2026-12',
    inss: {
        faixas: [
            { limiteCentavos: 162100, aliquotaPermil: 75 },
            { limiteCentavos: 290284, aliquotaPermil: 90 },
            { limiteCentavos: 435427, aliquotaPermil: 120 },
            { limiteCentavos: 847555, aliquotaPermil: 140 },
        ],
        tetoCentavos: 847555,
    },
    irrf: {
        isencaoAteCentavos: 242880,
        faixas: [
            { limiteCentavos: 282665, aliquotaPermil: 75, parcelaDeduzirCentavos: 18216 },
            { limiteCentavos: 375105, aliquotaPermil: 150, parcelaDeduzirCentavos: 39416 },
            { limiteCentavos: 466468, aliquotaPermil: 225, parcelaDeduzirCentavos: 67549 },
            { limiteCentavos: null, aliquotaPermil: 275, parcelaDeduzirCentavos: 90873 },
        ],
        valorDependenteCentavos: 18959,
        descontoSimplificadoCentavos: 60720,
    },
    reducao: {
        faixa1AteCentavos: 500000,
        faixa1MaximoCentavos: 31289,
        faixa2AteCentavos: 735000,
        faixa2ParcelaCentavos: 97862,
        faixa2CoeficienteNumerador: 133145,
        faixa2CoeficienteDenominador: 1000000,
    },
    referencias: [
        'Portaria Interministerial MPS/MF nº 13/2026 (tabela INSS)',
        'IN RFB nº 2.110/2022 (13º — competência dezembro; art. 68, parágrafo único)',
        'IN RFB nº 1.500/2014, art. 13, § 3º (ajuste posterior — competência dez/ano)',
        'Manual de Orientação do eSocial, evento S-5001, item 2.13 (truncamento por faixa)',
        'Lei nº 15.270/2025; art. 3º-A, § 3º, da Lei nº 9.250/1995 (redução do IRRF no 13º)',
    ],
};
/** Seleciona a tabela cuja vigência contém a competência (AAAA-MM). */
export function selecionarTabelaTributos13o(tabelas, competencia) {
    if (!Array.isArray(tabelas))
        return null;
    return (tabelas.find((t) => t.competenciaInicio <= competencia && competencia <= t.competenciaFim) ??
        null);
}
/* ---- ARITMÉTICA ----------------------------------------------------------- */
/** Divisão inteira com arredondamento HALF-UP (estilo ARRED do Excel). */
function halfUp(numerador, denominador) {
    if (denominador <= 0n)
        return 0n;
    if (numerador >= 0n)
        return (numerador * 2n + denominador) / (denominador * 2n);
    return -((-numerador * 2n + denominador) / (denominador * 2n));
}
const CRITERIO_TRUNCAmento = 'TRUNCAMENTO em 2 casas por faixa (eSocial S-5001, item 2.13): contribuição de cada faixa calculada separadamente, truncada, e só depois somada.';
/**
 * INSS do empregado sobre o 13º: base INTEGRAL (antes dos adiantamentos),
 * faixas progressivas com truncamento por faixa e teto previdenciário.
 * Base zero → total zero (sem faixas consumidas). Puro e determinístico.
 */
export function calcularInssDecimoTerceiro(brutoCentavos, tabela) {
    const bruto = Number.isFinite(brutoCentavos) && brutoCentavos > 0 ? Math.floor(brutoCentavos) : 0;
    const teto = tabela.inss.tetoCentavos;
    const base = teto > 0 ? Math.min(bruto, teto) : bruto;
    const faixas = [];
    let total = 0;
    let piso = 0;
    for (const f of tabela.inss.faixas) {
        const topo = f.limiteCentavos === null ? base : Math.min(base, f.limiteCentavos);
        const baseFaixa = Math.max(0, topo - piso);
        if (baseFaixa > 0) {
            const produto = BigInt(baseFaixa) * BigInt(f.aliquotaPermil);
            const contrib = Number(produto / 1000n); // TRUNCAMENTO (não ARRED)
            faixas.push({
                limiteCentavos: f.limiteCentavos,
                aliquotaPermil: f.aliquotaPermil,
                baseFaixaCentavos: baseFaixa,
                contribuicaoCentavos: contrib,
                truncada: produto % 1000n !== 0n,
            });
            total += contrib;
        }
        if (f.limiteCentavos === null || base <= f.limiteCentavos)
            break;
        piso = f.limiteCentavos;
    }
    return {
        baseCentavos: base,
        baseTruncadaAoTeto: bruto > base,
        tetoCentavos: teto,
        criterioTruncamento: CRITERIO_TRUNCAmento,
        faixas,
        totalInssCentavos: total,
    };
}
/**
 * IRRF do 13º (tributação exclusiva na fonte): base = 13º bruto integral
 * deduzido de INSS do 13º + dependentes + outras deduções OU do desconto
 * simplificado — o que for mais benéfico (sem acumular). Aplica a tabela,
 * depois a redução da Lei 15.270/2025 (faixa pelo rendimento integral,
 * limitada ao imposto apurado, nunca negativa). Base zero/isenta → 0,00.
 */
export function calcularIrrfDecimoTerceiro(brutoCentavos, inssCentavos, deducoes, tabela) {
    const rendimento = Number.isFinite(brutoCentavos) && brutoCentavos > 0 ? Math.floor(brutoCentavos) : 0;
    const inss = Number.isFinite(inssCentavos) && inssCentavos > 0 ? Math.floor(inssCentavos) : 0;
    const depQtd = deducoes && Number.isInteger(deducoes.dependentes) && (deducoes.dependentes ?? 0) > 0
        ? deducoes.dependentes
        : 0;
    const depCent = depQtd * tabela.irrf.valorDependenteCentavos;
    const outras = deducoes &&
        Number.isFinite(deducoes.outrasDeducoesCentavos) &&
        (deducoes.outrasDeducoesCentavos ?? 0) > 0
        ? Math.floor(deducoes.outrasDeducoesCentavos)
        : 0;
    const legais = inss + depCent + outras;
    const simplificado = tabela.irrf.descontoSimplificadoCentavos;
    const criterio = legais >= simplificado ? 'legais' : 'simplificado';
    const base = Math.max(0, rendimento - (criterio === 'legais' ? legais : simplificado));
    const isento = base <= tabela.irrf.isencaoAteCentavos;
    let aliquota = null;
    let parcela = null;
    let imposto = 0;
    if (!isento) {
        const faixa = tabela.irrf.faixas.find((f) => f.limiteCentavos === null || base <= f.limiteCentavos);
        if (faixa) {
            aliquota = faixa.aliquotaPermil;
            parcela = faixa.parcelaDeduzirCentavos;
            imposto = Math.max(0, Number(halfUp(BigInt(base) * BigInt(faixa.aliquotaPermil) -
                BigInt(faixa.parcelaDeduzirCentavos) * 1000n, 1000n)));
        }
    }
    // Redução da Lei 15.270/2025 — faixa identificada pelo rendimento INTEGRAL.
    const r = tabela.reducao;
    let faixaRed = 'sem';
    let calculada = 0;
    if (rendimento <= r.faixa1AteCentavos) {
        faixaRed = 'ate-5000';
        calculada = r.faixa1MaximoCentavos;
    }
    else if (rendimento <= r.faixa2AteCentavos) {
        faixaRed = 'linear';
        const num = BigInt(r.faixa2ParcelaCentavos) * BigInt(r.faixa2CoeficienteDenominador) -
            BigInt(rendimento) * BigInt(r.faixa2CoeficienteNumerador);
        calculada = Math.max(0, Number(halfUp(num, BigInt(r.faixa2CoeficienteDenominador))));
    }
    const aplicada = Math.min(calculada, imposto);
    return {
        rendimentoTributavelIntegralCentavos: rendimento,
        deducoesLegais: {
            inssCentavos: inss,
            dependentesQuantidade: depQtd,
            dependentesCentavos: depCent,
            outrasCentavos: outras,
            totalCentavos: legais,
        },
        descontoSimplificadoCentavos: simplificado,
        criterioEscolhido: criterio,
        baseCentavos: base,
        isento,
        aliquotaPermil: aliquota,
        parcelaDeduzirCentavos: parcela,
        impostoAntesReducaoCentavos: imposto,
        reducao: {
            faixa: faixaRed,
            calculadaCentavos: calculada,
            aplicadaCentavos: aplicada,
            limitadaAoImposto: calculada > imposto,
        },
        irrfFinalCentavos: Math.max(0, imposto - aplicada),
    };
}
export function semDescontoInssValido13o(v) {
    if (v === null || typeof v !== 'object' || Array.isArray(v))
        return false;
    const j = v.justificativa;
    return (Object.keys(v).length === 1 &&
        typeof j === 'string' &&
        j === j.trim() &&
        j.length >= 5 &&
        j.length <= 500);
}
/**
 * Composição tributária da 2ª parcela: INSS e IRRF sobre o 13º INTEGRAL e
 * saldo líquido = bruto − adiantamentos − INSS − IRRF. Saldo negativo é
 * apenas informado. Pendência de tabela → tributos/saldo nulos e cálculo
 * NÃO definitivo (pendência explícita na memória).
 */
export function calcularTributosSegundaParcela13o(entrada) {
    if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', memoria: null };
    }
    if (entrada.semDescontoInss !== undefined && !semDescontoInssValido13o(entrada.semDescontoInss)) {
        return { ok: false, erro: 'Justifique a ausência de retenção de INSS.', memoria: null };
    }
    const ano = entrada.anoReferencia;
    if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
        return { ok: false, erro: 'Ano de referência inválido.', memoria: null };
    }
    if (typeof entrada.decimoBruto !== 'number' ||
        !Number.isFinite(entrada.decimoBruto) ||
        entrada.decimoBruto < 0) {
        return {
            ok: false,
            erro: '13º bruto ausente ou inválido (dados remuneratórios incompletos): informe o valor integral do 13º (maior ou igual a zero).',
            memoria: null,
        };
    }
    if (entrada.dependentes !== undefined &&
        (!Number.isInteger(entrada.dependentes) || entrada.dependentes < 0)) {
        return {
            ok: false,
            erro: 'Quantidade de dependentes inválida (inteiro maior ou igual a zero).',
            memoria: null,
        };
    }
    if (entrada.outrasDeducoesIrrf !== undefined &&
        (!Number.isFinite(entrada.outrasDeducoesIrrf) || entrada.outrasDeducoesIrrf < 0)) {
        return {
            ok: false,
            erro: 'Outras deduções do IRRF inválidas (maior ou igual a zero).',
            memoria: null,
        };
    }
    const adiantamentos = [];
    for (const a of Array.isArray(entrada.adiantamentos) ? entrada.adiantamentos : []) {
        if (!a ||
            typeof a !== 'object' ||
            typeof a.valor !== 'number' ||
            !Number.isFinite(a.valor) ||
            a.valor < 0) {
            return {
                ok: false,
                erro: 'Adiantamento inválido (valor maior ou igual a zero).',
                memoria: null,
            };
        }
        adiantamentos.push({
            descricao: String(a.descricao ?? ''),
            valorCentavos: Math.round(a.valor * 100),
        });
    }
    const pendencias = [];
    for (const p of Array.isArray(entrada.pendenciasCalculoBruto)
        ? entrada.pendenciasCalculoBruto
        : []) {
        if (p && typeof p.motivo === 'string')
            pendencias.push({ competencia: p.competencia ?? null, motivo: p.motivo });
    }
    const brutoCentavos = Math.round(entrada.decimoBruto * 100);
    const competenciaTributaria = `${ano}-12`;
    const tabela = selecionarTabelaTributos13o(entrada.tabelasTributos, competenciaTributaria);
    if (!tabela) {
        pendencias.push({
            competencia: competenciaTributaria,
            motivo: `Nenhuma tabela de tributos do 13º vigente para a competência ${competenciaTributaria} — pendência explícita: ` +
                `a tabela vigente NÃO é estendida automaticamente a períodos sem confirmação; cálculo NÃO definitivo.`,
        });
        return {
            ok: true,
            erro: null,
            memoria: {
                baseIntegralCentavos: brutoCentavos,
                competenciaTributaria,
                tabelaAplicavel: null,
                inss: null,
                irrf: null,
                adiantamentos,
                totalAdiantamentosCentavos: adiantamentos.reduce((s, a) => s + a.valorCentavos, 0),
                saldoLiquidoCentavos: null,
                saldoNegativo: false,
                definitivo: false,
                pendencias,
            },
        };
    }
    const inss = calcularInssDecimoTerceiro(brutoCentavos, tabela);
    const inssDescontado = entrada.semDescontoInss ? 0 : inss.totalInssCentavos;
    const irrf = calcularIrrfDecimoTerceiro(brutoCentavos, inssDescontado, {
        dependentes: entrada.dependentes,
        outrasDeducoesCentavos: Math.round((entrada.outrasDeducoesIrrf ?? 0) * 100),
    }, tabela);
    const totalAdiantamentos = adiantamentos.reduce((s, a) => s + a.valorCentavos, 0);
    const saldo = brutoCentavos - totalAdiantamentos - inssDescontado - irrf.irrfFinalCentavos;
    return {
        ok: true,
        erro: null,
        memoria: {
            baseIntegralCentavos: brutoCentavos,
            competenciaTributaria,
            tabelaAplicavel: {
                id: tabela.id,
                versao: tabela.versao,
                competenciaInicio: tabela.competenciaInicio,
                competenciaFim: tabela.competenciaFim,
            },
            inss,
            ...(entrada.semDescontoInss ? { semDescontoInss: { ...entrada.semDescontoInss } } : {}),
            irrf,
            adiantamentos,
            totalAdiantamentosCentavos: totalAdiantamentos,
            saldoLiquidoCentavos: saldo,
            saldoNegativo: saldo < 0,
            definitivo: pendencias.length === 0,
            pendencias,
        },
    };
}
/**
 * AJUSTE POSTERIOR TRIBUTÁRIO: recalcula INSS e IRRF sobre o 13º INTEGRAL
 * revisado (original + ajuste bruto) usando a tabela da competência
 * DEZEMBRO do ano do 13º (mesmo sem tabela confirmada para o ano do
 * pagamento), deduz os tributos ANTERIORMENTE retidos (por parâmetro) e
 * reporta ajuste líquido = ajuste bruto − ΔINSS − ΔIRRF. Diferenças e
 * ajuste negativo são apenas INFORMADOS. Sem tabela aplicável → pendência
 * explícita e ajuste NÃO definitivo.
 */
export function calcularTributosAjustePosterior13o(entrada) {
    if (entrada === null || typeof entrada !== 'object') {
        return { ok: false, erro: 'Entrada ausente ou inválida.', memoria: null };
    }
    if (entrada.semDescontoInss !== undefined && !semDescontoInssValido13o(entrada.semDescontoInss)) {
        return { ok: false, erro: 'Justifique a ausência de retenção de INSS.', memoria: null };
    }
    const ano = entrada.anoReferencia;
    if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
        return { ok: false, erro: 'Ano de referência inválido.', memoria: null };
    }
    for (const [campo, valor] of [
        ['decimoBrutoOriginal', entrada.decimoBrutoOriginal],
        ['inssAnteriormenteRetido', entrada.inssAnteriormenteRetido],
        ['irrfAnteriormenteRetido', entrada.irrfAnteriormenteRetido],
    ]) {
        if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) {
            return {
                ok: false,
                erro: `Campo ${campo} ausente ou inválido (número maior ou igual a zero).`,
                memoria: null,
            };
        }
    }
    // Ajuste bruto NEGATIVO é aceito (estorno/devolução de variáveis): o que
    // não pode ser negativo é o 13º bruto INTEGRAL revisado (original + ajuste),
    // validado adiante; diferenças e ajuste líquido negativos são apenas
    // INFORMADOS (decisão homologada — sem cobrança/compensação automática).
    if (typeof entrada.ajusteBruto !== 'number' || !Number.isFinite(entrada.ajusteBruto)) {
        return {
            ok: false,
            erro: 'Campo ajusteBruto ausente ou inválido (número, inclusive negativo — estorno).',
            memoria: null,
        };
    }
    if (entrada.dependentes !== undefined &&
        (!Number.isInteger(entrada.dependentes) || entrada.dependentes < 0)) {
        return {
            ok: false,
            erro: 'Quantidade de dependentes inválida (inteiro maior ou igual a zero).',
            memoria: null,
        };
    }
    const pendencias = [];
    for (const p of Array.isArray(entrada.pendenciasAjusteBruto)
        ? entrada.pendenciasAjusteBruto
        : []) {
        if (p && typeof p.motivo === 'string')
            pendencias.push({ competencia: p.competencia ?? null, motivo: p.motivo });
    }
    const brutoOriginal = Math.round(entrada.decimoBrutoOriginal * 100);
    const ajusteBruto = Math.round(entrada.ajusteBruto * 100);
    const brutoRevisado = brutoOriginal + ajusteBruto;
    if (brutoRevisado < 0) {
        return {
            ok: false,
            erro: '13º revisado negativo (ajuste maior que o bruto original) — verifique o ajuste informado.',
            memoria: null,
        };
    }
    const inssAnterior = Math.round(entrada.inssAnteriormenteRetido * 100);
    const irrfAnterior = Math.round(entrada.irrfAnteriormenteRetido * 100);
    const competenciaTributaria = `${ano}-12`;
    const tabela = selecionarTabelaTributos13o(entrada.tabelasTributos, competenciaTributaria);
    if (!tabela) {
        pendencias.push({
            competencia: competenciaTributaria,
            motivo: `Nenhuma tabela de tributos do 13º vigente para a competência ${competenciaTributaria} (tabelas da quitação ` +
                `original/competência previdenciária) — pendência explícita; ajuste NÃO definitivo.`,
        });
        return {
            ok: true,
            erro: null,
            memoria: {
                brutoOriginalCentavos: brutoOriginal,
                ajusteBrutoCentavos: ajusteBruto,
                brutoRevisadoCentavos: brutoRevisado,
                competenciaTributaria,
                tabelaAplicavel: null,
                inssAnteriorCentavos: inssAnterior,
                inssRevisado: null,
                inssDiferencaCentavos: null,
                irrfAnteriorCentavos: irrfAnterior,
                irrfRevisado: null,
                irrfDiferencaCentavos: null,
                ajusteLiquidoCentavos: null,
                definitivo: false,
                pendencias,
            },
        };
    }
    if (entrada.semDescontoInss && inssAnterior !== 0) {
        return {
            ok: false,
            erro: 'Ausência de retenção deve corresponder ao fechamento original.',
            memoria: null,
        };
    }
    const inssRevisado = calcularInssDecimoTerceiro(brutoRevisado, tabela);
    const inssRevisadoDescontado = entrada.semDescontoInss ? 0 : inssRevisado.totalInssCentavos;
    const irrfRevisado = calcularIrrfDecimoTerceiro(brutoRevisado, inssRevisadoDescontado, {
        dependentes: entrada.dependentes,
        outrasDeducoesCentavos: Math.round((entrada.outrasDeducoesIrrf ?? 0) * 100),
    }, tabela);
    const difInss = inssRevisadoDescontado - inssAnterior;
    const difIrrf = irrfRevisado.irrfFinalCentavos - irrfAnterior;
    return {
        ok: true,
        erro: null,
        memoria: {
            brutoOriginalCentavos: brutoOriginal,
            ajusteBrutoCentavos: ajusteBruto,
            brutoRevisadoCentavos: brutoRevisado,
            competenciaTributaria,
            tabelaAplicavel: {
                id: tabela.id,
                versao: tabela.versao,
                competenciaInicio: tabela.competenciaInicio,
                competenciaFim: tabela.competenciaFim,
            },
            inssAnteriorCentavos: inssAnterior,
            inssRevisado,
            ...(entrada.semDescontoInss ? { semDescontoInss: { ...entrada.semDescontoInss } } : {}),
            inssDiferencaCentavos: difInss,
            irrfAnteriorCentavos: irrfAnterior,
            irrfRevisado,
            irrfDiferencaCentavos: difIrrf,
            ajusteLiquidoCentavos: ajusteBruto - difInss - difIrrf,
            definitivo: pendencias.length === 0,
            pendencias,
        },
    };
}
