import * as React from 'react';

export type CatalogLayoutMode = 'slite' | 'linear';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface ShellContextValue {
  isSidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  isMobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  toggleMobileDrawer: () => void;
  catalogLayout: CatalogLayoutMode;
  setCatalogLayout: (mode: CatalogLayoutMode) => void;
  customBreadcrumbs: BreadcrumbItem[] | null;
  setCustomBreadcrumbs: (items: BreadcrumbItem[] | null) => void;
}

const CATALOG_LAYOUT_STORAGE_KEY = 'ds_catalog_layout';

const ShellContext = React.createContext<ShellContextValue | undefined>(undefined);

function readInitialCatalogLayout(): CatalogLayoutMode {
  try {
    const saved = window.localStorage.getItem(CATALOG_LAYOUT_STORAGE_KEY);
    if (saved === 'linear' || saved === 'slite') {
      return saved;
    }
  } catch {
    // fallback seguro
  }
  return 'slite';
}

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [isSidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [isMobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [catalogLayout, setCatalogLayoutState] = React.useState<CatalogLayoutMode>(
    readInitialCatalogLayout
  );
  const [customBreadcrumbs, setCustomBreadcrumbs] = React.useState<BreadcrumbItem[] | null>(
    null
  );

  const setCatalogLayout = React.useCallback((mode: CatalogLayoutMode) => {
    setCatalogLayoutState(mode);
    try {
      window.localStorage.setItem(CATALOG_LAYOUT_STORAGE_KEY, mode);
    } catch {
      // ignora falha de escrita em modo privado
    }
  }, []);

  const toggleSidebarCollapsed = React.useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const toggleMobileDrawer = React.useCallback(() => {
    setMobileDrawerOpen((prev) => !prev);
  }, []);

  const value = React.useMemo<ShellContextValue>(
    () => ({
      isSidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
      isMobileDrawerOpen,
      setMobileDrawerOpen,
      toggleMobileDrawer,
      catalogLayout,
      setCatalogLayout,
      customBreadcrumbs,
      setCustomBreadcrumbs,
    }),
    [
      isSidebarCollapsed,
      toggleSidebarCollapsed,
      isMobileDrawerOpen,
      toggleMobileDrawer,
      catalogLayout,
      setCatalogLayout,
      customBreadcrumbs,
    ]
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellContextValue {
  const ctx = React.useContext(ShellContext);
  if (!ctx) {
    throw new Error('useShell deve ser utilizado dentro de um ShellProvider.');
  }
  return ctx;
}
