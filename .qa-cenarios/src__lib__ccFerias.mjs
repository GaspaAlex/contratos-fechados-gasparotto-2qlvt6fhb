/**
 * FÉRIAS — PERÍODOS AQUISITIVOS, CONCESSIVOS E REGISTRO (Build Funcional)
 * ========================================================================
 * Regras puras (sem banco) a partir da DATA DE ADMISSÃO cadastrada no
 * cadastro funcional (cc_participantes). Cálculos de VALOR de férias ficam
 * fora deste build — aqui só existem prazos e histórico.
 *
 * CLT (art. 130 e 134):
 *   • Período aquisitivo: 12 meses contados da admissão (ou do fim do
 *     aquisitivo anterior). Ao completar 12 meses, as férias ficam
 *     ADQUIRIDAS e abre-se o período concessivo.
 *   • Período concessivo: 12 meses seguintes ao fim do aquisitivo — as
 *     férias devem ser gozadas NELE (um dos períodos pode, por acordo,
 *     começar nos 10 dias seguintes ao fim do aquisitivo — fora do escopo).
 *
 * NÃO presumido: quando não há admissão, nada é calculado; quando não há
 * histórico de férias registrado, NADA é presumido como usufruído ou
 * pendente — a tela mostra que não há histórico cadastrado.
 */
/** Data YMD comparável (YYYY-MM-DD). */
function hojeYmd() {
    const d = new Date();
    return (d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0'));
}
/** Soma N anos a uma data YMD preservando mês/dia (29/fev → 28/fev em ano
 * comum é tratado pelo Date). */
function somarAnos(ymd, anos) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCFullYear(dt.getUTCFullYear() + anos);
    return dt.toISOString().slice(0, 10);
}
/** Subtrai um dia de uma data YMD. */
function menosUmDia(ymd) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
}
/** Adiciona um dia a uma data YMD. */
export function maisUmDia(ymd) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().slice(0, 10);
}
/** Diferença em dias inteiros entre duas datas YMD (b − a). */
export function diasEntre(a, b) {
    const [ya, ma, da] = a.split('-').map(Number);
    const [yb, mb, db] = b.split('-').map(Number);
    const ta = Date.UTC(ya, ma - 1, da);
    const tb = Date.UTC(yb, mb - 1, db);
    return Math.round((tb - ta) / 86400000);
}
/** Validação de um registro de férias (mensagem em pt-BR ou null = válido). */
export function validarFerias(inicio, fim, 
/** Datas mínima e máxima plausíveis (opcional — admissão/today). */
limite) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio))
        return 'Informe a data de início das férias.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fim))
        return 'Informe a data de fim das férias.';
    if (fim < inicio)
        return 'A data de fim não pode ser anterior ao início.';
    if (limite?.inicioMinimo && inicio < limite.inicioMinimo) {
        return 'O início não pode ser anterior à admissão.';
    }
    if (limite?.fimMaximo && fim > limite.fimMaximo) {
        return 'A data de fim está no futuro — registre somente férias já usufruídas.';
    }
    return null;
}
/** Valida a sobreposição de um novo registro contra os já gravados. */
export function sobreposicaoFerias(novos, existentes, 
/** id do registro em edição (para ignorá-lo na comparação). */
ignorarId) {
    return existentes.some((r) => {
        if (ignorarId && r.id === ignorarId)
            return false;
        return novos.inicio <= r.fim && r.inicio <= novos.fim;
    });
}
/**
 * Períodos aquisitivos/concessivos a partir da admissão. O PRIMEIRO período
 * começa NA admissão; cada período seguinte começa no dia seguinte ao fim
 * do anterior. `ate` limita quantos períodos derivar (padrão: até hoje).
 *
 * O gozo registrado não altera a numeração dos períodos (é histórico à
 * parte); só sinaliza se o concessivo correspondente teve férias registradas
 * DENTRO dele (concessivoVencidoSemGozo considera o registro).
 */
