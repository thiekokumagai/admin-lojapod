import {
  LayoutDashboard,
  Package,
  Boxes,
  FolderTree,
  SlidersHorizontal,
  Ticket,
  ShoppingBag,
  Landmark,
  Settings,
  Receipt,
  Users,
  MapPin,
  Bike,
  Link as LinkIcon,
  Store as StoreIcon,
  WalletCards,
  CreditCard,
  Layers,
  BellRing,
  Award,
  Share2,
  ListPlus,
  UserCog,
  ShoppingCart,
  BarChart3,
  AppWindow,
  ClipboardCheck,
} from "lucide-react";

export const superAdminNavItems = [
  {
    title: "Dashboard Super Admin",
    url: "/super-admin/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Lojas Cadastradas",
    url: "/super-admin/lojas",
    icon: StoreIcon,
  },
  {
    title: "Assinaturas",
    url: "/super-admin/assinaturas",
    icon: WalletCards,
  },
  {
    title: "Transações",
    url: "/super-admin/transacoes",
    icon: Receipt,
  },
  {
    title: "Planos de Cobrança",
    url: "/super-admin/planos",
    icon: Layers,
  },
];

export const dashboardNavItem = {
  title: "Dashboard",
  url: "/",
  icon: LayoutDashboard,
};

export const reportsNavItem = {
  title: "Relatórios",
  url: "/relatorios",
  icon: BarChart3,
};

export const marketingLinkItem = {
  title: "Página de Links",
  url: "/marketing/links",
  icon: LinkIcon,
};

export const navSections = [
  {
    label: "Catálogo",
    items: [
      { title: "Produtos", url: "/produtos", icon: Package },
      { title: "Montagem / Etapas", url: "/composicoes", icon: Layers },
      { title: "Combos", url: "/combos", icon: Boxes },
      { title: "Peça também", url: "/sugestoes", icon: ListPlus },
      { title: "Avise-me quando chegar", url: "/avise-me", icon: BellRing },
      { title: "Categorias", url: "/categorias", icon: FolderTree },
      { title: "Variações", url: "/variacoes", icon: SlidersHorizontal },
      { title: "Cupons", url: "/cupons", icon: Ticket },
    ],
  },
  {
    label: "Vendas",
    items: [
      { title: "Pedidos", url: "/pedidos", icon: ShoppingBag },
      { title: "Cartão Fidelidade", url: "/fidelidade", icon: Award },
      { title: "Indique e Ganhe", url: "/indicacoes", icon: Share2 },
      { title: "Carrinhos abandonados", url: "/carrinhos-abandonados", icon: ShoppingCart },
      { title: "Mapa de Entregas", url: "/mapa-entregas", icon: MapPin },
      { title: "Motoboys", url: "/motoboys", icon: Bike },
      { title: "Clientes", url: "/clientes", icon: Users },
    ],
  },
  {
    label: "Financeiro",
    items: [
      { title: "Caixa Atual", url: "/financeiro/atual", icon: Landmark },
      { title: "Contas Fixas", url: "/financeiro/custos-fixos", icon: Receipt },
      { title: "Módulo de Investimento", url: "/investimentos", icon: Landmark },
      { title: "Histórico de Caixas", url: "/caixa", icon: FolderTree },
      { title: "Minha assinatura", url: "/minha-assinatura", icon: CreditCard },
    ],
  },
  {
    label: "Configuração",
    items: [
      { title: "Configurações", url: "/configuracoes", icon: Settings },
      { title: "Apps", url: "/apps", icon: AppWindow },
      { title: "Usuários", url: "/usuarios", icon: UserCog },
    ],
  },
];
