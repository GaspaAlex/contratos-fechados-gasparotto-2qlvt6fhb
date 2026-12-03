/** Ordena uma lista mista: vencimentos primeiro (ordem gravada, depois os
 * sem-ordem na ordem de criação), depois descontos (mesma regra). */
export function ordenarLancamentos(lancamentos) {
    const rank = (l) => (l.natureza_tipo === 'vencimento' ? 0 : 1);
    const pos = (l) => {
        const n = Number(l.ordem);
        return Number.isInteger(n) && n > 0 ? n : Infinity; // sem ordem = por último
    };
    return [...lancamentos].sort((a, b) => {
        if (rank(a) !== rank(b))
            return rank(a) - rank(b);
        if (pos(a) !== pos(b))
            return pos(a) - pos(b);
        return 0; // empate mantém a ordem de criação (sort estável)
    });
}
/** Move a linha de índice `indice` UMA posição para cima, sem sair da sua
 * seção (vencimentos entre vencimentos; descontos entre descontos). Devolve a
 * lista inteira reordenada; primeiro da seção fica onde está. */
export function moverParaCima(linhas, indice) {
    return mover(linhas, indice, -1);
}
/** Move a linha de índice `indice` UMA posição para baixo, sem sair da sua
 * seção. Último da seção fica onde está. */
export function moverParaBaixo(linhas, indice) {
    return mover(linhas, indice, +1);
}
function mover(linhas, indice, direcao) {
    if (indice < 0 || indice >= linhas.length)
        return linhas;
    const tipo = linhas[indice].natureza_tipo;
    // Índices da MESMA seção, na ordem atual da lista.
    const secao = linhas
        .map((l, i) => ({ l, i }))
        .filter(({ l }) => l.natureza_tipo === tipo)
        .map(({ i }) => i);
    const posNaSecao = secao.indexOf(indice);
    if (posNaSecao === -1)
        return linhas;
    const alvoNaSecao = posNaSecao + direcao;
    if (alvoNaSecao < 0 || alvoNaSecao >= secao.length)
        return linhas; // borda: nada muda
    const alvo = secao[alvoNaSecao];
    const nova = [...linhas];
    const tmp = nova[indice];
    nova[indice] = nova[alvo];
    nova[alvo] = tmp;
    return nova;
}
/**
 * ORDENS A GRAVAR: para cada linha da tela com id (registro existente), a
 * posição 1..N DENTRO da sua seção na ordem ATUAL da lista. Linhas novas
 * (id null) recebem a ordem no CREATE. Devolve um Map id → ordem.
 */
export function planejarOrdens(linhas) {
    const contagem = { vencimento: 0, desconto: 0 };
    const ordens = new Map();
    for (const l of linhas) {
        if (!l.id)
            continue;
        const chave = l.natureza_tipo === 'vencimento' ? 'vencimento' : 'desconto';
        contagem[chave] += 1;
        ordens.set(l.id, contagem[chave]);
    }
    return ordens;
}
/** Ordem de um lançamento NOVO ao ser criado: a posição dele dentro da sua
 * seção na lista atual (o serviço grava no create). */
export function ordemParaNovo(linhas, novoTipo) {
    return linhas.filter((l) => l.natureza_tipo === novoTipo).length + 1;
}
/**
 * Normaliza as ordens da lista da tela em sequência 1..N por seção (sem
 * buracos, sem null) — chamada depois de mover, para o estado ficar coerente
 * com o que será gravado. A lista de entrada já deve estar na ordem desejada.
 */
export function normalizarOrdens(linhas) {
    const contagem = { vencimento: 0, desconto: 0 };
    return linhas.map((l) => {
        const chave = l.natureza_tipo === 'vencimento' ? 'vencimento' : 'desconto';
        contagem[chave] += 1;
        return { ...l, ordem: contagem[chave] };
    });
}
/** Ordem gravada (campo `ordem`) → centavos de exibição não; converte o
 * registro do serviço para a entrada de sincronização do plano
 * (planejarSyncLancamentos), PRESERVANDO a ordem como campo extra — o plano
 * ignora campos que não conhece; a gravação da ordem é feita à parte. */
export function paraEntradaComOrdem(l) {
    return {
        id: l.id,
        natureza_tipo: l.natureza_tipo,
        natureza: l.natureza || l.descricao,
        descricao: l.descricao,
        valor: Number(l.valor) || 0,
    };
}
/**
 * CÓPIA DO MÊS ANTERIOR (C4-F2): itens de origem já vêm em ordem de exibição
 * (ordenarLancamentos no serviço/tela); a cópia devolve os selecionados NA
 * MESMA ORDEM do diálogo (a tela os acrescenta ao fim, preservando a ordem
 * original entre eles). Nada é reordenado, nada é misturado.
 */
export function copiadosEmOrdem(selecionados) {
    return [...selecionados];
}
/**
 * C4-F2d: ORDENS A GRAVAR do estado da tela — posição 1..N DENTRO da seção de
 * cada linha, na ordem ATUAL da lista (a que o "Salvar rascunho" grava). Linhas
 * com id voltam em `porId` (update); as novas (id null) em `novos`, ALINHADAS
 * com plano.criar (que segue a mesma ordem da tela — a cópia do mês anterior
 * entra por aqui, após os existentes da seção). Conta TODAS as linhas da
 * seção, inclusive as novas — mover uma linha nova entre gravadas posiciona
 * as gravadas também.
 */
export function planejarOrdensGravacao(linhas) {
    const porId = new Map();
    const novos = [];
    const contagem = { vencimento: 0, desconto: 0 };
    for (const l of linhas) {
        const chave = l.natureza_tipo === 'vencimento' ? 'vencimento' : 'desconto';
        contagem[chave] += 1;
        if (l.id)
            porId.set(l.id, contagem[chave]);
        else
            novos.push(contagem[chave]);
    }
    return { porId, novos };
}
/** true quando a ordem gravada difere da ordem atual da tela (usado no aviso
 * de alterações não salvas e na suíte). */
export function ordemDiferente(ordensTela, ordensBanco) {
    const chaves = new Set([...ordensTela.keys(), ...ordensBanco.keys()]);
    for (const k of chaves) {
        if (ordensTela.get(k) !== ordensBanco.get(k))
            return true;
    }
    return false;
}
