import * as React from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { useShell, type BreadcrumbItem } from '@/features/shell/context/shell-context';
import { cn } from '@/lib/utils';

const DEPARTMENT_LABELS: Record<string, string> = {
  ti: 'Tecnologia da Informação',
  rh: 'Recursos Humanos',
  financeiro: 'Financeiro & Controladoria',
  operacoes: 'Operações & Logística',
};

const CATEGORY_LABELS: Record<string, string> = {
  'erp-corporativo': 'ERP Corporativo (SAP / Protheus)',
  'crm-vendas': 'CRM & Gestão Comercial',
  'portal-colaborador': 'Portal do Colaborador & Ponto',
  'seguranca-informacao': 'Segurança da Informação',
  onboarding: 'Integração & Treinamento',
  beneficios: 'Benefícios & Jornada',
  'prestacao-contas': 'Prestação de Contas & Reembolsos',
  'politicas-corporativas': 'Políticas Corporativas Gerais',
};

function formatSlugLabel(
  slug: string | undefined,
  dictionary: Record<string, string>
): string {
  if (!slug) return '';
  if (dictionary[slug]) return dictionary[slug];
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function deriveBreadcrumbsFromRoute(
  pathname: string,
  params: Readonly<Record<string, string | undefined>>
): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [{ label: 'Acervo Corporativo', href: '/' }];

  if (pathname === '/' || pathname === '') {
    return [{ label: 'Acervo Corporativo' }];
  }

  if (pathname.startsWith('/departments/')) {
    const deptSlug = params.deptSlug;
    const catSlug = params.catSlug;
    const deptLabel = formatSlugLabel(deptSlug, DEPARTMENT_LABELS);

    if (catSlug && deptSlug) {
      items.push({
        label: deptLabel,
        href: `/departments/${deptSlug}`,
      });
      items.push({
        label: formatSlugLabel(catSlug, CATEGORY_LABELS),
      });
    } else if (deptSlug) {
      items.push({ label: deptLabel });
    }
    return items;
  }

  if (pathname.startsWith('/documents/')) {
    const deptSlug = params.deptSlug;
    const docSlug = params.docSlug;
    const docId = params.docId;
    const isEditing = pathname.endsWith('/edit');

    if (deptSlug && docSlug) {
      items.push({
        label: formatSlugLabel(deptSlug, DEPARTMENT_LABELS),
        href: `/departments/${deptSlug}`,
      });
      if (isEditing) {
        items.push({
          label: docSlug,
          href: `/documents/${deptSlug}/${docSlug}`,
        });
        items.push({ label: 'Editando Procedimento' });
      } else {
        items.push({ label: docSlug });
      }
      return items;
    }

    const fallbackId = docId ?? 'Documento';
    if (isEditing) {
      items.push({
        label: `Manual ${fallbackId}`,
        href: docId ? `/documents/${docId}` : undefined,
      });
      items.push({ label: 'Editando Procedimento' });
    } else {
      items.push({ label: `Manual ${fallbackId}` });
    }
    return items;
  }

  if (pathname.startsWith('/governance')) {
    items.push({ label: 'Governança & Auditoria' });
    return items;
  }

  items.push({ label: 'Página Não Encontrada' });
  return items;
}

export function Breadcrumbs({ className }: { className?: string }) {
  const location = useLocation();
  const params = useParams();
  const { customBreadcrumbs } = useShell();

  const items = React.useMemo(() => {
    if (customBreadcrumbs && customBreadcrumbs.length > 0) {
      return customBreadcrumbs;
    }
    return deriveBreadcrumbsFromRoute(location.pathname, params);
  }, [customBreadcrumbs, location.pathname, params]);

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('flex min-w-0 items-center text-[13px]', className)}
    >
      <ol className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li
              key={`${item.label}-${idx}`}
              className={cn(
                'flex items-center gap-1.5',
                isLast ? 'min-w-0 flex-1' : 'shrink-0'
              )}
            >
              {idx > 0 ? (
                <ChevronRight
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
              ) : null}

              {item.href && !isLast ? (
                <Link
                  to={item.href}
                  title={item.label}
                  className="max-w-[100px] truncate text-ink-secondary transition-colors hover:text-ink sm:max-w-[160px] lg:max-w-[220px] xl:max-w-[280px]"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  title={item.label}
                  className={cn(
                    'truncate',
                    isLast
                      ? 'block min-w-0 font-semibold text-ink'
                      : 'max-w-[120px] text-ink-secondary sm:max-w-[180px] lg:max-w-[240px]'
                  )}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
