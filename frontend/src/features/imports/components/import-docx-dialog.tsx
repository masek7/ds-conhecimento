import * as React from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { FileUp, X, Upload, FileText, CheckCircle2, FolderArchive, AlertTriangle, ExternalLink } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { useDepartmentsQuery, useCategoriesQuery } from '@/features/departments/api/departments-api';
import {
  uploadDocxApi,
  confirmDocxApi,
  uploadDocxBatchApi,
  type DocxUploadResponse,
  type DocxBatchResponse,
} from '@/features/imports/api/imports-api';
import { getApiErrorMessage } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function ImportDocxDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { isImportDocxOpen, closeImportDocx } = useShell();

  const [importMode, setImportMode] = React.useState<'single' | 'batch'>('single');

  const { data: departments } = useDepartmentsQuery();
  const [selectedDeptId, setSelectedDeptId] = React.useState('');
  const [selectedDeptSlug, setSelectedDeptSlug] = React.useState('');
  const { data: categories } = useCategoriesQuery(selectedDeptSlug || undefined);

  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadResult, setUploadResult] = React.useState<DocxUploadResponse | null>(null);
  const [targetTitle, setTargetTitle] = React.useState('');
  const [targetSlug, setTargetSlug] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');

  const [batchFiles, setBatchFiles] = React.useState<File[]>([]);
  const [batchResult, setBatchResult] = React.useState<DocxBatchResponse | null>(null);

  const [isUploading, setIsUploading] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Valida e sincroniza o departamento selecionado contra a lista acessível atual
  React.useEffect(() => {
    if (!isImportDocxOpen || !departments) return;
    const validDept = departments.find((d) => d.id === selectedDeptId);
    if (!validDept) {
      const first = departments[0];
      setSelectedDeptId(first?.id ?? '');
      setSelectedDeptSlug(first?.slug ?? '');
      setCategoryId('');
    } else if (validDept.slug !== selectedDeptSlug) {
      setSelectedDeptSlug(validDept.slug);
    }
  }, [isImportDocxOpen, departments, selectedDeptId, selectedDeptSlug]);

  // Reseta ao abrir e fecha com Escape
  React.useEffect(() => {
    if (!isImportDocxOpen) return;
    setImportMode('single');
    setSelectedFile(null);
    setUploadResult(null);
    setTargetTitle('');
    setTargetSlug('');
    setCategoryId('');
    setBatchFiles([]);
    setBatchResult(null);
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

  const handleBatchFilesAdd = (incoming: FileList | File[]) => {
    const valid: File[] = [];
    for (const file of Array.from(incoming)) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.docx') && !lower.endsWith('.zip')) {
        setErrorMsg('No modo em lote, selecione apenas arquivos .docx ou pacotes .zip.');
        return;
      }
      valid.push(file);
    }
    setErrorMsg(null);
    setBatchResult(null);
    setBatchFiles((prev) => [...prev, ...valid]);
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeptId || batchFiles.length === 0) {
      setErrorMsg('Selecione o departamento de destino e ao menos um arquivo .docx ou .zip.');
      return;
    }

    setIsConfirming(true);
    setErrorMsg(null);

    try {
      const res = await uploadDocxBatchApi({
        files: batchFiles,
        departmentId: selectedDeptId,
        categoryId: categoryId || null,
      });
      setBatchResult(res);
      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });

      if (res.failed_count > 0) {
        toast.warning('Importação em lote concluída com alertas', res.message);
      } else {
        toast.success('Importação em lote concluída', res.message);
      }
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao processar importação em lote.'));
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

        <div className="border-b border-border-default bg-surface-secondary/50 px-6 py-2.5">
          <div className="inline-flex rounded-lg border border-border-default bg-surface p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setImportMode('single');
                setErrorMsg(null);
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors',
                importMode === 'single'
                  ? 'bg-brand text-brand-fg shadow-2xs'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Individual (.docx)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportMode('batch');
                setErrorMsg(null);
              }}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium transition-colors',
                importMode === 'batch'
                  ? 'bg-brand text-brand-fg shadow-2xs'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              <span>Em Lote (.docx / .zip)</span>
            </button>
          </div>
        </div>

        {importMode === 'single' ? (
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
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      void handleFileChange(file);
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
        ) : (
          <form onSubmit={handleBatchSubmit} className="space-y-4 overflow-y-auto px-6 py-5">
            {errorMsg ? (
              <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-xs font-medium text-danger">
                {errorMsg}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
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

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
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
            </div>

            {!batchResult ? (
              <>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.length) {
                      handleBatchFilesAdd(e.dataTransfer.files);
                    }
                  }}
                  className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-default bg-surface-secondary/50 p-6 text-center transition-colors hover:border-brand"
                >
                  <FolderArchive className="h-9 w-9 text-ink-muted" />
                  <p className="mt-2.5 text-xs font-semibold text-ink">
                    Arraste vários .docx ou um pacote .zip (ex.: pasta baixada do Dropbox)
                  </p>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    Até 50 documentos por envio (máx. 150 MB no lote). Todos serão criados como rascunho.
                  </p>
                  <label className="mt-3.5 inline-flex cursor-pointer items-center justify-center rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover">
                    <span>Selecionar Arquivos (.docx / .zip)</span>
                    <input
                      type="file"
                      multiple
                      accept=".docx,.zip"
                      disabled={isConfirming}
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          handleBatchFilesAdd(e.target.files);
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {batchFiles.length > 0 ? (
                  <div className="space-y-1.5 rounded-xl border border-border-default bg-surface-secondary/40 p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-ink">
                      <span>{batchFiles.length} arquivo(s) selecionado(s)</span>
                      <button
                        type="button"
                        onClick={() => setBatchFiles([])}
                        className="text-[11px] font-medium text-ink-secondary hover:text-ink hover:underline"
                      >
                        Limpar lista
                      </button>
                    </div>
                    <ul className="max-h-32 space-y-1 overflow-y-auto text-xs">
                      {batchFiles.map((f, idx) => (
                        <li
                          key={`${f.name}-${idx}`}
                          className="flex items-center justify-between rounded-md bg-surface px-2.5 py-1.5 text-ink-secondary"
                        >
                          <span className="truncate font-mono text-[11px] text-ink">{f.name}</span>
                          <button
                            type="button"
                            aria-label={`Remover ${f.name}`}
                            onClick={() =>
                              setBatchFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="ml-2 text-ink-muted hover:text-danger"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="space-y-3 rounded-xl border border-border-default bg-surface-secondary/40 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{batchResult.message}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchResult(null);
                      setBatchFiles([]);
                    }}
                    className="font-semibold text-ink-secondary hover:text-ink hover:underline"
                  >
                    Novo Lote
                  </button>
                </div>

                <ul className="max-h-52 space-y-1.5 overflow-y-auto text-xs">
                  {batchResult.items.map((item, idx) => (
                    <li
                      key={`${item.filename}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {item.status === 'imported' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 shrink-0 text-danger" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">
                            {item.title || item.filename}
                          </p>
                          <p className="truncate text-[11px] text-ink-muted">
                            {item.status === 'imported'
                              ? `${item.filename} • /${item.slug}`
                              : `${item.filename}: ${item.error}`}
                          </p>
                        </div>
                      </div>

                      {item.status === 'imported' && item.department_slug && item.slug ? (
                        <button
                          type="button"
                          onClick={() => {
                            closeImportDocx();
                            navigate(`/documents/${item.department_slug}/${item.slug}/edit`);
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border-default px-2 py-1 text-[11px] font-semibold text-ink hover:bg-surface-secondary"
                        >
                          <span>Revisar</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-border-default pt-4">
              <Button type="button" variant="outline" size="sm" onClick={closeImportDocx}>
                {batchResult ? 'Fechar' : 'Cancelar'}
              </Button>
              {!batchResult ? (
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isConfirming || batchFiles.length === 0}
                  className="gap-1.5"
                >
                  <FolderArchive className="h-3.5 w-3.5" />
                  <span>
                    {isConfirming ? 'Importando Lote...' : 'Importar Lote como Rascunhos'}
                  </span>
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
