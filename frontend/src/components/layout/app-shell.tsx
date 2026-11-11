import { Outlet } from 'react-router';
import { Sidebar } from './sidebar';
import { TopBar } from './topbar';

/**
 * Layout Shell Oficial do DS Conhecimento (Etapa 2A).
 * Estrutura composta por Sidebar responsiva (260px no desktop / Drawer em <1024px),
 * TopBar unificada (52px com Breadcrumbs e ações contextuais) e Canvas principal rolável.
 */
export function AppShell() {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-ink">
      <Sidebar />

      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden bg-white">
        <TopBar />

        <main
          id="main-content-scroll"
          className="flex-1 overflow-x-hidden overflow-y-auto bg-white"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
