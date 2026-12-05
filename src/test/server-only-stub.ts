// Nos testes (Vitest, Node puro) o pacote "server-only" lançaria erro ao ser
// importado. Este arquivo vazio o substitui só nos testes (ver vitest.config.mts),
// para que serviços que rodam no servidor também possam ser testados.
export {};
