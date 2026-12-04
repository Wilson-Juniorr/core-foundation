import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contactsQuery } from "@/lib/crm.queries";
import { formatPhone } from "@/lib/domain/phone";

/** Atalho global por nome ou telefone. A tecla / abaixa o esforço de localizar um cliente. */
export function GlobalSearch() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term.trim()), 300);
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable === true;
      if (event.key === "/" && !typing) {
        event.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const results = useQuery({
    ...contactsQuery(debounced, true),
    enabled: open && debounced.length >= 2,
  });
  const contacts = (results.data ?? []).slice(0, 8);

  if (!open) {
    return (
      <Button
        variant="outline"
        size="icon"
        aria-label="Buscar cliente"
        title="Buscar cliente (tecla /)"
        className="sm:h-10 sm:w-auto sm:gap-6 sm:px-3 sm:text-muted-foreground"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden text-sm font-normal sm:inline">Buscar cliente</span>
        <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-sans text-[10px] font-normal lg:inline">
          /
        </kbd>
      </Button>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-1">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Nome ou telefone"
            aria-label="Buscar cliente"
            className="w-48 pl-9 sm:w-64"
          />
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Fechar busca"
          onClick={() => {
            setOpen(false);
            setTerm("");
          }}
        >
          <X className="size-4" aria-hidden />
        </Button>
      </div>

      {debounced.length >= 2 && (
        <div className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border bg-popover shadow-lg sm:w-80">
          {results.isPending ? (
            <p className="p-3 text-sm text-muted-foreground">Buscando…</p>
          ) : results.isError ? (
            <p className="p-3 text-sm text-destructive">Não foi possível buscar agora.</p>
          ) : contacts.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
          ) : (
            <ul className="max-h-72 overflow-y-auto p-1">
              {contacts.map((contact) => (
                <li key={contact.id}>
                  <button
                    type="button"
                    className="flex min-h-12 w-full flex-col items-start justify-center gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => {
                      setOpen(false);
                      setTerm("");
                      navigate({ to: "/clientes/$contactId", params: { contactId: contact.id } });
                    }}
                  >
                    <span className="w-full truncate text-sm font-semibold">{contact.name}</span>
                    <span className="w-full truncate text-xs text-muted-foreground">
                      {formatPhone(contact.phone) || contact.email || "Sem contato registrado"}
                      {contact.is_archived ? " · arquivado" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
