import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Todas as páginas são dinâmicas (dados do torneio ao vivo), então não há
// cache incremental para guardar: a configuração padrão basta.
export default defineCloudflareConfig({});
