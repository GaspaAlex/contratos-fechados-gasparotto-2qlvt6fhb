/**
 * LIB PURA — COPIAR LANÇAMENTOS DO MÊS ANTERIOR (Build C2-B)
 * ========================================================================
 * Lógica do "Copiar lançamentos do mês anterior" do contracheque mensal.
 * Funções PURAS: recebem os lançamentos já lidos do banco (mesmo formato dos
 * serviços) e devolvem o plano — nenhuma leitura/gravação aqui, sem banco.
 *
 * Regras (build C2-B):
 *   • Origem: contracheque 'folha' SALVO do mês ANTERIOR do mesmo colaborador,
 *     com virada de ano (jan/2027 busca dez/2026).
 *   • Só lançamentos MANUAIS gravados como linhas — nada de salário-base
 *     (preenchido pelo cadastro salarial) e nada de rubrica automática
 *     ('comissao'/'dsr_comissao' do C3-B experimental).
 *   • Seleção individual no diálogo, todos iniciam DESMARCADOS.
 *   • Proteção contra duplicidade: item idêntico no destino
 *     (tipo + natureza + descrição + valor) NÃO é copiado — é reportado.
 *   • Cópias entram no estado da tela como linhas NOVAS (id: null), sem
 *     reaproveitar ids da origem e sem vínculo entre os meses; valores são
 *     copiados LITERALMENTE (parcela "01/21" continua "01/21").
 *   • Nada é gravado aqui: o salvamento segue o fluxo normal do rascunho
 *     (planejarSyncLancamentos, em ccContracheque.ts).
 *
 * NÃO calcula comissões, DSR, INSS, IRRF nem parcelas — só copia linhas.
 */
import { ordenarLancamentos } from './src__lib__ccOrdemLancamentos.mjs';
/** Competência anterior com virada de ano: jan/2027 → dez/2026. */
export function competenciaAnterior(mes, ano) {
    return mes === 1 ? { mes: 12, ano: ano - 1 } : { mes: mes - 1, ano };
}
/**
 * Lançamentos MANUAIS da origem, NA ORDEM GRAVADA (C4-F2d): vencimentos antes
 * dos descontos e, dentro de cada seção, a posição manual da migration 0122 —
 * os sem-ordem (registros antigos) por último, na ordem de criação (sort
 * estável). A ordenação é a MESMA lib da tela/impressão (ordenarLancamentos,
 * em ccOrdemLancamentos.ts) — nenhuma lógica de ordem própria aqui.
 * Exclui salário-base (não é lançamento) e rubricas automáticas do C3-B
 * (origem 'comissao'/'dsr_comissao').
 */
export function lancamentosManuaisOrigem(lancamentos) {
    return ordenarLancamentos(lancamentos.filter((l) => (l.origem === undefined || l.origem === null || l.origem === '' || l.origem === 'manual') &&
        (l.natureza_tipo === 'vencimento' || l.natureza_tipo === 'desconto') &&
        !isSalarioBase(l.natureza) &&
        !isSalarioBase(l.descricao))).map((l) => ({
        id: l.id,
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza || l.descricao,
        descricao: l.descricao,
        valorCentavos: Math.round((Number(l.valor) || 0) * 100),
        ordem: typeof l.ordem === 'number' && l.ordem > 0 ? l.ordem : null,
    }));
}
/** Salário-base nunca é listado — é preenchido pelo cadastro salarial. */
function isSalarioBase(texto) {
    const t = texto
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
    return t === 'salario-base' || t === 'salario base';
}
/** Assinatura de igualdade EXATA para a proteção contra duplicidade. */
function assinatura(l) {
    return [
        l.natureza_tipo,
        (l.natureza || '').trim().toLowerCase(),
        (l.descricao || '').trim().toLowerCase(),
        Math.round(l.valorCentavos),
    ].join('§');
}
/**
 * Aplica a cópia: para cada item selecionado, verifica se já existe lançamento
 * IDÊNTICO no destino (tipo + natureza + descrição + valor, sem sensibilidade
 * a caixa/espacos das bordas). Idêntico → pulado (aviso). Diferente → vira
 * linha NOVA no estado da tela (a tela grava id: null — o id aqui é só o da
 * seleção da origem, nunca reaproveitado). A origem nunca é tocada.
 */
export function planejarCopia(selecionados, destinoExistentes) {
    const existentes = new Set(destinoExistentes.map((l) => assinatura(l)));
    const copiados = [];
    // Item que já entra duas vezes na MESMA rodada (origem repetida) também é
    // pulado — copiá-lo criaria duplicata no destino.
    const pulados = [];
    const copiadosNestaRodada = new Set();
    for (const item of selecionados) {
        const chave = assinatura(item);
        if (existentes.has(chave) || copiadosNestaRodada.has(chave)) {
            pulados.push(item);
            continue;
        }
        copiadosNestaRodada.add(chave);
        copiados.push({ ...item, id: item.id });
    }
    return { copiados, pulados };
}
/** Texto do aviso quando os itens pulados são mostrados ao usuário. */
export function mensagemPulados(pulados) {
    if (pulados.length === 0)
        return '';
    const nomes = pulados
        .map((p) => `${p.natureza} — ${formatarValorCurto(p.valorCentavos)}`)
        .join('; ');
    return ((pulados.length === 1
        ? '1 lançamento já existia no contracheque atual e não foi copiado'
        : `${pulados.length} lançamentos já existiam no contracheque atual e não foram copiados`) +
        `: ${nomes}.`);
}
function formatarValorCurto(centavos) {
    return (centavos / 100).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}
