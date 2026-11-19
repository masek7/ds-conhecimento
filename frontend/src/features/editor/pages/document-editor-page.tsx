import * as React from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Code,
  Table as TableIcon,
  Columns,
  Eye,
  FileCode,
  FolderTree,
  ImagePlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingState, ErrorState } from '@/components/layout/state-views';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/context/auth-context';
import { useShell } from '@/features/shell/context/shell-context';
import {
  fetchDocumentDetailsApi,
  fetchDocumentLookupApi,
  fetchHistoricalVersionApi,
  fetchDocumentDraftApi,
  createDocumentDraftApi,
  updateDocumentDraftApi,
  rebaseDocumentDraftApi,
  publishDocumentDraftApi,
  deleteDocumentDraftApi,
  acquireDocumentLockApi,
  heartbeatDocumentLockApi,
  releaseDocumentLockKeepalive,
  joinDocumentEditQueueApi,
  leaveDocumentEditQueueApi,
  getDocumentLockStatusApi,
  uploadDocumentMediaApi,
  type DocumentDetails,
  type DocumentLockStatus,
} from '@/features/documents/api/documents-api';
import { DocumentLockDialog } from '@/features/documents/components/document-lock-dialog';
import { StaleDraftDialog } from '@/features/documents/components/stale-draft-dialog';
import { ChangeClassificationDialog } from '@/features/documents/components/change-classification-dialog';
import {
  SlashCommandMenu,
  detectSlashCommandTrigger,
  type SlashCommandMenuHandle,
  type SlashCommandTrigger,
} from '@/features/editor/components/slash-command-menu';
import {
  createCorporateEditorExtensions,
  parseMarkdownToAst,
  serializeAstToMarkdown,
  renderMarkdownToHtml,
} from '@/features/editor/config/markdown-engine';
import { sanitizeDocumentHtml } from '@/features/documents/utils/sanitize-html';
import { ApiError, getApiErrorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export type EditorMode = 'visual' | 'markdown' | 'split';

export function DocumentEditorPage() {
  const params = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const draftIdParam = searchParams.get('draftId');
  const versionParamRaw = searchParams.get('version');
  const requestedVersionNum =
    versionParamRaw && !Number.isNaN(Number(versionParamRaw)) ? Number(versionParamRaw) : null;
  const {
    setActiveDocument,
    editorSaveDraftTrigger,
    editorPublishTrigger,
    setCustomBreadcrumbs,
  } = useShell();

  const deptSlug = params.deptSlug;
  const docSlug = params.docSlug ?? params.docId;

  const [mode, setMode] = React.useState<EditorMode>('visual');
  const [markdownContent, setMarkdownContent] = React.useState('');
  const [changeSummary, setChangeSummary] = React.useState('');
  const [isSavingDraft, setIsSavingDraft] = React.useState(false);
  const [isPublishing, setIsPublishing] = React.useState(false);
  const [isClassificationDialogOpen, setIsClassificationDialogOpen] = React.useState(false);
  const [saveFeedback, setSaveFeedback] = React.useState<string | null>(null);
  const [lockStatus, setLockStatus] = React.useState<DocumentLockStatus | null>(null);
  const [hasActiveLock, setHasActiveLock] = React.useState(false);
  const [isLockDialogOpen, setIsLockDialogOpen] = React.useState(false);
  const [isSubmittingQueue, setIsSubmittingQueue] = React.useState(false);
  const [staleDraftState, setStaleDraftState] = React.useState<{
    open: boolean;
    draftId: string | null;
    baseVersionNumber?: number | null;
    latestPublishedVersionNumber?: number | null;
  }>({ open: false, draftId: null });
  const [isHandlingStale, setIsHandlingStale] = React.useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = React.useState(false);
  const mediaInputRef = React.useRef<HTMLInputElement | null>(null);
  const handleMediaUploadRef = React.useRef<(file: File) => Promise<void>>(async () => {});
  const modeRef = React.useRef<EditorMode>(mode);
  React.useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const initializedKeyRef = React.useRef<string | null>(null);
  const [slashTrigger, setSlashTrigger] = React.useState<SlashCommandTrigger | null>(null);
  const slashDismissedFromRef = React.useRef<number | null>(null);
  const slashMenuRef = React.useRef<SlashCommandMenuHandle | null>(null);
  const hasActiveLockRef = React.useRef(false);
  React.useEffect(() => {
    hasActiveLockRef.current = hasActiveLock;
  }, [hasActiveLock]);
  const toastRef = React.useRef(toast);
  React.useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // Consulta detalhes do documento (isolada por usuário + AbortSignal)
  const {
    data: document,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', deptSlug ?? 'lookup', docSlug],
    queryFn: async ({ signal }): Promise<DocumentDetails> => {
      if (!docSlug) throw new Error('Identificador de documento ausente.');
      if (deptSlug) {
        return fetchDocumentDetailsApi(deptSlug, docSlug, signal);
      }
      return fetchDocumentLookupApi(docSlug, signal);
    },
    enabled: Boolean(docSlug),
    staleTime: 1000 * 30,
  });

  // Consulta rascunho específico se ?draftId=... estiver na URL
  const { data: loadedDraft, isPending: isDraftPending } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', document?.id, 'draft', draftIdParam],
    queryFn: ({ signal }) => {
      if (!document?.id || !draftIdParam) {
        throw new Error('Rascunho não especificado.');
      }
      return fetchDocumentDraftApi(document.id, draftIdParam, signal);
    },
    enabled: Boolean(document?.id && draftIdParam),
  });
  const isDraftLoading = Boolean(draftIdParam) && isDraftPending;

  // Consulta versão específica se ?version=N estiver na URL (e sem draftId)
  const { data: loadedTargetVersion, isPending: isTargetVersionPending } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', document?.id, 'version', requestedVersionNum],
    queryFn: ({ signal }) => {
      if (!document?.id || requestedVersionNum === null) {
        throw new Error('Versão não especificada.');
      }
      return fetchHistoricalVersionApi(document.id, requestedVersionNum, signal);
    },
    enabled: Boolean(document?.id && !draftIdParam && requestedVersionNum !== null),
  });
  const isTargetVersionLoading =
    Boolean(!draftIdParam && requestedVersionNum !== null) && isTargetVersionPending;

  // Sincroniza documento ativo e breadcrumbs no ShellContext (sem tocar no conteúdo em edição)
  React.useEffect(() => {
    if (document) {
      setActiveDocument(document);
      const editLabel = loadedDraft
        ? `Editando Rascunho (base v${loadedDraft.base_version_number ?? 1})`
        : requestedVersionNum !== null
          ? `Editando a partir da v${requestedVersionNum}`
          : 'Editando';
      setCustomBreadcrumbs([
        { label: 'Acervo', href: '/' },
        { label: document.department.name, href: `/departments/${document.department.slug}` },
        {
          label: document.slug,
          href: `/documents/${document.department.slug}/${document.slug}`,
        },
        { label: editLabel },
      ]);
    }
    return () => {
      setActiveDocument(null);
      setCustomBreadcrumbs(null);
    };
  }, [
    document,
    loadedDraft,
    requestedVersionNum,
    setActiveDocument,
    setCustomBreadcrumbs,
  ]);

  // Controle de Lock exclusivo no SQLite (aquisição na entrada + liberação ao sair)
  React.useEffect(() => {
    if (!document?.id || !document.can_edit) return;
    let cancelled = false;
    const docId = document.id;

    const acquire = async () => {
      try {
        const status = await acquireDocumentLockApi(docId);
        if (cancelled) {
          releaseDocumentLockKeepalive(docId);
          return;
        }
        setLockStatus(status);
        setHasActiveLock(true);
        setIsLockDialogOpen(false);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 423) {
          const payload = (err.payload as DocumentLockStatus | undefined) ?? {
            document_id: docId,
            locked: true,
            held_by_me: false,
            locked_by: null,
            locked_at: null,
            expires_at: null,
            queue_count: 0,
            in_queue: false,
            queue_position: null,
            can_acquire: false,
            message: err.detail,
          };
          setLockStatus(payload);
          setHasActiveLock(false);
          setIsLockDialogOpen(true);
        } else {
          toastRef.current.error(
            'Falha ao iniciar sessão de edição',
            getApiErrorMessage(err, 'Não foi possível verificar o bloqueio de edição.')
          );
        }
      }
    };

    void acquire();

    const handlePageHide = () => {
      if (hasActiveLockRef.current) {
        releaseDocumentLockKeepalive(docId);
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', handlePageHide);
      if (hasActiveLockRef.current) {
        releaseDocumentLockKeepalive(docId);
      }
      setHasActiveLock(false);
    };
  }, [document?.id, document?.can_edit]);

  // Heartbeat a cada 60s enquanto o usuário detém o lock
  React.useEffect(() => {
    if (!document?.id || !hasActiveLock) return;
    const docId = document.id;
    const interval = window.setInterval(async () => {
      try {
        const updated = await heartbeatDocumentLockApi(docId);
        setLockStatus(updated);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 409 || err.status === 423)) {
          setHasActiveLock(false);
          toastRef.current.warning(
            'Sessão de edição expirada',
            'O bloqueio expirou por inatividade ou foi assumido por outro usuário.'
          );
        }
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [document?.id, hasActiveLock]);

  // Polling de fila a cada 15s quando o usuário está aguardando liberação
  React.useEffect(() => {
    if (!document?.id || !isLockDialogOpen || !lockStatus?.in_queue) return;
    const docId = document.id;
    const interval = window.setInterval(async () => {
      try {
        const status = await getDocumentLockStatusApi(docId);
        setLockStatus(status);
        if (!status.locked && status.can_acquire) {
          toastRef.current.success(
            'Documento liberado para edição!',
            'Clique em "Assumir Edição" para começar a editar.'
          );
        }
      } catch {
        // ignora falhas transitórias de polling
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [document?.id, isLockDialogOpen, lockStatus?.in_queue]);

  // Sincroniza o estado do Slash Command Menu ("/") com a seleção atual do editor visual
  const syncSlashTrigger = React.useCallback((ed: Editor) => {
    if (modeRef.current !== 'visual' || !hasActiveLockRef.current || ed.isDestroyed) {
      setSlashTrigger(null);
      slashDismissedFromRef.current = null;
      return;
    }
    const trigger = detectSlashCommandTrigger(ed);
    if (!trigger) {
      slashDismissedFromRef.current = null;
      setSlashTrigger(null);
      return;
    }
    if (slashDismissedFromRef.current === trigger.range.from) {
      setSlashTrigger(null);
      return;
    }
    slashDismissedFromRef.current = null;
    setSlashTrigger(trigger);
  }, []);

  // Inicializa o Tiptap Editor
  const extensions = React.useMemo(() => createCorporateEditorExtensions(), []);

  const editor = useEditor({
    extensions,
    content: undefined,
    editorProps: {
      attributes: {
        class: 'ds-prose markdown-body min-h-[500px] p-6 focus:outline-none',
      },
      handleKeyDown: (_view, event) => {
        return slashMenuRef.current?.handleKeyDown(event) ?? false;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.length === 0) return false;
        event.preventDefault();
        for (const file of files) {
          void handleMediaUploadRef.current(file);
        }
        return true;
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (files.length === 0) return false;
        event.preventDefault();
        for (const file of files) {
          void handleMediaUploadRef.current(file);
        }
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (modeRef.current !== 'visual') return;
      try {
        const json = ed.getJSON();
        const md = serializeAstToMarkdown(json);
        setMarkdownContent(md);
      } catch (e) {
        console.warn('Erro ao sincronizar markdown:', e);
      }
      syncSlashTrigger(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      syncSlashTrigger(ed);
    },
    onBlur: () => {
      setSlashTrigger(null);
    },
  });

  // Hidrata conteúdo do editor e Markdown apenas UMA vez por chave (doc + draftId + version),
  // impedindo que refetches/invalidações em segundo plano sobrescrevam edições não salvas
  React.useEffect(() => {
    if (!document || !editor || editor.isDestroyed) return;
    if (isDraftLoading || isTargetVersionLoading) return;

    const hydrationKey = `${document.id}:${draftIdParam ?? ''}:${requestedVersionNum ?? ''}`;
    if (initializedKeyRef.current === hydrationKey) return;

    const initialMd = loadedDraft
      ? loadedDraft.content_markdown
      : loadedTargetVersion
        ? loadedTargetVersion.content_markdown
        : (document.current_version?.content_markdown ?? '');

    initializedKeyRef.current = hydrationKey;
    setMarkdownContent(initialMd);
    if (loadedDraft?.change_summary) {
      setChangeSummary(loadedDraft.change_summary);
    }

    try {
      const ast = parseMarkdownToAst(initialMd);
      editor.commands.setContent(ast, { emitUpdate: false });
    } catch (err) {
      console.warn('Erro ao popular editor com AST:', err);
    }
  }, [
    document,
    editor,
    isDraftLoading,
    isTargetVersionLoading,
    draftIdParam,
    requestedVersionNum,
    loadedDraft,
    loadedTargetVersion,
  ]);

  // Alternância de modos mantendo sincronia bidirecional
  const handleModeChange = (newMode: EditorMode) => {
    if (newMode === mode) return;

    setSlashTrigger(null);
    slashDismissedFromRef.current = null;

    if (mode === 'visual' && editor) {
      // De visual para markdown/split: pega markdown atualizado do editor
      try {
        const md = serializeAstToMarkdown(editor.getJSON());
        setMarkdownContent(md);
      } catch (err) {
        console.warn(err);
      }
    } else if ((mode === 'markdown' || mode === 'split') && newMode === 'visual' && editor) {
      // De markdown/split para visual: carrega markdown no editor
      try {
        const ast = parseMarkdownToAst(markdownContent);
        editor.commands.setContent(ast, { emitUpdate: false });
      } catch (err) {
        console.warn(err);
      }
    }

    modeRef.current = newMode;
    setMode(newMode);
  };

  // Mantém editor Tiptap somente leitura enquanto não houver lock exclusivo ativo
  React.useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(hasActiveLock);
    }
    if (!hasActiveLock) {
      setSlashTrigger(null);
      slashDismissedFromRef.current = null;
    }
  }, [editor, hasActiveLock]);

  const handleMediaUpload = React.useCallback(
    async (file: File) => {
      if (!document?.id) return;
      if (!hasActiveLockRef.current) {
        setIsLockDialogOpen(true);
        toastRef.current.warning(
          'Edição bloqueada',
          'É necessário possuir o bloqueio ativo para enviar imagens ou anexos.'
        );
        return;
      }
      setIsUploadingMedia(true);
      try {
        const uploaded = await uploadDocumentMediaApi(document.id, file);
        if (uploaded.is_image) {
          if (mode === 'visual' && editor && !editor.isDestroyed) {
            editor
              .chain()
              .focus()
              .setImage({ src: uploaded.url, alt: uploaded.original_filename })
              .run();
          } else {
            const snippet = `\n![${uploaded.original_filename}](${uploaded.url})\n`;
            setMarkdownContent((prev) => `${prev}${snippet}`);
          }
          toastRef.current.success('Imagem inserida', uploaded.original_filename);
        } else {
          const linkMd = `[📎 ${uploaded.original_filename}](${uploaded.url})`;
          if (mode === 'visual' && editor && !editor.isDestroyed) {
            editor
              .chain()
              .focus()
              .insertContent([
                {
                  type: 'text',
                  text: `📎 ${uploaded.original_filename}`,
                  marks: [{ type: 'link', attrs: { href: uploaded.url } }],
                },
                { type: 'text', text: ' ' },
              ])
              .run();
          } else {
            setMarkdownContent((prev) => `${prev}\n${linkMd}\n`);
          }
          toastRef.current.success('Anexo inserido', uploaded.original_filename);
        }
      } catch (err) {
        toastRef.current.error(
          'Falha no envio de mídia',
          getApiErrorMessage(err, 'Não foi possível enviar o arquivo.')
        );
      } finally {
        setIsUploadingMedia(false);
      }
    },
    [document?.id, editor, mode]
  );

  React.useEffect(() => {
    handleMediaUploadRef.current = handleMediaUpload;
  }, [handleMediaUpload]);

  const handleJoinQueue = React.useCallback(async () => {
    if (!document?.id) return;
    setIsSubmittingQueue(true);
    try {
      const updated = await joinDocumentEditQueueApi(document.id);
      setLockStatus(updated);
      toast.info(
        'Você entrou na fila de edição',
        `Posição #${updated.queue_position ?? 1}. Avisaremos quando o manual for liberado.`
      );
    } catch (err) {
      toast.error(
        'Falha ao entrar na fila',
        getApiErrorMessage(err, 'Não foi possível entrar na fila de espera.')
      );
    } finally {
      setIsSubmittingQueue(false);
    }
  }, [document?.id, toast]);

  const handleLeaveQueue = React.useCallback(async () => {
    if (!document?.id) return;
    setIsSubmittingQueue(true);
    try {
      const updated = await leaveDocumentEditQueueApi(document.id);
      setLockStatus(updated);
      toast.info('Você saiu da fila de edição');
    } catch (err) {
      toast.error(
        'Falha ao sair da fila',
        getApiErrorMessage(err, 'Não foi possível sair da fila de espera.')
      );
    } finally {
      setIsSubmittingQueue(false);
    }
  }, [document?.id, toast]);

  const handleAcquireNow = React.useCallback(async () => {
    if (!document?.id) return;
    setIsSubmittingQueue(true);
    try {
      const status = await acquireDocumentLockApi(document.id);
      setLockStatus(status);
      setHasActiveLock(true);
      setIsLockDialogOpen(false);
      // Permite re-hidratar o conteúdo mais recente após assumir edição bloqueada
      initializedKeyRef.current = null;
      await refetch();
      toast.success('Edição assumida', 'Bloqueio exclusivo ativado para você.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 423 && err.payload) {
        setLockStatus(err.payload as DocumentLockStatus);
      }
      toast.error(
        'Documento ainda bloqueado',
        getApiErrorMessage(err, 'Outro usuário assumiu a edição antes.')
      );
    } finally {
      setIsSubmittingQueue(false);
    }
  }, [document?.id, refetch, toast]);

  const handleReturnToReader = React.useCallback(() => {
    if (document) {
      navigate(`/documents/${document.department.slug}/${document.slug}`);
    } else {
      navigate('/');
    }
  }, [document, navigate]);

  const getCurrentMarkdown = React.useCallback(() => {
    if (mode === 'visual' && editor) {
      try {
        return serializeAstToMarkdown(editor.getJSON());
      } catch {
        return markdownContent;
      }
    }
    return markdownContent;
  }, [mode, editor, markdownContent]);

  // Salvar Rascunho (isolado das versões publicadas)
  const handleSaveDraft = React.useCallback(async () => {
    if (!document || !document.can_edit || isSavingDraft) return;
    if (!hasActiveLock) {
      setIsLockDialogOpen(true);
      toast.warning(
        'Edição bloqueada',
        'Você não possui o bloqueio ativo de edição para este documento.'
      );
      return;
    }
    setIsSavingDraft(true);
    setSaveFeedback(null);

    const contentToSave = getCurrentMarkdown();
    const baseVerNum =
      loadedDraft?.base_version_number ??
      requestedVersionNum ??
      document.current_version?.version_number;

    try {
      if (draftIdParam) {
        await updateDocumentDraftApi(document.id, draftIdParam, {
          title: document.title,
          content_markdown: contentToSave,
          change_summary: changeSummary.trim() || 'Rascunho salvo no editor',
        });
      } else {
        const created = await createDocumentDraftApi(document.id, {
          title: document.title,
          content_markdown: contentToSave,
          change_summary: changeSummary.trim() || 'Rascunho salvo no editor',
          base_version_number: baseVerNum,
        });
        initializedKeyRef.current = `${document.id}:${created.id}:`;
        const next = new URLSearchParams(searchParams);
        next.set('draftId', created.id);
        next.delete('version');
        setSearchParams(next, { replace: true });
      }

      await queryClient.invalidateQueries({ queryKey: ['document'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });

      setSaveFeedback('Rascunho salvo com sucesso!');
      toast.success(
        'Rascunho salvo',
        `Rascunho registrado separadamente para "${document.title}".`
      );
      setTimeout(() => setSaveFeedback(null), 3000);
    } catch (err) {
      if (err instanceof ApiError && err.status === 423) {
        const payload = (err.payload as DocumentLockStatus | undefined) ?? {
          document_id: document.id,
          locked: true,
          held_by_me: false,
          locked_by: null,
          locked_at: null,
          expires_at: null,
          queue_count: 0,
          in_queue: false,
          queue_position: null,
          can_acquire: false,
          message: err.detail,
        };
        setLockStatus(payload);
        setHasActiveLock(false);
        setIsLockDialogOpen(true);
        toast.warning(
          'Edição bloqueada',
          getApiErrorMessage(err, 'Outro usuário detém o bloqueio de edição deste documento.')
        );
        return;
      }
      console.error(err);
      toast.error(
        'Falha ao salvar rascunho',
        getApiErrorMessage(err, 'Não foi possível salvar as alterações de rascunho.')
      );
    } finally {
      setIsSavingDraft(false);
    }
  }, [
    document,
    isSavingDraft,
    draftIdParam,
    hasActiveLock,
    getCurrentMarkdown,
    loadedDraft?.base_version_number,
    requestedVersionNum,
    changeSummary,
    searchParams,
    setSearchParams,
    queryClient,
    toast,
  ]);

  // Publicar Versão (via portão atômico de rascunho com detecção de base desatualizada)
  const handlePublish = React.useCallback(async () => {
    if (!document || isPublishing) return;
    if (!document.can_publish) {
      toast.error(
        'Permissão insuficiente para publicar',
        'Seu perfil permite editar rascunhos, mas não homologar publicações. Utilize "Salvar Rascunho".'
      );
      return;
    }
    if (!hasActiveLock) {
      setIsLockDialogOpen(true);
      toast.warning(
        'Edição bloqueada',
        'Você não possui o bloqueio ativo de edição para publicar este documento.'
      );
      return;
    }

    setIsPublishing(true);
    const contentToSave = getCurrentMarkdown();
    const baseVerNum =
      loadedDraft?.base_version_number ??
      requestedVersionNum ??
      document.current_version?.version_number;

    let activeDraftId = draftIdParam;

    try {
      if (activeDraftId) {
        await updateDocumentDraftApi(document.id, activeDraftId, {
          title: document.title,
          content_markdown: contentToSave,
          change_summary: changeSummary.trim() || 'Atualização para publicação',
        });
      } else {
        const created = await createDocumentDraftApi(document.id, {
          title: document.title,
          content_markdown: contentToSave,
          change_summary: changeSummary.trim() || 'Atualização para publicação',
          base_version_number: baseVerNum,
        });
        activeDraftId = created.id;
      }

      await publishDocumentDraftApi(document.id, activeDraftId);

      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({ queryKey: ['document'] });

      toast.success(
        'Versão publicada oficialmente',
        `O procedimento "${document.slug}" está disponível para leitura corporativa.`
      );
      navigate(`/documents/${document.department.slug}/${document.slug}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 423) {
        const payload = (err.payload as DocumentLockStatus | undefined) ?? {
          document_id: document.id,
          locked: true,
          held_by_me: false,
          locked_by: null,
          locked_at: null,
          expires_at: null,
          queue_count: 0,
          in_queue: false,
          queue_position: null,
          can_acquire: false,
          message: err.detail,
        };
        setLockStatus(payload);
        setHasActiveLock(false);
        setIsLockDialogOpen(true);
        toast.warning(
          'Edição bloqueada',
          getApiErrorMessage(err, 'Outro usuário detém o bloqueio de edição deste documento.')
        );
        return;
      }
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        err.payload &&
        typeof err.payload === 'object' &&
        (err.payload as { code?: string }).code === 'STALE_DRAFT'
      ) {
        const stalePayload = err.payload as {
          draft_id?: string;
          base_version_number?: number;
          latest_published_version_number?: number;
        };
        const resolvedDraftId = stalePayload.draft_id ?? activeDraftId;
        if (resolvedDraftId && !draftIdParam) {
          initializedKeyRef.current = `${document.id}:${resolvedDraftId}:`;
          const next = new URLSearchParams(searchParams);
          next.set('draftId', resolvedDraftId);
          next.delete('version');
          setSearchParams(next, { replace: true });
        }
        setStaleDraftState({
          open: true,
          draftId: resolvedDraftId,
          baseVersionNumber: stalePayload.base_version_number ?? baseVerNum,
          latestPublishedVersionNumber: stalePayload.latest_published_version_number,
        });
        return;
      }
      console.error(err);
      toast.error(
        'Falha ao publicar versão',
        getApiErrorMessage(err, 'Não foi possível concluir a publicação do procedimento.')
      );
    } finally {
      setIsPublishing(false);
    }
  }, [
    document,
    isPublishing,
    hasActiveLock,
    getCurrentMarkdown,
    loadedDraft?.base_version_number,
    requestedVersionNum,
    draftIdParam,
    changeSummary,
    searchParams,
    setSearchParams,
    queryClient,
    navigate,
    toast,
  ]);

  const handleUpdateStaleDraftToLatest = React.useCallback(async () => {
    if (!document || !staleDraftState.draftId) return;
    setIsHandlingStale(true);
    try {
      const rebased = await rebaseDocumentDraftApi(document.id, staleDraftState.draftId, true);
      setMarkdownContent(rebased.content_markdown);
      if (editor && !editor.isDestroyed) {
        editor.commands.setContent(parseMarkdownToAst(rebased.content_markdown), {
          emitUpdate: false,
        });
      }
      setStaleDraftState({ open: false, draftId: null });
      await queryClient.invalidateQueries({ queryKey: ['document'] });
      toast.success(
        'Rascunho atualizado',
        `Conteúdo recarregado a partir da versão publicada v${rebased.base_version_number ?? 'mais recente'}.`
      );
    } catch (err) {
      toast.error(
        'Falha ao atualizar rascunho',
        getApiErrorMessage(err, 'Não foi possível atualizar o rascunho.')
      );
    } finally {
      setIsHandlingStale(false);
    }
  }, [document, staleDraftState.draftId, editor, queryClient, toast]);

  const handleDeleteStaleDraft = React.useCallback(async () => {
    if (!document || !staleDraftState.draftId) return;
    setIsHandlingStale(true);
    try {
      await deleteDocumentDraftApi(document.id, staleDraftState.draftId);
      setStaleDraftState({ open: false, draftId: null });
      await queryClient.invalidateQueries({ queryKey: ['document'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Rascunho excluído', 'O rascunho desatualizado foi descartado.');
      navigate(`/documents/${document.department.slug}/${document.slug}`);
    } catch (err) {
      toast.error(
        'Falha ao excluir rascunho',
        getApiErrorMessage(err, 'Não foi possível excluir o rascunho.')
      );
    } finally {
      setIsHandlingStale(false);
    }
  }, [document, staleDraftState.draftId, queryClient, toast, navigate]);

  // Escuta triggers delegados do TopBar
  const prevSaveTrigger = React.useRef(editorSaveDraftTrigger);
  React.useEffect(() => {
    if (editorSaveDraftTrigger > prevSaveTrigger.current) {
      prevSaveTrigger.current = editorSaveDraftTrigger;
      void handleSaveDraft();
    }
  }, [editorSaveDraftTrigger, handleSaveDraft]);

  const prevPublishTrigger = React.useRef(editorPublishTrigger);
  React.useEffect(() => {
    if (editorPublishTrigger > prevPublishTrigger.current) {
      prevPublishTrigger.current = editorPublishTrigger;
      void handlePublish();
    }
  }, [editorPublishTrigger, handlePublish]);

  const splitPreviewHtml = React.useMemo(
    () => (mode === 'split' ? sanitizeDocumentHtml(renderMarkdownToHtml(markdownContent)) : ''),
    [mode, markdownContent]
  );

  const handleCloseSlashMenu = React.useCallback((dismissedFrom?: number) => {
    if (dismissedFrom !== undefined) {
      slashDismissedFromRef.current = dismissedFrom;
    }
    setSlashTrigger(null);
  }, []);

  const handleSlashInsertImage = React.useCallback(() => {
    mediaInputRef.current?.click();
  }, []);

  const isVisualToolbarDisabled = mode !== 'visual' || !hasActiveLock;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <LoadingState title="Carregando editor Tiptap e estrutura documental..." />
      </div>
    );
  }

  if (isError || !document) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState
          title="Não foi possível abrir o editor"
          message={`O procedimento "${docSlug}" não foi localizado ou você não tem permissão para editá-lo.`}
          onRetry={() => void refetch()}
          showBackToCatalog
        />
      </div>
    );
  }

  if (!document.can_edit) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState
          title="Edição não autorizada"
          message={`Seu perfil não possui permissão de autoria para alterar "${document.title}".`}
          statusCode={403}
          showBackToCatalog
        />
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-52px)] flex-col bg-surface-secondary/40">
      {/* 1. Barra de Ferramentas de Formatação (Toolbar) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-surface px-4 py-2 shadow-2xs">
        {/* Grupo Esquerdo: Histórico e Estilos de Texto */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            title="Desfazer (Ctrl+Z)"
            disabled={isVisualToolbarDisabled || !editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Refazer (Ctrl+Y)"
            disabled={isVisualToolbarDisabled || !editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Negrito (Ctrl+B)"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('bold') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Itálico (Ctrl+I)"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('italic') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Tachado"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('strike') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Strikethrough className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Título 1 (H1)"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('heading', { level: 1 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H1
          </button>
          <button
            type="button"
            title="Título 2 (H2)"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('heading', { level: 2 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H2
          </button>
          <button
            type="button"
            title="Título 3 (H3)"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('heading', { level: 3 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H3
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Lista com Marcadores"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('bulletList') && 'bg-surface-tertiary text-ink'
            )}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Lista Numerada"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('orderedList') && 'bg-surface-tertiary text-ink'
            )}
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Citação / Callout"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('blockquote') && 'bg-surface-tertiary text-ink'
            )}
          >
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Bloco de Código"
            disabled={isVisualToolbarDisabled}
            onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40',
              editor?.isActive('codeBlock') && 'bg-surface-tertiary text-ink'
            )}
          >
            <Code className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Inserir Tabela Normativa (3x3)"
            disabled={isVisualToolbarDisabled}
            onClick={() =>
              editor
                ?.chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <TableIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Inserir Imagem ou Anexo"
            aria-label="Inserir Imagem ou Anexo"
            disabled={!hasActiveLock || isUploadingMedia}
            onClick={() => mediaInputRef.current?.click()}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <ImagePlus className="h-4 w-4" />
          </button>
          <input
            ref={mediaInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.docx,.xlsx,.csv,.txt"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void handleMediaUpload(file);
              }
              e.target.value = '';
            }}
          />
        </div>

        {/* Grupo Direito: Alternadores de Modo (Visual, Markdown, Lado a Lado) */}
        <div className="flex items-center gap-1 rounded-lg border border-border-default bg-surface-secondary p-0.5">
          <button
            type="button"
            onClick={() => handleModeChange('visual')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all',
              mode === 'visual'
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Visual</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('markdown')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all',
              mode === 'markdown'
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <FileCode className="h-3.5 w-3.5" />
            <span>Markdown</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('split')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all',
              mode === 'split'
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Columns className="h-3.5 w-3.5" />
            <span>Lado a Lado</span>
          </button>
        </div>
      </div>

      {/* 2. Área Central de Edição (Conforme o Modo Escolhido) */}
      <div className="min-w-0 flex-1 overflow-y-auto">
        {mode === 'visual' ? (
          <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 xl:max-w-6xl">
            <div className="rounded-2xl border border-border-default bg-surface shadow-xs">
              <EditorContent editor={editor} />
            </div>
            {hasActiveLock && editor && slashTrigger ? (
              <SlashCommandMenu
                ref={slashMenuRef}
                editor={editor}
                trigger={slashTrigger}
                onInsertImage={handleSlashInsertImage}
                onClose={handleCloseSlashMenu}
              />
            ) : null}
          </div>
        ) : mode === 'markdown' ? (
          <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 xl:max-w-6xl">
            <div className="rounded-2xl border border-border-default bg-surface p-4 shadow-xs">
              <textarea
                value={markdownContent}
                readOnly={!hasActiveLock}
                onChange={(e) => setMarkdownContent(e.target.value)}
                placeholder="Escreva a documentação em Markdown GFM..."
                className="h-[600px] w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
              />
            </div>
          </div>
        ) : (
          /* Modo Lado a Lado (Split View) */
          <div className="grid h-full grid-cols-1 divide-y divide-border-default md:grid-cols-2 md:divide-x md:divide-y-0">
            <div className="h-full min-w-0 overflow-y-auto bg-surface p-4">
              <textarea
                value={markdownContent}
                readOnly={!hasActiveLock}
                onChange={(e) => setMarkdownContent(e.target.value)}
                placeholder="Escreva a documentação em Markdown GFM..."
                className="h-full min-h-[300px] w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none"
              />
            </div>
            <div className="h-full min-w-0 overflow-y-auto bg-surface p-6">
              <div
                className="ds-prose markdown-body"
                dangerouslySetInnerHTML={{
                  __html: splitPreviewHtml,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Rodapé Operacional Alinhado ao Rodapé da Sidebar (h-[52px]) */}
      <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 border-t border-border-default bg-surface px-4 lg:h-[52px]">
        <div className="hidden items-center gap-2 text-xs text-ink-secondary xl:flex">
          <span className="font-semibold text-warning">💡 Dica:</span>
          <span>
            Digite{' '}
            <kbd className="rounded border border-border-default bg-surface-secondary px-1 text-[11px] text-ink">
              /
            </kbd>{' '}
            para inserir comandos rápidos e blocos.
          </span>
          {saveFeedback ? (
            <span className="ml-2 font-semibold text-success animate-in fade-in">
              ✓ {saveFeedback}
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
          <Input
            type="text"
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            placeholder="Resumo da versão (ex: Atualização das regras de prazo)..."
            aria-label="Resumo da versão"
            className="h-8 text-xs"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {saveFeedback ? (
            <span className="text-xs font-semibold text-success xl:hidden">
              ✓ {saveFeedback}
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSavingDraft || isPublishing || !hasActiveLock}
            onClick={() => setIsClassificationDialogOpen(true)}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <FolderTree className="h-3.5 w-3.5" />
            <span>Setor / Depto</span>
          </Button>
        </div>
      </div>

      <DocumentLockDialog
        open={isLockDialogOpen}
        documentTitle={document.title}
        lockStatus={lockStatus}
        isSubmittingQueue={isSubmittingQueue}
        onJoinQueue={handleJoinQueue}
        onLeaveQueue={handleLeaveQueue}
        onAcquireNow={handleAcquireNow}
        onReturnToReader={handleReturnToReader}
      />

      <StaleDraftDialog
        open={staleDraftState.open}
        baseVersionNumber={staleDraftState.baseVersionNumber}
        latestPublishedVersionNumber={staleDraftState.latestPublishedVersionNumber}
        isSubmitting={isHandlingStale}
        onUpdateToLatest={handleUpdateStaleDraftToLatest}
        onDeleteDraft={handleDeleteStaleDraft}
        onClose={() => setStaleDraftState({ open: false, draftId: null })}
      />

      {isClassificationDialogOpen ? (
        <ChangeClassificationDialog
          open={isClassificationDialogOpen}
          documentId={document.id}
          documentTitle={document.title}
          currentDepartmentId={document.department.id}
          currentDepartmentSlug={document.department.slug}
          currentCategoryId={document.category?.id ?? null}
          onSuccess={async (res) => {
            toast.success(
              'Classificação atualizada',
              `${res.department.name} • ${res.category.name}`
            );
            await queryClient.invalidateQueries({ queryKey: ['navigation'] });
            await queryClient.invalidateQueries({ queryKey: ['documents'] });
            await queryClient.invalidateQueries({ queryKey: ['document'] });
            if (res.department.slug !== document.department.slug) {
              const query = searchParams.toString();
              navigate(
                `/documents/${res.department.slug}/${res.slug}/edit${query ? `?${query}` : ''}`,
                { replace: true }
              );
            }
          }}
          onClose={() => setIsClassificationDialogOpen(false)}
        />
      ) : null}
    </div>
  );
}
