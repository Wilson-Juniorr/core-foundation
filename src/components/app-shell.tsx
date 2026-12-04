import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  BellRing,
  BarChart3,
  BadgePercent,
  BookOpen,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  Repeat,
  Settings,
  ShieldCheck,
  ArrowUpRight,
  Users,
  Workflow,
} from "lucide-react";

import { GlobalSearch } from "@/components/global-search";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { getAutomationPolicy } from "@/lib/automation.functions";
import { cn } from "@/lib/utils";
import { whatsappOperationalStatusQuery } from "@/lib/whatsapp.queries";

const PRODUCT_NAME = "Próximo Passo";

function OperationBanner() {
  const policy = useQuery({
    queryKey: ["automation", "policy"],
    queryFn: () => getAutomationPolicy(),
    staleTime: 60_000,
  });
  const whatsapp = useQuery(whatsappOperationalStatusQuery());
  const notices: string[] = [];
  if (policy.data?.test_mode) notices.push("Modo teste ativo");
  if (policy.data?.require_approval_all) notices.push("Envios exigem aprovação");
  if (policy.isError) notices.push("Estado das automações indisponível");
  const connectionNotice =
    whatsapp.data === "error" || whatsapp.data === "disconnected"
      ? "WhatsApp desconectado"
      : whatsapp.isError
        ? "Estado do WhatsApp indisponível"
        : null;
  const automationPaused = policy.data?.automation_paused;
  if (notices.length === 0 && !connectionNotice && !automationPaused) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-warning/25 bg-warning/10 px-4 py-2.5 text-xs font-medium text-warning-foreground sm:px-6 lg:px-8">
      {automationPaused && (
        <Link to="/automacao" className="underline underline-offset-2">
          Automações pausadas
        </Link>
      )}
      {notices.length > 0 && (
        <Link to="/configuracoes" className="hover:underline">
          {notices.join(" · ")}
        </Link>
      )}
      {connectionNotice && (
        <Link to="/configuracoes/whatsapp" className="underline underline-offset-2">
          {connectionNotice}
        </Link>
      )}
    </div>
  );
}

const DAILY_ITEMS = [
  { to: "/dashboard", label: "Hoje", icon: LayoutDashboard },
  { to: "/conversas", label: "Conversas", icon: MessagesSquare },
  { to: "/clientes", label: "Clientes", icon: Users },
] as const;

const TOOL_ITEMS = [
  { to: "/atencao", label: "Todas as pendências", icon: BellRing },
  { to: "/pipeline", label: "Pipeline", icon: Workflow },
  { to: "/followups", label: "Follow-ups", icon: Repeat },
  { to: "/biblioteca", label: "Biblioteca", icon: BookOpen },
  { to: "/condicoes", label: "Condições", icon: BadgePercent },
  { to: "/analytics", label: "Indicadores", icon: BarChart3 },
  { to: "/automacao", label: "Automações", icon: ShieldCheck },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

function Brand({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  return (
    <Link
      to="/dashboard"
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-lg px-2 py-2 focus-visible:outline-2 focus-visible:outline-sidebar-primary"
      aria-label="Próximo Passo — Hoje"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="font-display block truncate text-[15px] font-extrabold tracking-tight text-sidebar-accent-foreground">
          {PRODUCT_NAME}
        </span>
        <span className="block text-[11px] text-sidebar-foreground/70">Operação comercial</span>
      </span>
    </Link>
  );
}

function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isActive = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const toolActive = TOOL_ITEMS.some((item) => isActive(item.to));
  const [showTools, setShowTools] = useState(false);
  const toolsOpen = showTools || toolActive;

  function renderItem(item: (typeof DAILY_ITEMS)[number] | (typeof TOOL_ITEMS)[number]) {
    const active = isActive(item.to);
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-sidebar-primary",
          active
            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
            : "font-medium text-sidebar-foreground/75 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground",
        )}
      >
        {active && (
          <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-sidebar-primary" />
        )}
        <item.icon
          className={cn("size-[18px] shrink-0", active && "text-sidebar-primary")}
          aria-hidden
        />
        {item.label}
      </Link>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground">
      <Brand onNavigate={onNavigate} />
      <nav aria-label="Menu principal" className="mt-7 space-y-5">
        <div>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
            Operação
          </p>
          <div className="space-y-1">{DAILY_ITEMS.map(renderItem)}</div>
        </div>
        <div className="border-t border-sidebar-border pt-3">
          <Button
            variant="ghost"
            type="button"
            aria-expanded={toolsOpen}
            aria-disabled={toolActive}
            onClick={() => !toolActive && setShowTools((open) => !open)}
            className="min-h-11 w-full justify-between px-3 text-sidebar-foreground/70 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring"
          >
            Mais recursos
            <ChevronDown
              className={cn("size-4 transition-transform", toolsOpen && "rotate-180")}
              aria-hidden
            />
          </Button>
          {toolsOpen && <div className="mt-1 space-y-1">{TOOL_ITEMS.map(renderItem)}</div>}
        </div>
      </nav>
      <p className="mt-auto px-3 pt-8 text-[11px] leading-relaxed text-sidebar-foreground/55">
        Cada negociação com um próximo passo claro.
      </p>
    </div>
  );
}

export function AppShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 lg:block">
        <NavContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-card px-4 py-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 lg:flex lg:min-h-12">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Abrir navegação"
                >
                  <Menu className="size-5" aria-hidden />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-72 gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground sm:max-w-72 [&>button]:text-sidebar-foreground"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Navegação principal</SheetTitle>
                  <SheetDescription>Acesse as áreas da operação comercial.</SheetDescription>
                </SheetHeader>
                <NavContent onNavigate={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>

            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-xl font-extrabold tracking-[-0.025em] sm:text-2xl">
                {title}
              </h1>
              {description ? (
                <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
                  {description}
                </p>
              ) : null}
            </div>

            {actions && (
              <div className="order-last col-span-full flex w-full flex-wrap gap-2 lg:order-none lg:col-auto lg:mr-2 lg:w-auto">
                {actions}
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1.5 lg:gap-2">
              <GlobalSearch />
              <Button
                variant="ghost"
                size="icon"
                onClick={handleSignOut}
                aria-label="Sair da conta"
                title="Sair da conta"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </header>

        <OperationBanner />
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7">{children}</main>
      </div>
    </div>
  );
}
