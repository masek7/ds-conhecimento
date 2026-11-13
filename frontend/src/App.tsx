import { BrowserRouter } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/app/query-client';
import { AppRoutes } from '@/app/router';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AppErrorBoundary } from '@/components/layout/error-boundary';
import { ThemeProvider } from '@/features/theme/context/theme-context';
import { ToastProvider, ToastViewport } from '@/components/ui/toast';

export function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <ShellProvider>
                <BrowserRouter>
                  <AppRoutes />
                </BrowserRouter>
                <ToastViewport />
              </ShellProvider>
            </AuthProvider>
          </QueryClientProvider>
        </ToastProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
