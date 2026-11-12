import * as React from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEditor, EditorContent } from '@tiptap/react';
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
  Save,
  CheckCircle,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LoadingState, ErrorState } from '@/components/layout/state-views';
import { useShell } from '@/features/shell/context/shell-context';
import {
  fetchDocumentDetailsApi,
  fetchDocumentLookupApi,
  saveDocumentDraftApi,
  transitionDocumentApi,
  type DocumentDetails,
} from '@/features/documents/api/documents-api';
import {
  createCorporateEditorExtensions,
  parseMarkdownToAst,
  serializeAstToMarkdown,
  renderMarkdownToHtml,
} from '@/features/editor/config/markdown-engine';
import { cn } from '@/lib/utils';

export type EditorMode = 'visual' | 'markdown' | 'split';

export function DocumentEditorPage() {
  const params = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
  const [saveFeedback, setSaveFeedback] = React.useState<string | null>(null);

  // Consulta detalhes do documento
  const {
    data: document,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['document', deptSlug ?? 'lookup', docSlug],
    queryFn: async (): Promise<DocumentDetails> => {
      if (!docSlug) throw new Error('Identificador de documento ausente.');
      if (deptSlug) {
        return fetchDocumentDetailsApi(deptSlug, docSlug);
      }
      return fetchDocumentLookupApi(docSlug);
    },
    enabled: Boolean(docSlug),
    staleTime: 1000 * 30,
  });

  // Sincroniza documento ativo no ShellContext
  React.useEffect(() => {
    if (document) {
      setActiveDocument(document);
      const initialMd = document.current_version?.content_markdown ?? '';
      setMarkdownContent(initialMd);
      setCustomBreadcrumbs([
        { label: 'Acervo', href: '/' },
        { label: document.department.name, href: `/departments/${document.department.slug}` },
        {
          label: document.slug,
          href: `/documents/${document.department.slug}/${document.slug}`,
        },
        { label: 'Editando' },
      ]);
    }
    return () => {
      setActiveDocument(null);
      setCustomBreadcrumbs(null);
    };
  }, [document, setActiveDocument, setCustomBreadcrumbs]);

  // Inicializa o Tiptap Editor
  const extensions = React.useMemo(() => createCorporateEditorExtensions(), []);

  const editor = useEditor({
    extensions,
    content: document?.current_version?.content_markdown
      ? parseMarkdownToAst(document.current_version.content_markdown)
      : undefined,
    editorProps: {
      attributes: {
        class: 'ds-prose markdown-body min-h-[500px] p-6 focus:outline-none',
      },
    },
    onUpdate: ({ editor: ed }) => {
      try {
        const json = ed.getJSON();
        const md = serializeAstToMarkdown(json);
        setMarkdownContent(md);
      } catch (e) {
        console.warn('Erro ao sincronizar markdown:', e);
      }
    },
  });

  // Atualiza o conteúdo do Tiptap quando o documento terminar de carregar
  React.useEffect(() => {
    if (editor && document?.current_version?.content_markdown && !editor.isDestroyed) {
      try {
        const ast = parseMarkdownToAst(document.current_version.content_markdown);
        editor.commands.setContent(ast, { emitUpdate: false });
      } catch (err) {
        console.warn('Erro ao popular editor com AST:', err);
      }
    }
  }, [editor, document]);

  // Alternância de modos mantendo sincronia bidirecional
  const handleModeChange = (newMode: EditorMode) => {
    if (newMode === mode) return;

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

    setMode(newMode);
  };

  // Salvar Rascunho
  const handleSaveDraft = React.useCallback(async () => {
    if (!document) return;
    setIsSavingDraft(true);
    setSaveFeedback(null);

    // Garante que o markdown atual do editor seja utilizado se estiver em modo visual
    let contentToSave = markdownContent;
    if (mode === 'visual' && editor) {
      try {
        contentToSave = serializeAstToMarkdown(editor.getJSON());
      } catch {
        contentToSave = markdownContent;
      }
    }

    try {
      await saveDocumentDraftApi(document.id, {
        content_markdown: contentToSave,
        change_summary: changeSummary.trim() || 'Rascunho salvo no editor',
      });

      await queryClient.invalidateQueries({
        queryKey: ['document', document.department.slug, document.slug],
      });

      setSaveFeedback('Rascunho salvo com sucesso!');
      setTimeout(() => setSaveFeedback(null), 3000);
    } catch (err) {
      console.error(err);
      alert('Falha ao salvar rascunho.');
    } finally {
      setIsSavingDraft(false);
    }
  }, [document, markdownContent, mode, editor, changeSummary, queryClient]);

  // Publicar Versão
  const handlePublish = React.useCallback(async () => {
    if (!document) return;
    setIsPublishing(true);

    let contentToSave = markdownContent;
    if (mode === 'visual' && editor) {
      try {
        contentToSave = serializeAstToMarkdown(editor.getJSON());
      } catch {
        contentToSave = markdownContent;
      }
    }

    try {
      // 1. Salva rascunho antes
      await saveDocumentDraftApi(document.id, {
        content_markdown: contentToSave,
        change_summary: changeSummary.trim() || 'Atualização para publicação',
      });

      // 2. Transiciona para publicado
      await transitionDocumentApi(document.id, {
        action: 'publish',
        change_summary: changeSummary.trim() || 'Publicação de nova versão',
      });

      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({
        queryKey: ['document', document.department.slug, document.slug],
      });

      navigate(`/documents/${document.department.slug}/${document.slug}`);
    } catch (err) {
      console.error(err);
      alert('Falha ao publicar versão.');
    } finally {
      setIsPublishing(false);
    }
  }, [document, markdownContent, mode, editor, changeSummary, queryClient, navigate]);

  // Submeter para Revisão
  const handleSubmitReview = async () => {
    if (!document) return;
    try {
      await saveDocumentDraftApi(document.id, {
        content_markdown: markdownContent,
        change_summary: changeSummary.trim() || 'Submetido para revisão',
      });
      await transitionDocumentApi(document.id, {
        action: 'submit_review',
        change_summary: changeSummary.trim() || 'Submetido para conferência normativa',
      });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      navigate(`/documents/${document.department.slug}/${document.slug}`);
    } catch (err) {
      console.error(err);
      alert('Falha ao submeter para revisão.');
    }
  };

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

  const readerUrl = `/documents/${document.department.slug}/${document.slug}`;

  return (
    <div className="flex h-[calc(100vh-52px)] flex-col bg-surface-secondary/40">
      {/* 1. Barra de Ferramentas de Formatação (Toolbar) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-white px-4 py-2 shadow-2xs">
        {/* Grupo Esquerdo: Histórico e Estilos de Texto */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            title="Desfazer (Ctrl+Z)"
            disabled={!editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Refazer (Ctrl+Y)"
            disabled={!editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Negrito (Ctrl+B)"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('bold') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Itálico (Ctrl+I)"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('italic') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Tachado"
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('strike') && 'bg-surface-tertiary font-bold text-ink'
            )}
          >
            <Strikethrough className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Título 1 (H1)"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('heading', { level: 1 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H1
          </button>
          <button
            type="button"
            title="Título 2 (H2)"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('heading', { level: 2 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H2
          </button>
          <button
            type="button"
            title="Título 3 (H3)"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            className={cn(
              'rounded px-2 py-1 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('heading', { level: 3 }) && 'bg-surface-tertiary text-ink'
            )}
          >
            H3
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Lista com Marcadores"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('bulletList') && 'bg-surface-tertiary text-ink'
            )}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Lista Numerada"
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('orderedList') && 'bg-surface-tertiary text-ink'
            )}
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Citação / Callout"
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('blockquote') && 'bg-surface-tertiary text-ink'
            )}
          >
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Bloco de Código"
            onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
            className={cn(
              'rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink',
              editor?.isActive('codeBlock') && 'bg-surface-tertiary text-ink'
            )}
          >
            <Code className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-border-default" />

          <button
            type="button"
            title="Inserir Tabela Normativa (3x3)"
            onClick={() =>
              editor
                ?.chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-secondary hover:text-ink"
          >
            <TableIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Grupo Direito: Alternadores de Modo (Visual, Markdown, Lado a Lado) */}
        <div className="flex items-center gap-1 rounded-lg border border-border-default bg-surface-secondary p-0.5">
          <button
            type="button"
            onClick={() => handleModeChange('visual')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all',
              mode === 'visual'
                ? 'bg-brand text-white shadow-xs'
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
                ? 'bg-brand text-white shadow-xs'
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
                ? 'bg-brand text-white shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            <Columns className="h-3.5 w-3.5" />
            <span>Lado a Lado</span>
          </button>
        </div>
      </div>

      {/* 2. Área Central de Edição (Conforme o Modo Escolhido) */}
      <div className="flex-1 overflow-y-auto">
        {mode === 'visual' ? (
          <div className="mx-auto max-w-4xl py-6 px-4">
            <div className="rounded-2xl border border-border-default bg-white shadow-xs">
              <EditorContent editor={editor} />
            </div>
          </div>
        ) : mode === 'markdown' ? (
          <div className="mx-auto max-w-4xl py-6 px-4">
            <div className="rounded-2xl border border-border-default bg-white p-4 shadow-xs">
              <textarea
                value={markdownContent}
                onChange={(e) => setMarkdownContent(e.target.value)}
                placeholder="Escreva a documentação em Markdown GFM..."
                className="h-[600px] w-full resize-none font-mono text-xs leading-relaxed text-ink focus:outline-none"
              />
            </div>
          </div>
        ) : (
          /* Modo Lado a Lado (Split View) */
          <div className="grid h-full grid-cols-2 divide-x divide-border-default">
            <div className="h-full overflow-y-auto bg-white p-4">
              <textarea
                value={markdownContent}
                onChange={(e) => setMarkdownContent(e.target.value)}
                placeholder="Escreva a documentação em Markdown GFM..."
                className="h-full w-full resize-none font-mono text-xs leading-relaxed text-ink focus:outline-none"
              />
            </div>
            <div className="h-full overflow-y-auto bg-white p-6">
              <div
                className="ds-prose markdown-body"
                dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(markdownContent) }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 3. Rodapé Operacional de Publicação e Rascunho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-default bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <span className="font-semibold text-amber-700">💡 Dica:</span>
          <span>Digite <kbd className="rounded border px-1">/</kbd> para inserir comandos rápidos e blocos.</span>
          {saveFeedback ? (
            <span className="ml-3 font-semibold text-emerald-700 animate-in fade-in">
              ✓ {saveFeedback}
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 max-w-md items-center gap-2">
          <Input
            type="text"
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            placeholder="Resumo da versão (ex: Atualização das regras de prazo)..."
            className="h-8 text-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={readerUrl}
            className="inline-flex h-8 items-center justify-center rounded-md border border-border-default bg-white px-3 text-xs font-semibold text-ink-secondary hover:bg-surface-secondary hover:text-ink"
          >
            Cancelar
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSavingDraft}
            onClick={handleSaveDraft}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSavingDraft ? 'Salvando...' : 'Salvar Rascunho'}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSubmitReview}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Submeter p/ Revisão</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isPublishing}
            onClick={handlePublish}
            className="h-8 gap-1.5 bg-brand text-xs font-semibold text-white hover:bg-brand-hover"
          >
            <CheckCircle className="h-3.5 w-3.5" />
            <span>{isPublishing ? 'Publicando...' : 'Publicar Versão'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
