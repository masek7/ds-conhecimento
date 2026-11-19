import * as React from 'react';
import { useOptionalAuth } from '@/features/auth/context/auth-context';
import type { DocumentDetails, CommentAnchorData } from '@/features/documents/api/documents-api';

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

  // Modais e Drawers Globais
  isSpotlightOpen: boolean;
  setSpotlightOpen: (open: boolean) => void;
  openSpotlight: () => void;
  closeSpotlight: () => void;

  isNewDocOpen: boolean;
  setNewDocOpen: (open: boolean) => void;
  openNewDoc: () => void;
  closeNewDoc: () => void;

  isImportDocxOpen: boolean;
  setImportDocxOpen: (open: boolean) => void;
  openImportDocx: () => void;
  closeImportDocx: () => void;

  isVersionsDrawerOpen: boolean;
  setVersionsDrawerOpen: (open: boolean) => void;
  openVersionsDrawer: () => void;
  closeVersionsDrawer: () => void;

  isCommentsDrawerOpen: boolean;
  setCommentsDrawerOpen: (open: boolean) => void;
  openCommentsDrawer: () => void;
  closeCommentsDrawer: () => void;

  isPublishDialogOpen: boolean;
  setPublishDialogOpen: (open: boolean) => void;
  openPublishDialog: () => void;
  closePublishDialog: () => void;

  // Estado contextual do documento ativo (para sincronização entre Leitor/Editor e TopBar)
  activeDocument: DocumentDetails | null;
  setActiveDocument: (doc: DocumentDetails | null) => void;
  historicalSnapshotVersion: number | null;
  setHistoricalSnapshotVersion: (version: number | null) => void;
  pendingCommentAnchor: CommentAnchorData | null;
  setPendingCommentAnchor: (anchor: CommentAnchorData | null) => void;

  // Triggers de ações delegadas do Topbar para o Editor
  editorSaveDraftTrigger: number;
  triggerEditorSaveDraft: () => void;
  editorPublishTrigger: number;
  triggerEditorPublish: () => void;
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
  const auth = useOptionalAuth();
  const [isSidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [isMobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [catalogLayout, setCatalogLayoutState] = React.useState<CatalogLayoutMode>(
    readInitialCatalogLayout
  );
  const [customBreadcrumbs, setCustomBreadcrumbs] = React.useState<BreadcrumbItem[] | null>(
    null
  );

  // Modais e Drawers
  const [isSpotlightOpen, setSpotlightOpen] = React.useState(false);
  const [isNewDocOpen, setNewDocOpen] = React.useState(false);
  const [isImportDocxOpen, setImportDocxOpen] = React.useState(false);
  const [isVersionsDrawerOpen, setVersionsDrawerOpen] = React.useState(false);
  const [isCommentsDrawerOpen, setCommentsDrawerOpen] = React.useState(false);
  const [isPublishDialogOpen, setPublishDialogOpen] = React.useState(false);

  // Documento Ativo
  const [activeDocument, setActiveDocument] = React.useState<DocumentDetails | null>(null);
  const [historicalSnapshotVersion, setHistoricalSnapshotVersion] = React.useState<number | null>(null);
  const [pendingCommentAnchor, setPendingCommentAnchor] = React.useState<CommentAnchorData | null>(null);

  // Ações do Editor disparadas do TopBar
  const [editorSaveDraftTrigger, setEditorSaveDraftTrigger] = React.useState(0);
  const [editorPublishTrigger, setEditorPublishTrigger] = React.useState(0);

  const triggerEditorSaveDraft = React.useCallback(() => {
    setEditorSaveDraftTrigger((prev) => prev + 1);
  }, []);

  const triggerEditorPublish = React.useCallback(() => {
    setEditorPublishTrigger((prev) => prev + 1);
  }, []);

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

  const openSpotlight = React.useCallback(() => setSpotlightOpen(true), []);
  const closeSpotlight = React.useCallback(() => setSpotlightOpen(false), []);

  const openNewDoc = React.useCallback(() => setNewDocOpen(true), []);
  const closeNewDoc = React.useCallback(() => setNewDocOpen(false), []);

  const openImportDocx = React.useCallback(() => setImportDocxOpen(true), []);
  const closeImportDocx = React.useCallback(() => setImportDocxOpen(false), []);

  const openVersionsDrawer = React.useCallback(() => setVersionsDrawerOpen(true), []);
  const closeVersionsDrawer = React.useCallback(() => setVersionsDrawerOpen(false), []);

  const openCommentsDrawer = React.useCallback(() => setCommentsDrawerOpen(true), []);
  const closeCommentsDrawer = React.useCallback(() => setCommentsDrawerOpen(false), []);

  const openPublishDialog = React.useCallback(() => setPublishDialogOpen(true), []);
  const closePublishDialog = React.useCallback(() => setPublishDialogOpen(false), []);

  // Fecha Spotlight se a sessão for encerrada/expirada
  React.useEffect(() => {
    if (auth?.status === 'unauthenticated') {
      setSpotlightOpen(false);
    }
  }, [auth?.status]);

  // Atalho global de teclado: Ctrl+K ou Cmd+K abre a busca Spotlight apenas quando autenticado
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (auth?.status === 'unauthenticated' || window.location.pathname === '/login') {
          return;
        }
        event.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [auth?.status]);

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
      isSpotlightOpen,
      setSpotlightOpen,
      openSpotlight,
      closeSpotlight,
      isNewDocOpen,
      setNewDocOpen,
      openNewDoc,
      closeNewDoc,
      isImportDocxOpen,
      setImportDocxOpen,
      openImportDocx,
      closeImportDocx,
      isVersionsDrawerOpen,
      setVersionsDrawerOpen,
      openVersionsDrawer,
      closeVersionsDrawer,
      isCommentsDrawerOpen,
      setCommentsDrawerOpen,
      openCommentsDrawer,
      closeCommentsDrawer,
      isPublishDialogOpen,
      setPublishDialogOpen,
      openPublishDialog,
      closePublishDialog,
      activeDocument,
      setActiveDocument,
      historicalSnapshotVersion,
      setHistoricalSnapshotVersion,
      pendingCommentAnchor,
      setPendingCommentAnchor,
      editorSaveDraftTrigger,
      triggerEditorSaveDraft,
      editorPublishTrigger,
      triggerEditorPublish,
    }),
    [
      isSidebarCollapsed,
      toggleSidebarCollapsed,
      isMobileDrawerOpen,
      toggleMobileDrawer,
      catalogLayout,
      setCatalogLayout,
      customBreadcrumbs,
      isSpotlightOpen,
      openSpotlight,
      closeSpotlight,
      isNewDocOpen,
      openNewDoc,
      closeNewDoc,
      isImportDocxOpen,
      openImportDocx,
      closeImportDocx,
      isVersionsDrawerOpen,
      openVersionsDrawer,
      closeVersionsDrawer,
      isCommentsDrawerOpen,
      openCommentsDrawer,
      closeCommentsDrawer,
      isPublishDialogOpen,
      openPublishDialog,
      closePublishDialog,
      activeDocument,
      historicalSnapshotVersion,
      pendingCommentAnchor,
      editorSaveDraftTrigger,
      triggerEditorSaveDraft,
      editorPublishTrigger,
      triggerEditorPublish,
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
