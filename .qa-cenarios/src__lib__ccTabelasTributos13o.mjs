const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
const inteiro = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const positivo = (v) => inteiro(v) && v > 0;
const texto = (v) => typeof v === 'string' && v.trim().length > 0 && v === v.trim();
const competencia = (v) => typeof v === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(v);
const aliquota = (v) => inteiro(v) && v <= 1000;
/** Não corrige, ordena, arredonda, converte ou completa valores silenciosamente. */
export function validarTabelaTributos13o(dado) {
    const t = objeto(dado);
    if (!t)
        return { ok: false, erros: ['Tabela inválida.'] };
    const erros = [];
    const exigir = (condicao, msg) => {
        if (!condicao)
            erros.push(msg);
    };
    exigir(texto(t.id), 'Identificador obrigatório.');
    exigir(texto(t.versao), 'Versão obrigatória.');
    exigir(competencia(t.competenciaInicio), 'Competência inicial inválida.');
    exigir(competencia(t.competenciaFim), 'Competência final inválida.');
    if (competencia(t.competenciaInicio) && competencia(t.competenciaFim))
        exigir(t.competenciaInicio <= t.competenciaFim, 'Vigência invertida.');
    exigir(Array.isArray(t.referencias) && t.referencias.length > 0 && t.referencias.every(texto), 'Informe as referências da tabela.');
    const inss = objeto(t.inss);
    if (!inss)
        erros.push('INSS inválido.');
    else {
        exigir(positivo(inss.tetoCentavos), 'Teto do INSS deve ser positivo, em centavos inteiros.');
        const faixas = inss.faixas;
        if (!Array.isArray(faixas) || faixas.length === 0)
            erros.push('Informe as faixas do INSS.');
        else {
            let anterior = 0;
            let taxaAnterior = 0;
            faixas.forEach((item, i) => {
                const f = objeto(item);
                if (!f) {
                    erros.push(`INSS: faixa ${i + 1} inválida.`);
                    return;
                }
                const limite = f.limiteCentavos;
                const taxa = f.aliquotaPermil;
                const ultima = i === faixas.length - 1;
                if (limite === null)
                    exigir(ultima, 'INSS: apenas a última faixa pode ter limite aberto.');
                else if (positivo(limite)) {
                    exigir(limite > anterior, 'INSS: limites devem ser estritamente crescentes.');
                    if (positivo(inss.tetoCentavos))
                        exigir(ultima ? limite === inss.tetoCentavos : limite < inss.tetoCentavos, 'INSS: faixas devem cobrir exatamente até o teto.');
                    anterior = limite;
                }
                else
                    erros.push('INSS: limite inválido.');
                if (ultima && limite === null && positivo(inss.tetoCentavos))
                    exigir(inss.tetoCentavos > anterior, 'INSS: última faixa sem intervalo até o teto.');
                if (!aliquota(taxa))
                    erros.push('INSS: alíquota inválida em permil.');
                else {
                    exigir(taxa >= taxaAnterior, 'INSS: alíquotas devem ser não decrescentes.');
                    taxaAnterior = taxa;
                }
            });
        }
    }
    const irrf = objeto(t.irrf);
    if (!irrf)
        erros.push('IRRF inválido.');
    else {
        exigir(inteiro(irrf.isencaoAteCentavos), 'IRRF: isenção inválida.');
        exigir(inteiro(irrf.valorDependenteCentavos), 'IRRF: dedução por dependente inválida.');
        exigir(inteiro(irrf.descontoSimplificadoCentavos), 'IRRF: desconto simplificado inválido.');
        const faixas = irrf.faixas;
        if (!Array.isArray(faixas) || faixas.length === 0)
            erros.push('Informe as faixas do IRRF.');
        else {
            let anterior = inteiro(irrf.isencaoAteCentavos) ? irrf.isencaoAteCentavos : 0;
            let taxaAnterior = 0;
            faixas.forEach((item, i) => {
                const f = objeto(item);
                if (!f) {
                    erros.push(`IRRF: faixa ${i + 1} inválida.`);
                    return;
                }
                const limite = f.limiteCentavos;
                const taxa = f.aliquotaPermil;
                const ultima = i === faixas.length - 1;
                if (ultima)
                    exigir(limite === null, 'IRRF: última faixa deve ter limite aberto.');
                else if (positivo(limite)) {
                    exigir(limite > anterior, 'IRRF: limites devem ser estritamente crescentes acima da isenção.');
                    anterior = limite;
                }
                else
                    erros.push('IRRF: limite inválido ou aberto antes da última faixa.');
                if (!aliquota(taxa))
                    erros.push('IRRF: alíquota inválida em permil.');
                else {
                    exigir(taxa >= taxaAnterior, 'IRRF: alíquotas devem ser não decrescentes.');
                    taxaAnterior = taxa;
                }
                exigir(inteiro(f.parcelaDeduzirCentavos), 'IRRF: parcela a deduzir inválida.');
            });
        }
    }
    const r = objeto(t.reducao);
    if (!r)
        erros.push('Parâmetros de redução do IRRF inválidos.');
    else {
        for (const k of [
            'faixa1AteCentavos',
            'faixa1MaximoCentavos',
            'faixa2AteCentavos',
            'faixa2ParcelaCentavos',
            'faixa2CoeficienteNumerador',
        ])
            exigir(inteiro(r[k]), `Redução: ${k} inválido.`);
        exigir(positivo(r.faixa2CoeficienteDenominador), 'Redução: denominador deve ser inteiro positivo.');
        if (inteiro(r.faixa1AteCentavos) && inteiro(r.faixa2AteCentavos))
            exigir(r.faixa2AteCentavos >= r.faixa1AteCentavos, 'Redução: limites invertidos.');
    }
    if (erros.length)
        return { ok: false, erros };
    // Cópia independente dos dados de entrada. O contrato já foi conferido acima.
    return { ok: true, tabela: JSON.parse(JSON.stringify(t)) };
}
/** Catálogo vazio é válido: não significa que exista tabela para uma competência. */
export function validarCatalogoTributos13o(dados) {
    if (!Array.isArray(dados))
        return { ok: false, erros: ['Catálogo inválido.'] };
    const tabelas = [];
    const erros = [];
    dados.forEach((d, i) => {
        const v = validarTabelaTributos13o(d);
        if (v.ok)
            tabelas.push(v.tabela);
        else if (v.ok === false)
            erros.push(...v.erros.map((e) => `Tabela ${i + 1}: ${e}`));
    });
    for (let i = 0; i < tabelas.length; i++)
        for (let j = i + 1; j < tabelas.length; j++) {
            const a = tabelas[i], b = tabelas[j];
            if (a.id === b.id)
                erros.push(`Identificador duplicado: ${a.id}.`);
            if (a.versao === b.versao)
                erros.push(`Versão duplicada: ${a.versao}.`);
            if (a.competenciaInicio <= b.competenciaFim && b.competenciaInicio <= a.competenciaFim)
                erros.push(`Vigências sobrepostas: ${a.versao} e ${b.versao}.`);
        }
    return erros.length ? { ok: false, erros } : { ok: true, tabelas };
}
