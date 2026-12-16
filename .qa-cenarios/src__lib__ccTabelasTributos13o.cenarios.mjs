import { TABELA_TRIBUTOS_13O_2026, selecionarTabelaTributos13o, calcularInssDecimoTerceiro, } from './src__lib__ccTributosDecimo.mjs';
import { validarTabelaTributos13o, validarCatalogoTributos13o } from './src__lib__ccTabelasTributos13o.mjs';
export function runCenariosTabelasTributos13o() {
    const clone = () => JSON.parse(JSON.stringify(TABELA_TRIBUTOS_13O_2026));
    const novo = () => ({
        ...clone(),
        id: 'fixture-2027',
        versao: 'fixture-2027',
        competenciaInicio: '2027-01',
        competenciaFim: '2027-12',
    });
    const resultados = [];
    const teste = (cenario, fn) => {
        try {
            const ok = fn();
            resultados.push({
                cenario,
                ok,
                detalhe: ok ? 'Critério confirmado.' : 'Critério não atendido.',
            });
        }
        catch (e) {
            resultados.push({ cenario, ok: false, detalhe: String(e) });
        }
    };
    teste('B2C1-A — tabela 2026 aceita sem alteração', () => {
        const t = clone();
        const r = validarTabelaTributos13o(t);
        return r.ok && JSON.stringify(r.tabela) === JSON.stringify(t) && r.tabela !== t;
    });
    teste('B2C1-B — catálogo vazio válido sem tabela presumida', () => {
        const r = validarCatalogoTributos13o([]);
        return r.ok && selecionarTabelaTributos13o(r.tabelas, '2027-12') === null;
    });
    teste('B2C1-C — vigência com mês inválido', () => !validarTabelaTributos13o({ ...clone(), competenciaInicio: '2026-13' }).ok);
    teste('B2C1-D — vigência invertida', () => !validarTabelaTributos13o({ ...clone(), competenciaInicio: '2027-01' }).ok);
    teste('B2C1-E — ausência de referência', () => !validarTabelaTributos13o({ ...clone(), referencias: [] }).ok);
    teste('B2C1-F — teto fracionário rejeitado', () => {
        const t = clone();
        t.inss.tetoCentavos = 1.5;
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-G — faixa INSS fora de ordem', () => {
        const t = clone();
        t.inss.faixas.reverse();
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-H — INSS sem cobertura do teto', () => {
        const t = clone();
        t.inss.faixas.pop();
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-I — faixa aberta INSS antes da última', () => {
        const t = clone();
        t.inss.faixas[0].limiteCentavos = null;
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-J — alíquota não inteira rejeitada', () => {
        const t = clone();
        t.inss.faixas[0].aliquotaPermil = 7.5;
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-K — IRRF sem última faixa aberta', () => {
        const t = clone();
        t.irrf.faixas.pop();
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-L — dedução negativa rejeitada', () => {
        const t = clone();
        t.irrf.valorDependenteCentavos = -1;
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-M — denominador zero rejeitado', () => {
        const t = clone();
        t.reducao.faixa2CoeficienteDenominador = 0;
        return !validarTabelaTributos13o(t).ok;
    });
    teste('B2C1-N — vigências sobrepostas inclusive nas pontas', () => !validarCatalogoTributos13o([clone(), { ...novo(), competenciaInicio: '2026-12' }]).ok);
    teste('B2C1-O — id duplicado rejeitado', () => !validarCatalogoTributos13o([clone(), { ...novo(), id: clone().id }]).ok);
    teste('B2C1-P — versão duplicada rejeitada', () => !validarCatalogoTributos13o([clone(), { ...novo(), versao: clone().versao }]).ok);
    teste('B2C1-Q — vigências adjacentes e seleção explícita', () => {
        const r = validarCatalogoTributos13o([novo(), clone()]);
        return (r.ok &&
            selecionarTabelaTributos13o(r.tabelas, '2026-12')?.id === clone().id &&
            selecionarTabelaTributos13o(r.tabelas, '2027-01')?.id === novo().id &&
            selecionarTabelaTributos13o(r.tabelas, '2028-01') === null);
    });
    teste('B2C1-R — tabela 2026 validada preserva cálculo de referência', () => {
        const r = validarTabelaTributos13o(clone());
        return r.ok && calcularInssDecimoTerceiro(152816, r.tabela).totalInssCentavos === 11461;
    });
    teste('B2C1-S — catálogo rejeita tabela incompleta em vez de ignorá-la', () => !validarCatalogoTributos13o([clone(), { id: 'incompleta' }]).ok);
    teste('B2C1-T — parâmetros de redução invertidos rejeitados', () => {
        const t = clone();
        t.reducao.faixa2AteCentavos = t.reducao.faixa1AteCentavos - 1;
        return !validarTabelaTributos13o(t).ok;
    });
    return resultados;
}
