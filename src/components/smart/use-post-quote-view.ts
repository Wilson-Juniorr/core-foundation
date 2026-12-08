import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { postQuoteViewFn } from "@/lib/post-quote.functions";

/** Estado do pós-cotação de um cliente; a ficha e o painel leem a mesma consulta. */
export function usePostQuoteView(contactId: string) {
  const view = useServerFn(postQuoteViewFn);
  return useQuery({
    queryKey: ["post-quote", contactId],
    queryFn: () => view({ data: { contactId } }),
    refetchInterval: 30000,
  });
}
