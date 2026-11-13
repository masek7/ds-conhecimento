import { Outlet } from 'react-router';
import { Sidebar } from './sidebar';
import { TopBar } from './topbar';
import { SpotlightDialog } from '@/features/search/components/spotlight-dialog';
import { NewDocumentDialog } from '@/features/documents/components/new-document-dialog';
import { ImportDocxDialog } from '@/features/imports/components/import-docx-dialog';
import { VersionsDrawer } from '@/features/documents/components/versions-drawer';
import { CommentsDrawer } from '@/features/documents/components/comments-drawer';
import { PublishVersionDialog } from '@/features/documents/components/publish-version-dialog';

/**
 * Layout Shell Oficial do DS Conhecimento.
 * Estrutura composta por Sidebar responsiva, TopBar unificada com ações contextuais,
 * Canvas principal rolável, e Modais/Drawers globais totalmente integrados à API.
 */
export function AppShell() {
  return (
    <div className="flex h-full w-full overflow-hidden bg-surface text-ink">
      <Sidebar />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-surface">
        <TopBar />

        <main
          id="main-content-scroll"
          className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-surface"
        >
          <Outlet />
        </main>
      </div>

      {/* Modais e Drawers Funcionais Globais */}
      <SpotlightDialog />
      <NewDocumentDialog />
      <ImportDocxDialog />
      <VersionsDrawer />
      <CommentsDrawer />
      <PublishVersionDialog />
    </div>
  );
}
