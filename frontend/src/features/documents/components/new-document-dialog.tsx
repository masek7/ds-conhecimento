import * as React from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, X, Sparkles } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { useDepartmentsQuery, useCategoriesQuery } from '@/features/departments/api/departments-api';
import { createDocumentApi } from '@/features/documents/api/documents-api';
import { getApiErrorMessage } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function NewDocumentDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isNewDocOpen, closeNewDoc } = useShell();

  const { data: departments } = useDepartmentsQuery();
  const [selectedDeptId, setSelectedDeptId] = React.useState('');
  const [selectedDeptSlug, setSelectedDeptSlug] = React.useState('');

  const { data: categories } = useCategoriesQuery(selectedDeptSlug || undefined);

  const [title, setTitle] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [isSlugManual, setIsSlugManual] = React.useState(false);
  const [categoryId, setCategoryId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [tags, setTags] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Valida e sincroniza o departamento selecionado contra a lista acessível atual
  React.useEffect(() => {
    if (!isNewDocOpen || !departments) return;
    const validDept = departments.find((d) => d.id === selectedDeptId);
    if (!validDept) {
      const first = departments[0];
      setSelectedDeptId(first?.id ?? '');
      setSelectedDeptSlug(first?.slug ?? '');
      setCategoryId('');
    } else if (validDept.slug !== selectedDeptSlug) {
      setSelectedDeptSlug(validDept.slug);
    }
  }, [isNewDocOpen, departments, selectedDeptId, selectedDeptSlug]);

  // Reseta estado ao abrir e adiciona fechamento por Escape
  React.useEffect(() => {
    if (!isNewDocOpen) return;
    setTitle('');
    setSlug('');
    setIsSlugManual(false);
    setCategoryId('');
    setDescription('');
    setTags('');
    setErrorMsg(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeNewDoc();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewDocOpen, closeNewDoc]);

  const handleDeptChange = (deptId: string) => {
    setSelectedDeptId(deptId);
    const found = departments?.find((d) => d.id === deptId);
    setSelectedDeptSlug(found?.slug ?? '');
    setCategoryId('');
  };

  // Sugestão de código/slug ao digitar título (respeitando edição manual)
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isSlugManual) {
      const prefix = val.toUpperCase().includes('MANUAL') ? 'MAN' : 'POP';
      const deptCode = selectedDeptSlug ? selectedDeptSlug.toUpperCase().slice(0, 3) : 'CORP';
      const clean = val
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 30);
      setSlug(`${prefix}-${deptCode}-${clean || '001'}`.replace(/-+$/, ''));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !slug.trim() || !selectedDeptId) {
      setErrorMsg('Preencha título, código/slug e selecione um departamento.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const initialMarkdown = `# ${title.trim()}\n\n> **Status:** Rascunho Inicial  \n> **Departamento:** ${departments?.find((d) => d.id === selectedDeptId)?.name || 'Geral'}\n\n## 1. Objetivo\nDescreva a finalidade e o escopo deste procedimento operacional padrão...\n\n## 2. Aplicação e Alçadas\nDefina os setores e profissionais envolvidos...\n\n## 3. Instruções Passo a Passo\n1. Primeiro passo da execução operacional.\n2. Segundo passo e conferências necessárias.\n`;

    try {
      const tagsArray = tags
        ? tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : [];

      const created = await createDocumentApi({
        title: title.trim(),
        slug: slug.trim(),
        department_id: selectedDeptId,
        category_id: categoryId || null,
        description: description.trim() || undefined,
        tags: tagsArray,
        content_markdown: initialMarkdown,
      });

      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });

      closeNewDoc();
      navigate(`/documents/${created.dept_slug}/${created.slug}/edit`);
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao criar procedimento.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isNewDocOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Criar Novo Procedimento"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeNewDoc();
      }}
    >
      <div className="flex w-full max-w-lg flex-col overflow-visible rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-brand-fg">
              <Plus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Novo Procedimento / Manual</h2>
              <p className="text-xs text-ink-secondary">
                Inicie um novo documento normativo na base oficial Di-Santinni
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={closeNewDoc}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {errorMsg ? (
            <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium">
              {errorMsg}
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Título do Procedimento *
            </label>
            <Input
              type="text"
              required
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Ex: Manual de Fechamento Fiscal Mensal"
              className="w-full text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Código / Slug Normativo *
              </label>
              <Input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setIsSlugManual(true);
                  setSlug(e.target.value);
                }}
                placeholder="Ex: POP-TI-005"
                className="w-full font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Departamento *
              </label>
              <Select
                value={selectedDeptId}
                onChange={handleDeptChange}
                options={
                  departments?.map((d) => ({
                    value: d.id,
                    label: d.name,
                  })) ?? []
                }
                className="w-full text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Sistema / Categoria (Opcional)
            </label>
            <Select
              value={categoryId}
              onChange={setCategoryId}
              placeholder="Selecione um sistema ou categoria..."
              options={
                categories?.map((c) => ({
                  value: c.id,
                  label: c.name,
                })) ?? []
              }
              className="w-full text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Descrição Sumária (Opcional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Breve resumo da finalidade deste procedimento..."
              className="w-full rounded-md border border-border-default bg-surface p-2 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Palavras-chave / Tags (separadas por vírgula)
            </label>
            <Input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="fechamento, estoque, sap, auditoria"
              className="w-full text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-default pt-4">
            <Button type="button" variant="outline" size="sm" onClick={closeNewDoc}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting}
              className="gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Criando Rascunho...' : 'Criar e Abrir no Editor'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
