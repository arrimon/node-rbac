export const APP_CONFIG = {
  name: process.env.NEXT_PUBLIC_APP_NAME || 'RBAC Starter',
  projectKey: (process.env.NEXT_PUBLIC_PROJECT_KEY || 'inventory').toLowerCase(),
  primaryColor: process.env.NEXT_PUBLIC_PRIMARY_COLOR || '#7c3aed',
  accentColor: process.env.NEXT_PUBLIC_ACCENT_COLOR || '#06b6d4',
  cookies: {
    token: 'token',
    projectKey: 'project_key',
  },
  storageKeys: {
    sidebarCollapsed: 'rbac_sidebar_collapsed',
  },
};

export const MENU_ICON_OPTIONS = [
  'Sparkles',
  'Home',
  'LayoutDashboard',
  'Package',
  'ShoppingCart',
  'Boxes',
  'Settings',
  'Users',
  'UserCog',
  'Shield',
  'KeyRound',
  'ListTree',
  'ToggleRight',
  'FolderKanban',
  'ScrollText',
  'FileText',
  'BarChart3',
  'Database',
  'Bell',
  'Layers',
  'Lock',
  'Circle',
];
