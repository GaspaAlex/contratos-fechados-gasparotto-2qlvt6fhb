import { carregarBase13oComFontes, } from './src__lib__ccDecimoTerceiroBase.mjs';
import { classificarCompetencias } from './src__lib__ccDecimoTerceiroIntegracao.mjs';
import { comporPrimeiraParcela13o, comporSegundaParcela13oComTributos, comporAjustePosterior13oComTributos, } from './src__lib__ccDecimoTerceiroComposicao.mjs';
import { TABELA_TRIBUTOS_13O_2026 } from './src__lib__ccTributosDecimo.mjs';
const pedido = { vinculoId: 'v1', ano: 2026, dataReferenciaYmd: '2027-01-05' };
const cc = (mes, ano = 2026) => ({
    id: `cc${ano}m${mes}`,
    funcionario_id: 'f1',
    tipo: 'folha',
    competencia_mes: mes,
    competencia_ano: ano,
    status: 'rascunho',
    salario_base: 950,
    salario_nao_cadastrado: false,
    comissao_ativa: false,
    comissao_total: 999,
    dsr_total: 999,
});
const lanc = (mes, natureza, valor, n, natureza_tipo = 'vencimento') => ({
    id: `l${mes}n${n}`,
    contracheque: cc(mes).id,
    natureza,
    valor,
    natureza_tipo,
    origem: 'manual',
});
function fixture() {
    const chamadas = [];
    const grades = new Map([
        [cc(6).id, [lanc(6, 'Comissão', 120, 1)]],
        [cc(7).id, [lanc(7, 'Comissão', 300, 1), lanc(7, 'DSR sobre comissões', 28.83, 2)]],
        [
            cc(8).id,
            [lanc(8, 'Comissão informada manualmente', 150, 1), lanc(8, 'DSR sobre comissões', 14.42, 2)],
        ],
        [cc(9).id, [lanc(9, 'Outra rubrica', 10, 1)]],
        [cc(10).id, [lanc(10, 'Comissão', 400, 1), lanc(10, 'Comissão', 5000, 2, 'desconto')]],
        [cc(11).id, [lanc(11, 'Comissão', 550, 1), lanc(11, 'DSR sobre comissões', 167.39, 2)]],
        [cc(12).id, [lanc(12, 'Comissão', 550, 1), lanc(12, 'DSR sobre comissões', 167.39, 2)]],
    ]);
    const registros = [cc(12), cc(11), cc(10), cc(9), cc(8), cc(7), cc(6), cc(12, 2025), cc(1, 2027)];
    const fontes = {
        listarParticipantesResolvidos: async () => [
            { vinculoId: 'v1', funcionarioId: 'f1', nome: 'Fixture', ativoNoCartao: true },
        ],
        listarCadastroFuncional: async () => [
            { id: 'f1', admissao: '2025-01-01' },
            { id: 'v1', admissao: '2026-06-15' },
        ],
        getSalarios: async () => [
            {
                id: 's1',
                funcionario: 'f1',
                valor: 2350,
                vigencia_inicio: '2026-06-01 00:00:00.000Z',
                vigencia_fim: '',
            },
            { id: 's2', funcionario: 'v1', valor: 9000, vigencia_inicio: '2025-01-01', vigencia_fim: '' },
            { id: 's3', funcionario: 'f2', valor: 8888, vigencia_inicio: '2025-01-01', vigencia_fim: '' },
        ],
        getContrachequesDoColaborador: async (id) => {
            chamadas.push(`folhas:${id}`);
            return registros;
        },
        getLancamentos: async (id) => {
            chamadas.push(`grade:${id}`);
            return grades.get(id) ?? [];
        },
    };
    return { fontes, grades, registros, chamadas };
}
export async function runCenariosDecimoTerceiroBase() {
    const out = [];
    const testar = async (nome, teste) => {
        try {
            const r = await teste(fixture());
            out.push({
                cenario: `B2A3-${nome}`,
                ...(typeof r === 'boolean'
                    ? { ok: r, detalhe: 'Leitura simulada e verificação da base.' }
                    : r),
            });
        }
        catch {
            out.push({ cenario: `B2A3-${nome}`, ok: false, detalhe: 'Exceção no cenário.' });
        }
    };
    const carregar = (f, entrada = pedido) => carregarBase13oComFontes(entrada, f.fontes);
    const falha = (r, etapa) => !r.ok && r.base === null && r.etapa === etapa;
    const classif = (r) => r.ok ? classificarCompetencias(r.base).classificacao : null;
    await testar('A vínculo distinto da identidade financeira', async (f) => {
        const r = await carregar(f);
        return (r.ok &&
            r.base.vinculoId === 'v1' &&
            r.base.funcionarioId === 'f1' &&
            r.base.admissaoYmd === '2026-06-15' &&
            f.chamadas[0] === 'folhas:f1');
    });
    await testar('B cadastro próprio sem cartão de ponto', async (f) => {
        f.fontes.listarParticipantesResolvidos = async () => [
            { vinculoId: 'v1', colaboradorId: 'f1', nome: 'Fixture', ativoNoCartao: true },
        ];
        const r = await carregar(f);
        return r.ok && r.base.funcionarioId === 'f1';
    });
    await testar('C salários da identidade correta, datas civis e valores em reais', async (f) => {
        const r = await carregar(f);
        return (r.ok &&
            r.base.salarios.length === 1 &&
            r.base.salarios[0].valor === 2350 &&
            r.base.salarios[0].vigencia_inicio === '2026-06-01' &&
            r.base.salarios[0].vigencia_fim === '');
    });
    await testar('D somente folhas do ano e grades correspondentes, ordenadas', async (f) => {
        const r = await carregar(f);
        return (r.ok &&
            r.base.contracheques.map((c) => c.competencia_mes).join(',') === '6,7,8,9,10,11,12' &&
            f.chamadas.length === 8 &&
            !f.chamadas.some((x) => x.includes('2025') || x.includes('2027')));
    });
    await testar('E grade inteira, descontos, origem e snapshots preservados', async (f) => {
        const r = await carregar(f);
        const c = classif(r);
        return (r.ok &&
            r.base.contracheques[4].lancamentos.length === 2 &&
            r.base.contracheques[4].lancamentos[1].natureza_tipo === 'desconto' &&
            r.base.contracheques[0].lancamentos[0].origem === 'manual' &&
            r.base.contracheques[0].comissao_total === 999 &&
            c?.totais.comissaoCentavos === 207000 &&
            c.totais.dsrCentavos === 37803);
    });
    await testar('F rascunho com zero real versus folha vazia', async (f) => {
        f.grades.set(cc(10).id, []);
        const c = classif(await carregar(f));
        return (c?.competencias[8].classificacao === 'preenchida_sem_variaveis' &&
            c.competencias[9].classificacao === 'vazia');
    });
    await testar('G competência ausente não é criada', async (f) => {
        f.registros.splice(f.registros.findIndex((c) => c.competencia_ano === 2026 && c.competencia_mes === 9), 1);
        const r = await carregar(f);
        return (classif(r)?.competencias[8].classificacao === 'ausente' &&
            !f.chamadas.includes(`grade:${cc(9).id}`));
    });
    await testar('H competência futura não soma, referência preservada', async (f) => {
        const r = await carregar(f, { ...pedido, dataReferenciaYmd: '2026-11-30' });
        const c = classif(r);
        return (r.ok &&
            r.base.dataReferenciaYmd === '2026-11-30' &&
            c?.competencias[11].classificacao === 'futura' &&
            c.totais.comissaoCentavos === 152000);
    });
    await testar('I primeira parcela usa salário contratual, não snapshot', async (f) => {
        const r = await carregar(f);
        if (!r.ok)
            return false;
        const p = comporPrimeiraParcela13o({ ...r.base, criterioAvos: 'projetados' });
        return {
            ok: p.ok &&
                p.composicao.totalPrimeiraParcelaCentavos === 74452 &&
                p.composicao.salarioReferencia === 2350,
            detalhe: `1a parcela centavos=${p.composicao?.totalPrimeiraParcelaCentavos}; salário contratual reais=${p.composicao?.salarioReferencia}`,
        };
    });
    await testar('J segunda parcela e tributos sem presumir adiantamento', async (f) => {
        const r = await carregar(f);
        if (!r.ok)
            return false;
        const p = comporSegundaParcela13oComTributos({
            ...r.base,
            tabelasTributos: [TABELA_TRIBUTOS_13O_2026],
        });
        return {
            ok: p.ok &&
                p.composicao.brutoCentavos === 152816 &&
                p.composicao.inssCentavos === 11461 &&
                p.composicao.saldoLiquidoSimuladoCentavos === null,
            detalhe: `2a parcela bruto=${p.composicao?.brutoCentavos}; INSS=${p.composicao?.inssCentavos}; saldo simulado=${p.composicao?.saldoLiquidoSimuladoCentavos} (centavos)`,
        };
    });
    await testar('K ajuste posterior usa fechamento explicitamente informado', async (f) => {
        const r = await carregar(f);
        if (!r.ok)
            return false;
        const p = comporAjustePosterior13oComTributos({
            ...r.base,
            tabelasTributos: [TABELA_TRIBUTOS_13O_2026],
            fechamentoAnterior: {
                comissoesAnteriores: { somaAteNovembro: 1520, divisor: 11, reflexoApurado: 138.18 },
                dsrAnteriores: { somaAteNovembro: 210.64, divisor: 11, reflexoApurado: 19.15 },
                decimoBrutoOriginal: 1528.16,
                inssAnteriormenteRetido: 114.61,
                irrfAnteriormenteRetido: 0,
            },
        });
        return {
            ok: p.ok && p.composicao.ajusteLiquidoSimuladoCentavos === 4317,
            detalhe: `Ajuste líquido simulado=${p.composicao?.ajusteLiquidoSimuladoCentavos} centavos`,
        };
    });
    await testar('L ausência de salário e folhas é lacuna legítima', async (f) => {
        f.fontes.getSalarios = async () => [];
        f.fontes.getContrachequesDoColaborador = async () => [];
        const r = await carregar(f);
        return (r.ok &&
            r.base.salarios.length === 0 &&
            r.base.contracheques.length === 0 &&
            classif(r)?.competencias[5].classificacao === 'ausente');
    });
    await testar('M entrada inválida recusada antes da leitura', async (f) => {
        let chamadas = 0;
        f.fontes.listarParticipantesResolvidos = async () => {
            chamadas++;
            return [];
        };
        const r = await carregar(f, { ...pedido, dataReferenciaYmd: '2026-02-30' });
        return falha(r, 'entrada') && chamadas === 0;
    });
    await testar('N vínculo não encontrado ou identidade ambígua', async (f) => {
        const a = await carregar(f, { ...pedido, vinculoId: 'v2' });
        f.fontes.listarParticipantesResolvidos = async () => [
            {
                vinculoId: 'v1',
                funcionarioId: 'f1',
                colaboradorId: 'f2',
                nome: 'Fixture',
                ativoNoCartao: true,
            },
        ];
        return (falha(a, 'participantes') &&
            falha(await carregar(f), 'participantes') &&
            f.chamadas.length === 0);
    });
    await testar('O admissão ausente ou inválida não tem fallback', async (f) => {
        f.fontes.listarCadastroFuncional = async () => [{ id: 'f1', admissao: '2026-06-15' }];
        const a = await carregar(f);
        f.fontes.listarCadastroFuncional = async () => [{ id: 'v1', admissao: '2026-06-31' }];
        return (falha(a, 'cadastro_funcional') &&
            falha(await carregar(f), 'cadastro_funcional') &&
            f.chamadas.length === 0);
    });
    await testar('P falhas nas cinco fontes não viram zero', async () => {
        const pares = [
            ['listarParticipantesResolvidos', 'participantes'],
            ['listarCadastroFuncional', 'cadastro_funcional'],
            ['getSalarios', 'salarios'],
            ['getContrachequesDoColaborador', 'contracheques'],
            ['getLancamentos', 'lancamentos'],
        ];
        for (const [metodo, etapa] of pares) {
            const novo = fixture();
            novo.fontes[metodo] = async () => {
                throw new Error('403');
            };
            if (!falha(await carregar(novo), etapa))
                return false;
        }
        return true;
    });
    await testar('Q falha em grade posterior invalida base parcial', async (f) => {
        const original = f.fontes.getLancamentos;
        f.fontes.getLancamentos = async (id) => {
            if (id === cc(11).id)
                throw new Error('timeout');
            return original(id);
        };
        return falha(await carregar(f), 'lancamentos') && f.chamadas.includes(`grade:${cc(10).id}`);
    });
    await testar('R duplicidade de folha não soma duas vezes', async (f) => {
        f.registros.push({ ...cc(6), id: 'duplicado' });
        return falha(await carregar(f), 'contracheques') && f.chamadas.length === 1;
    });
    await testar('S folha ou lançamento de outra identidade rejeitado', async (f) => {
        f.registros[0] = { ...cc(12), funcionario_id: 'f2' };
        const a = await carregar(f);
        f.registros[0] = cc(12);
        f.grades.set(cc(6).id, [{ ...lanc(6, 'Comissão', 1, 1), contracheque: 'outro' }]);
        return falha(a, 'contracheques') && falha(await carregar(f), 'lancamentos');
    });
    await testar('T vigências históricas preservadas para novo ano', async (f) => {
        f.fontes.getSalarios = async () => [
            {
                id: 's1',
                funcionario: 'f1',
                valor: 2350,
                vigencia_inicio: '2026-06-01',
                vigencia_fim: '2027-01-31',
            },
            { id: 's2', funcionario: 'f1', valor: 2500, vigencia_inicio: '2027-02-01', vigencia_fim: '' },
        ];
        const r = await carregar(f, { ...pedido, ano: 2027 });
        return (r.ok &&
            r.base.admissaoYmd === '2026-06-15' &&
            r.base.salarios.length === 2 &&
            r.base.contracheques.length === 1 &&
            r.base.contracheques[0].competencia_ano === 2027);
    });
    return out;
}
