import { useEffect, useState, type ComponentType, type MouseEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Globe,
  LayoutGrid,
  Megaphone,
  Palette,
  Sparkles,
  Store,
  Truck,
} from "lucide-react";
import { DeliverySettingsForm } from "@/components/settings/DeliverySettingsForm";
import { PaymentSettingsForm } from "@/components/settings/PaymentSettingsForm";
import { PaymentGatewaysSettingsForm } from "@/components/settings/PaymentGatewaysSettingsForm";
import { MercadoPagoSettingsForm } from "@/components/settings/MercadoPagoSettingsForm";
import { StoreInfoSettingsForm } from "@/components/settings/StoreInfoSettingsForm";
import { AppearanceSettingsForm } from "@/components/settings/AppearanceSettingsForm";
import { CatalogSettingsForm } from "@/components/settings/CatalogSettingsForm";
import { MarketingSettingsForm } from "@/components/settings/MarketingSettingsForm";
import { SeasonalThemeSettingsForm } from "@/components/settings/SeasonalThemeSettingsForm";
import { PaymentRulesSettingsForm } from "@/components/settings/PaymentRulesSettingsForm";
import { BusinessHoursSettingsForm } from "@/components/settings/BusinessHoursSettingsForm";
import { UberDirectSettingsForm } from "@/components/settings/UberDirectSettingsForm";
import {
  LEAVE_WITH_UNSAVED_MESSAGE,
  UnsavedChangesProvider,
  useLeaveGuard,
  useUnsavedChanges,
} from "@/components/settings/UnsavedChanges";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import DomainPage from "@/pages/DomainPage";
import { isStaff } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/page";

type SettingsSectionId =
  | "loja"
  | "aparencia"
  | "tema-sazonal"
  | "catalogo"
  | "pagamentos"
  | "entrega"
  | "horarios"
  | "marketing"
  | "dominio";

type SettingsSection = {
  id: SettingsSectionId;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
};

const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "loja", title: "Loja", description: "Nome, contato, endereço da loja na internet e segmento.", icon: Store },
  { id: "aparencia", title: "Aparência", description: "Tema, cores, logos e banners.", icon: Palette },
  {
    id: "tema-sazonal",
    title: "Tema sazonal",
    description: "Decoração de datas especiais na loja, como Natal.",
    icon: Sparkles,
  },
  {
    id: "catalogo",
    title: "Catálogo",
    description: "Ordem dos produtos, estoque, filtros, +18 e política de trocas.",
    icon: LayoutGrid,
  },
  {
    id: "pagamentos",
    title: "Pagamentos",
    description: "Formas de pagamento, taxas e descontos e pagamento online.",
    icon: CreditCard,
  },
  { id: "entrega", title: "Entrega", description: "Frete, endereços da loja, prazo e Uber Direct.", icon: Truck },
  { id: "horarios", title: "Horários", description: "Dias e horários de funcionamento da loja.", icon: Clock },
  { id: "marketing", title: "Marketing", description: "Pixel da Meta e API de Conversões.", icon: Megaphone },
  { id: "dominio", title: "Domínio", description: "Use um endereço próprio, como www.sualoja.com.br.", icon: Globe },
];

const DEFAULT_SECTION: SettingsSectionId = "loja";

function parseSection(value: string | null): SettingsSectionId | null {
  return SETTINGS_SECTIONS.some((s) => s.id === value) ? (value as SettingsSectionId) : null;
}

function settingsSectionHref(id: SettingsSectionId | null) {
  return id ? `/configuracoes?secao=${id}` : "/configuracoes";
}

function SectionContent({ id, isStaffUser }: { id: SettingsSectionId; isStaffUser: boolean }) {
  switch (id) {
    case "loja":
      return <StoreInfoSettingsForm />;
    case "aparencia":
      return <AppearanceSettingsForm />;
    case "tema-sazonal":
      return <SeasonalThemeSettingsForm />;
    case "catalogo":
      return <CatalogSettingsForm />;
    case "pagamentos":
      return (
        <>
          {!isStaffUser && <PaymentGatewaysSettingsForm />}
          {!isStaffUser && <MercadoPagoSettingsForm />}
          <PaymentSettingsForm />
          <PaymentRulesSettingsForm />
        </>
      );
    case "entrega":
      return (
        <>
          <DeliverySettingsForm />
          <UberDirectSettingsForm />
        </>
      );
    case "horarios":
      return <BusinessHoursSettingsForm />;
    case "marketing":
      return <MarketingSettingsForm />;
    case "dominio":
      return <DomainPage />;
  }
}

