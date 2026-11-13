import * as React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Eye, EyeOff, Lock, User, AlertCircle, ShieldCheck, Loader2, Sun, Moon } from 'lucide-react';
import { useAuth } from '@/features/auth/context/auth-context';
import { useTheme } from '@/features/theme/context/theme-context';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandSymbol } from '@/components/layout/brand-symbol';

interface LocationState {
  from?: string;
}

const DEMO_HOMOLOGATION_PROFILES = [
  {
    username: 'admin',
    label: 'Carlos Silva',
    role: 'Administrador Global',
  },
  {
    username: 'mariana.costa',
    label: 'Mariana Costa',
    role: 'Gestora de TI',
  },
  {
    username: 'lucas.mendes',
    label: 'Lucas Mendes',
    role: 'Editor de TI',
  },
  {
    username: 'renata.alves',
    label: 'Renata Alves',
    role: 'Revisora de TI',
  },
  {
    username: 'joao.santos',
    label: 'João Santos',
    role: 'Leitor Geral',
  },
];

export function LoginPage() {
  const { status, login, sessionExpiredMessage, clearSessionExpiredMessage } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;
  const redirectTarget =
    state?.from && state.from !== '/login' ? state.from : '/';

  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Em builds de produção, perfis de demonstração ficam ocultos por padrão
  // a menos que VITE_ENABLE_DEMO_PROFILES=true seja definido explicitamente.
  const showHomologationHelper =
    import.meta.env.PROD
      ? import.meta.env.VITE_ENABLE_DEMO_PROFILES === 'true'
      : import.meta.env.VITE_DISABLE_DEMO_PROFILES !== 'true';

  if (status === 'authenticated') {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearSessionExpiredMessage();

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setErrorMessage('Informe seu usuário corporativo (ou e-mail) e sua senha.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await login({ username: trimmedUsername, password });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.detail);
      } else {
        setErrorMessage(
          'Não foi possível autenticar no servidor. Verifique sua conexão e tente novamente.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectDemoProfile = (demoUsername: string) => {
    clearSessionExpiredMessage();
    setErrorMessage(null);
    setUsername(demoUsername);
    setPassword('Demo1234!');
  };

  const activeAlertMessage = errorMessage || sessionExpiredMessage;

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto bg-surface-secondary px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={isDark ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
          data-testid="login-theme-toggle"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border-default bg-surface text-ink-secondary shadow-xs transition-colors hover:bg-surface-tertiary hover:text-ink"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center">
        {/* Card Institucional de Autenticação */}
        <div className="rounded-2xl border border-border-default bg-surface p-6 shadow-sm sm:p-8">
          {/* Identidade Visual Oficial DS Conhecimento */}
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <BrandSymbol size={38} />
              <h1 className="font-display text-xl font-medium leading-tight text-ink">
                <span className="font-extrabold">DS</span> Conhecimento
              </h1>
            </div>
          </div>

          {/* Alerta de Erro de Credenciais ou Expiração de Sessão */}
          {activeAlertMessage ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-danger-bg px-3.5 py-3 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed font-medium">{activeAlertMessage}</span>
            </div>
          ) : null}

          {/* Formulário de Autenticação */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Usuário ou e-mail corporativo
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  disabled={isSubmitting}
                  placeholder="ex: carlos.silva ou @empresa.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  placeholder="Digite sua senha corporativa"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10 pl-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="mt-2 h-10 w-full text-sm font-semibold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Autenticando sessão...</span>
                </>
              ) : (
                <span>Entrar</span>
              )}
            </Button>
          </form>

          {/* Atalhos de Homologação (Isolados para Ambiente de Desenvolvimento) */}
          {showHomologationHelper ? (
            <div
              data-testid="dev-homologation-profiles"
              className="mt-6 border-t border-border-subtle pt-4"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink-secondary">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-ink-muted" />
                  <span>Perfis de Homologação RBAC (Dev)</span>
                </span>
                <span className="font-mono text-[10px] text-ink-muted">Demo1234!</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {DEMO_HOMOLOGATION_PROFILES.map((profile) => (
                  <button
                    key={profile.username}
                    type="button"
                    onClick={() => handleSelectDemoProfile(profile.username)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border-default bg-surface-secondary px-2 py-1 text-[11px] text-ink transition-colors hover:border-border-strong hover:bg-surface-tertiary"
                  >
                    <span className="font-semibold">{profile.username}</span>
                    <span className="text-[10px] text-ink-secondary">
                      ({profile.role})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Rodapé Institucional */}
      <footer className="mt-6 text-center text-xs text-ink-secondary">
        DS Conhecimento • Plataforma de Documentação Normativa &amp; Procedimentos Operacionais Padrão
      </footer>
    </div>
  );
}
