import { createFileRoute, redirect } from "@tanstack/react-router";

// A tela de Conversas foi retirada (o consultor atende pelo próprio WhatsApp).
// O endereço antigo continua válido e leva para Hoje.
export const Route = createFileRoute("/_authenticated/conversas")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard", statusCode: 301 });
  },
});
