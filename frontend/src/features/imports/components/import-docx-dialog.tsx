import * as React from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { FileUp, X, Upload, FileText, CheckCircle2 } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { useDepartmentsQuery, useCategoriesQuery } from '@/features/departments/api/departments-api';
import {
  uploadDocxApi,
  confirmDocxApi,
  type DocxUploadResponse,
} from '@/features/imports/api/imports-api';
import { getApiErrorMessage } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function ImportDocxDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isImportDocxOpen, closeImportDocx } = useShell();

  const { data: departments } = useDepartmentsQuery();
  const [selectedDeptId, setSelectedDeptId] = React.useState('');
  const [selectedDeptSlug, setSelectedDeptSlug] = React.useState('');
  const { data: categories } = useCategoriesQuery(selectedDeptSlug || undefined);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadResult, setUploadResult] = React.useState<DocxUploadResponse | null>(null);
  const [targetTitle, setTargetTitle] = React.useState('');
  const [targetSlug, setTargetSlug] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');

  const [isUploading, setIsUploading] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Inicializa departamento
  React.useEffect(() => {
    if (isImportDocxOpen && departments && departments.length > 0 && !selectedDeptId) {
      const first = departments[0];
      setSelectedDeptId(first.id);
      setSelectedDeptSlug(first.slug);
    }
  }, [isImportDocxOpen, departments, selectedDeptId]);

  // Reseta ao abrir e fecha com Escape
  React.useEffect(() => {
    if (!isImportDocxOpen) return;
    setSelectedFile(null);
    setUploadResult(null);
    setTargetTitle('');
    setTargetSlug('');
    setCategoryId('');
    setErrorMsg(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeImportDocx();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isImportDocxOpen, closeImportDocx]);

  const handleDeptChange = (deptId: string) => {
    setSelectedDeptId(deptId);
    const found = departments?.find((d) => d.id === deptId);
    setSelectedDeptSlug(found?.slug ?? '');
    setCategoryId('');
  };

  const handleFileChange = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setErrorMsg('Apenas arquivos no formato Microsoft Word (.docx) são aceitos.');
      return;
    }

    setSelectedFile(file);
    setIsUploading(true);
    setErrorMsg(null);

    try {
      const res = await uploadDocxApi(file);
      setUploadResult(res);
      setTargetTitle(res.suggested_title || file.name.replace(/\.docx$/i, ''));
      setTargetSlug(res.suggested_slug || 'POP-DOCX-001');
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao processar arquivo DOCX.'));
      setSelectedFile(null);
    } finally {
      setIsUploading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadResult || !selectedDeptId || !targetSlug.trim() || !targetTitle.trim()) {
      setErrorMsg('Preencha os campos obrigatórios para confirmar a importação.');
      return;
    }

    setIsConfirming(true);
    setErrorMsg(null);

    try {
      const created = await confirmDocxApi({
        file_token: uploadResult.file_token,
        title: targetTitle.trim(),
        slug: targetSlug.trim(),
        department_id: selectedDeptId,
        category_id: categoryId || null,
        content_markdown: uploadResult.markdown ?? '',
      });

      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });

      closeImportDocx();
      navigate(`/documents/${created.department_slug}/${created.slug}/edit`);
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao confirmar importação.'));
    } finally {
      setIsConfirming(false);
    }
  };

  if (!isImportDocxOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importar Procedimento via DOCX"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeImportDocx();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-tertiary text-ink">
              <FileUp className="h-4 w-4 text-ink-secondary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Importar Procedimento via DOCX</h2>
              <p className="text-xs text-ink-secondary">
                Conversão automatizada com preservação semântica e revisão humana
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={closeImportDocx}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4 overflow-y-auto px-6 py-5">
          {errorMsg ? (
            <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium">
              {errorMsg}
            </div>
          ) : null}

          {/* Área de Seleção de Arquivo */}
          {!uploadResult ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.[0]) {
                  void handleFileChange(e.dataTransfer.files[0]);
                }
              }}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-default bg-surface-secondary/50 p-8 text-center transition-colors hover:border-brand"
            >
              <Upload className="h-10 w-10 text-ink-muted" />
              <p className="mt-3 text-xs font-semibold text-ink">
                Arraste seu arquivo Word (.docx) aqui ou clique para selecionar
              </p>
              <p className="mt-1 text-[11px] text-ink-secondary">
                Suporte a tabelas, imagens, listas, títulos e formatação normativa (máx. 50 MB)
              </p>
              <label className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover">
                <span>{isUploading ? 'Processando Documento...' : 'Selecionar Arquivo DOCX'}</span>
                <input
                  type="file"
                  accept=".docx"
                  disabled={isUploading}
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      void handleFileChange(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-success-bg p-3 text-xs text-ink dark:border-emerald-500/30">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  <span>
                    Arquivo <strong>{selectedFile?.name}</strong> processado ({uploadResult.extracted_images?.length ?? 0} imagens extraídas).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadResult(null);
                    setSelectedFile(null);
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-success hover:underline"
                >
                  Trocar Arquivo
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Título do Procedimento Extraído *
                </label>
                <Input
                  type="text"
                  required
                  value={targetTitle}
                  onChange={(e) => setTargetTitle(e.target.value)}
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
                    value={targetSlug}
                    onChange={(e) => setTargetSlug(e.target.value)}
                    className="w-full font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">
                    Departamento de Destino *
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
                  Prévia do Conteúdo Markdown
                </label>
                <pre className="min-h-20 max-h-40 overflow-y-auto rounded-lg border border-border-default bg-surface-secondary/50 p-2.5 font-mono text-[11px] text-ink-secondary whitespace-pre-wrap">
                  {uploadResult.markdown?.trim()
                    ? uploadResult.markdown
                    : '(Nenhum conteúdo textual convertido para Markdown.)'}
                </pre>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border-default pt-4">
            <Button type="button" variant="outline" size="sm" onClick={closeImportDocx}>
              Cancelar
            </Button>
            {uploadResult ? (
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isConfirming}
                className="gap-1.5"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{isConfirming ? 'Importando...' : 'Criar Rascunho para Revisão'}</span>
              </Button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