function SettingsPageContent() {
  const isStaffUser = isStaff();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const unsaved = useUnsavedChanges();
  const hasUnsavedChanges = !!unsaved?.hasUnsavedChanges;
  const [pendingTarget, setPendingTarget] = useState<SettingsSectionId | "lista" | null>(null);

  const { confirm, confirmDialog } = useConfirm();
  useLeaveGuard(hasUnsavedChanges, confirm);

  const requested = parseSection(searchParams.get("secao"));
  // Sem ?secao (link antigo /configuracoes): no computador abre "Loja"; no celular mostra a lista.
  const active = requested ?? DEFAULT_SECTION;
  const activeSection = SETTINGS_SECTIONS.find((s) => s.id === active)!;
  const ActiveIcon = activeSection.icon;

  useEffect(() => {
    const main = document.querySelector("main");
    if (main && typeof main.scrollTo === "function") main.scrollTo({ top: 0 });
  }, [active, requested]);

  const goTo = (target: SettingsSectionId | "lista") => {
    navigate(settingsSectionHref(target === "lista" ? null : target));
  };

  const handleNavClick = (event: MouseEvent<HTMLAnchorElement>, target: SettingsSectionId | "lista") => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    // A seção aberta continua montada (ex.: "Loja" sem ?secao -> ?secao=loja): nada se perde, não pergunta.
    const nextActive = target === "lista" ? DEFAULT_SECTION : target;
    if (nextActive === active) return;
    if (hasUnsavedChanges) {
      event.preventDefault();
      setPendingTarget(target);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Configurações da Loja</h1>
        <p className="text-sm text-muted-foreground">Escolha um assunto para ver e alterar as configurações.</p>
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <nav
          aria-label="Seções das configurações"
          className={cn(
            "md:sticky md:top-0 md:w-56 md:shrink-0",
            requested ? "hidden md:block" : "block",
          )}
        >
          <ul className="overflow-hidden rounded-xl border bg-card md:border-0 md:bg-transparent md:space-y-1 divide-y md:divide-y-0">
            {SETTINGS_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = section.id === active;
              return (
                <li key={section.id}>
                  <Link
                    to={settingsSectionHref(section.id)}
                    data-settings-section={section.id}
                    aria-current={isActive ? "page" : undefined}
                    onClick={(e) => handleNavClick(e, section.id)}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 text-sm transition-colors md:rounded-lg md:px-3 md:py-2",
                      "hover:bg-muted",
                      isActive && "md:bg-primary/10 md:font-semibold md:text-primary",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-foreground md:text-inherit">{section.title}</span>
                      <span className="block truncate text-xs text-muted-foreground md:hidden">
                        {section.description}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground md:hidden" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <section
          aria-labelledby="settings-section-title"
          className={cn("min-w-0 flex-1 space-y-4", requested ? "block" : "hidden md:block")}
        >
          <Link
            to={settingsSectionHref(null)}
            data-settings-section=""
            onClick={(e) => handleNavClick(e, "lista")}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary md:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
            Configurações
          </Link>

          <header className="space-y-1">
            <h2 id="settings-section-title" className="flex items-center gap-2 text-lg font-semibold">
              <ActiveIcon className="h-5 w-5 text-primary" />
              {activeSection.title}
            </h2>
            <p className="text-sm text-muted-foreground">{activeSection.description}</p>
          </header>

          <SectionContent key={active} id={active} isStaffUser={isStaffUser} />
        </section>
      </div>

      <AlertDialog
        open={pendingTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alterações não salvas</AlertDialogTitle>
            <AlertDialogDescription>{LEAVE_WITH_UNSAVED_MESSAGE}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = pendingTarget;
                setPendingTarget(null);
                if (target) goTo(target);
              }}
            >
              Sair sem salvar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {confirmDialog}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <UnsavedChangesProvider>
      <SettingsPageContent />
    </UnsavedChangesProvider>
  );
}
