import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidade" };

/** Texto-base da política (LGPD). Revise com a organização antes de publicar. */
export default function PrivacyPage() {
  return (
    <article className="card mx-auto max-w-3xl space-y-4 p-6 leading-relaxed text-sky/90 [&_h2]:display [&_h2]:pt-2 [&_h2]:text-2xl [&_h2]:text-ball">
      <h1 className="display text-4xl text-white">Política de Privacidade</h1>
      <p className="text-sm text-sky/60">Versão 2026-12-v1</p>
      <p>
        A Liga Caiçara FTV (“organização”) trata dados pessoais conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD). Esta
        política explica quais dados coletamos, para quê e quais são os seus direitos.
      </p>
      <h2>Dados coletados</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>Nome, e-mail e, opcionalmente, celular — para criar sua conta e falar com você sobre o torneio.</li>
        <li>Foto de perfil (opcional) — aparece ao lado do seu nome nas tabelas públicas do torneio. Você pode trocar ou remover quando quiser.</li>
        <li>Parceiro(a) indicado na inscrição — nome ou conta de outro atleta, usado só para a organização montar as duplas.</li>
        <li>Senha — guardada apenas como hash criptográfico; ninguém da organização consegue vê-la.</li>
        <li>Inscrições e status de pagamento — para confirmar sua vaga. Dados de cartão são tratados só pelo Mercado Pago.</li>
        <li>Cookie de sessão — essencial para manter você conectado; expira automaticamente.</li>
      </ul>
      <h2>Finalidade e base legal</h2>
      <p>
        Usamos seus dados para executar a inscrição no torneio (execução de contrato), montar duplas, divulgar tabelas e resultados com o nome
        das duplas, e cumprir obrigações legais e contábeis. O cadastro depende do seu consentimento, registrado com data e versão desta
        política.
      </p>
      <h2>Compartilhamento</h2>
      <p>
        Compartilhamos dados apenas com o Mercado Pago (processamento do pagamento) e com provedores de infraestrutura (hospedagem e banco
        de dados), que atuam como operadores. Os nomes das duplas aparecem publicamente nas tabelas do torneio.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Em “Minha conta” você pode corrigir seus dados, baixar uma cópia deles e excluir sua conta. Inscrições pagas são mantidas de forma
        anonimizada pelo prazo exigido por lei. Para outras solicitações, fale com a organização.
      </p>
      <h2>Segurança</h2>
      <p>
        Usamos conexão criptografada (HTTPS), senhas com hash, sessões com prazo de validade e acesso restrito ao painel administrativo.
      </p>
    </article>
  );
}