export function periodosAquisitivos(admissaoYmd, ferias = [], hojeYmdOverride) {
    const admissao = admissaoYmd.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(admissao))
        return [];
    const hoje = hojeYmdOverride ?? hojeYmd();
    if (admissao > hoje)
        return [];
    const periodos = [];
    let inicio = admissao;
    let numero = 1;
    // Limite de segurança: no máximo até cobrir hoje + 1 período além dele.
    while (inicio <= hoje || numero === 1) {
        const fimAquisitivo = menosUmDia(somarAnos(inicio, 1));
        const inicioConcessivo = maisUmDia(fimAquisitivo);
        const fimConcessivo = menosUmDia(somarAnos(fimAquisitivo, 1));
        periodos.push({
            numero,
            inicio,
            fimAquisitivo,
            inicioConcessivo,
            fimConcessivo,
            adquirido: fimAquisitivo <= hoje,
            concessivoVencidoSemGozo: fimAquisitivo <= hoje &&
                fimConcessivo < hoje &&
                !ferias.some((f) => f.inicio >= inicioConcessivo && f.fim <= fimConcessivo),
        });
        if (fimAquisitivo > hoje)
            break;
        numero++;
        inicio = maisUmDia(fimAquisitivo);
        if (numero > 60)
            break; // salvaguarda (admissões > 60 anos não existem aqui)
    }
    return periodos;
}
/**
 * Próximo marco de férias para os alertas, a partir do estado atual:
 *   • férias já adquiridas e concessivo em andamento → data limite do
 *     concessivo (fim do período concessivo);
 *   • aquisitivo em andamento → data do aniversário aquisitivo (fim do
 *     aquisitivo corrente, quando as férias ficarão adquiridas).
 */
export function proximoMarcoFerias(admissaoYmd, ferias = [], hojeYmdOverride) {
    const hoje = hojeYmdOverride ?? hojeYmd();
    const periodos = periodosAquisitivos(admissaoYmd, ferias, hoje);
    if (periodos.length === 0)
        return null;
    const atual = periodos[periodos.length - 1];
    if (atual.adquirido) {
        return {
            tipo: 'concessivo',
            data: atual.fimConcessivo,
            numero: atual.numero,
            diasRestantes: diasEntre(hoje, atual.fimConcessivo),
            gozoRegistrado: !atual.concessivoVencidoSemGozo,
        };
    }
    return {
        tipo: 'aquisitivo',
        data: atual.fimAquisitivo,
        numero: atual.numero,
        diasRestantes: diasEntre(hoje, atual.fimAquisitivo),
        gozoRegistrado: false,
    };
}
const JANELAS = [
    { dias: 90, urgencia: 'informativo' },
    { dias: 60, urgencia: 'informativo' },
    { dias: 30, urgencia: 'critico' },
];
export function alertasFerias(colaborador, admissaoYmd, ferias = [], hojeYmdOverride) {
    const hoje = hojeYmdOverride ?? hojeYmd();
    const marco = proximoMarcoFerias(admissaoYmd, ferias, hoje);
    if (!marco)
        return [];
    const saida = [];
    if (marco.tipo === 'concessivo') {
        // Concessivo: avisa a janela 90/60/30 enquanto corre, e fica crítico
        // quando já venceu sem gozo registrado.
        if (marco.diasRestantes < 0 && !marco.gozoRegistrado) {
            return [
                {
                    colaborador,
                    tipo: 'concessivo_vencido',
                    mensagem: 'Período concessivo do ' +
                        ordinal(marco.numero) +
                        ' período vencido em ' +
                        dataBR(marco.data) +
                        ' sem férias registradas.',
                    diasRestantes: marco.diasRestantes,
                    urgencia: 'critico',
                },
            ];
        }
        if (marco.gozoRegistrado)
            return [];
    }
    for (const j of JANELAS) {
        if (marco.diasRestantes <= j.dias && marco.diasRestantes >= 0) {
            const fraseTipo = marco.tipo === 'aquisitivo'
                ? 'aniversário do período aquisitivo'
                : 'fim do período concessivo';
            saida.push({
                colaborador,
                tipo: marco.tipo,
                mensagem: 'Faltam ' +
                    marco.diasRestantes +
                    ' dia(s) para o ' +
                    fraseTipo +
                    ' (' +
                    ordinal(marco.numero) +
                    ' período) — ' +
                    dataBR(marco.data) +
                    '.',
                diasRestantes: marco.diasRestantes,
                urgencia: j.urgencia,
            });
            break; // uma linha por colaborador (a janela mais apertada vence)
        }
    }
    return saida;
}
function ordinal(n) {
    return n + 'º';
}
/** Data DD/MM/AAAA determinística (mesmo formato do módulo). */
export function dataBR(ymd) {
    const datePart = String(ymd).split(' ')[0].split('T')[0];
    const [y, m, d] = datePart.split('-');
    if (!y || !m || !d)
        return ymd;
    return d + '/' + m + '/' + y;
}
