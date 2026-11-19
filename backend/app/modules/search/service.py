import html
import re
from typing import Optional, List, Dict, Any
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.models.entities import (
    User, Document, DocumentVersion, DocumentDraft, Department, Category, Tag
)
from app.modules.permissions.service import check_document_access


def clean_markdown_for_snippet(text: str) -> str:
    """Remove marcações Markdown para gerar um snippet legível."""
    if not text:
        return ""
    # Remove blocos de código
    text = re.sub(r'```[\s\S]*?```', '', text)
    # Remove imagens ![alt](url)
    text = re.sub(r'!\[.*?\]\(.*?\)', '', text)
    # Transforma links [text](url) em text
    text = re.sub(r'\[(.*?)\]\(.*?\)', r'\1', text)
    # Remove cabeçalhos (#)
    text = re.sub(r'^#{1,6}\s*', '', text, flags=re.MULTILINE)
    # Remove negrito e itálico
    text = re.sub(r'(\*\*|\*|__|_)(.*?)\1', r'\2', text)
    # Remove tabelas (linhas com pipes |)
    text = re.sub(r'\|.*?\|', ' ', text)
    # Remove blockquotes
    text = re.sub(r'^\>\s*', '', text, flags=re.MULTILINE)
    # Remove múltiplos espaços em branco e quebras
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def extract_context_snippet(content: str, query: str, window_chars: int = 90) -> str:
    """Extrai trecho de texto ao redor do termo pesquisado com realce em <mark>."""
    clean_text = clean_markdown_for_snippet(content)
    if not clean_text or not query:
        plain = clean_text[:180] + ("..." if len(clean_text) > 180 else "")
        return html.escape(plain)

    q_lower = query.lower()
    text_lower = clean_text.lower()
    idx = text_lower.find(q_lower)

    if idx == -1:
        # Se não achou na busca exata, retorna os primeiros caracteres
        plain = clean_text[:180] + ("..." if len(clean_text) > 180 else "")
        return html.escape(plain)

    start = max(0, idx - window_chars)
    end = min(len(clean_text), idx + len(query) + window_chars)

    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(clean_text) else ""

    raw_snippet = clean_text[start:end]
    escaped_snippet = html.escape(raw_snippet)
    escaped_query = html.escape(query)

    # Realça preservando a caixa original das letras no texto
    highlighted = re.sub(
        re.escape(escaped_query),
        lambda m: f"<mark>{m.group(0)}</mark>",
        escaped_snippet,
        flags=re.IGNORECASE
    )

    return f"{prefix}{highlighted}{suffix}"


def search_documents(
    query_str: str = "",
    dept_slug: Optional[str] = None,
    cat_slug: Optional[str] = None,
    tag_name: Optional[str] = None,
    status: Optional[str] = None,
    user: Optional[User] = None,
    db: Optional[Session] = None,
    limit: int = 20
) -> Dict[str, Any]:
    """
    Motor de busca full-text corporativo com pontuação de relevância,
    filtragem combinada e garantia de isolamento por RBAC (Deny-by-default).
    """
    if not db:
        return {"query": query_str, "total": 0, "results": []}

    q = (query_str or "").strip()
    q_lower = q.lower()
    status_norm = status.strip().lower() if status else None

    doc_query = db.query(Document)

    # Filtro por Departamento
    dept = None
    if dept_slug:
        dept = db.query(Department).filter_by(slug=dept_slug).first()
        if dept:
            doc_query = doc_query.filter(Document.department_id == dept.id)
        else:
            return {"query": query_str, "total": 0, "results": []}

    # Filtro por Categoria (respeitando escopo de departamento quando informado)
    if cat_slug:
        cat_query = db.query(Category.id).filter(Category.slug == cat_slug)
        if dept is not None:
            cat_query = cat_query.filter(
                or_(Category.department_id == dept.id, Category.department_id.is_(None))
            )
        cat_ids = [row[0] for row in cat_query.all()]
        if cat_ids:
            doc_query = doc_query.filter(Document.category_id.in_(cat_ids))
        else:
            return {"query": query_str, "total": 0, "results": []}

    # Filtro por Status
    if status_norm:
        if status_norm == "draft" and user is not None:
            draft_doc_ids = db.query(DocumentDraft.document_id).filter(
                DocumentDraft.author_user_id == user.id
            )
            doc_query = doc_query.filter(
                or_(Document.status == "draft", Document.id.in_(draft_doc_ids))
            )
        else:
            doc_query = doc_query.filter(Document.status == status_norm)

    all_docs = doc_query.all()
    results = []

    for doc in all_docs:
        # 1. Regra de Autorização estrita (Deny-by-default)
        if user and not check_document_access(user, doc, "view", db):
            continue

        # 2. Rascunhos só aparecem para quem tem permissão de edição, admin ou proprietário
        if doc.status in ("draft", "archived"):
            if user:
                can_edit = check_document_access(user, doc, "edit", db)
                is_owner = doc.owner_user_id == user.id
                if not (can_edit or is_owner):
                    continue

        # Filtro por Tag (se solicitado)
        doc_tags = [t.name for t in doc.tags]
        if tag_name and not any(tag_name.lower() == t.lower() for t in doc_tags):
            continue

        # Conteúdo da versão ativa para busca textual
        active_version = None
        if doc.published_version_id:
            active_version = db.query(DocumentVersion).filter_by(id=doc.published_version_id).first()
        if not active_version:
            active_version = (
                db.query(DocumentVersion)
                .filter_by(document_id=doc.id)
                .order_by(DocumentVersion.version_number.desc())
                .first()
            )

        user_draft = None
        if status_norm == "draft" and user is not None:
            user_draft = (
                db.query(DocumentDraft)
                .filter(
                    DocumentDraft.document_id == doc.id,
                    DocumentDraft.author_user_id == user.id,
                )
                .order_by(DocumentDraft.updated_at.desc())
                .first()
            )

        active_content_md = active_version.content_markdown if active_version else ""
        content_md = (user_draft.content_markdown or "") if user_draft is not None else active_content_md
        content_lower = content_md.lower()
        effective_title = (user_draft.title or doc.title) if user_draft is not None else doc.title

        # Cálculo de Relevância
        score = 0
        match_locations = []
        snippet_source = content_md

        if not q:
            # Sem termo de busca: lista geral respeitando filtros
            score = 1
            snippet = extract_context_snippet(content_md or active_content_md, "")
        else:
            # 1. Código ou Slug do Documento
            if (
                q_lower in doc.slug.lower()
                or (effective_title and q_lower in effective_title.lower() and ("pop" in q_lower or "man" in q_lower))
                or (doc.title and q_lower in doc.title.lower() and ("pop" in q_lower or "man" in q_lower))
            ):
                score += 100
                match_locations.append("code")

            # 2. Título do Documento (incluindo título de rascunho quando em status=draft)
            title_matched = False
            if effective_title and q_lower in effective_title.lower():
                if effective_title.lower().startswith(q_lower):
                    score += 80
                else:
                    score += 50
                match_locations.append("title")
                title_matched = True
            elif doc.title and q_lower in doc.title.lower():
                if doc.title.lower().startswith(q_lower):
                    score += 80
                else:
                    score += 50
                match_locations.append("title")
                title_matched = True

            # 3. Tags
            matching_tags = [t for t in doc_tags if q_lower in t.lower()]
            if matching_tags:
                score += 35 * len(matching_tags)
                match_locations.append("tag")

            # 4. Descrição do Documento
            if doc.description and q_lower in doc.description.lower():
                score += 25
                match_locations.append("description")

            # 5. Conteúdo Markdown (rascunho do usuário quando status=draft, com fallback para versão ativa)
            if content_lower and q_lower in content_lower:
                occurrences = content_lower.count(q_lower)
                score += 15 + min(occurrences * 5, 30)
                match_locations.append("content")
                snippet_source = content_md
            elif user_draft is not None and active_content_md and q_lower in active_content_md.lower():
                occurrences = active_content_md.lower().count(q_lower)
                score += 15 + min(occurrences * 5, 30)
                match_locations.append("content")
                snippet_source = active_content_md

            # Se não houve correspondência em nenhum campo e havia query, descarta
            if score == 0:
                continue

            snippet = extract_context_snippet(snippet_source or active_content_md or doc.description or "", q)

        results.append({
            "id": doc.id,
            "title": doc.title,
            "slug": doc.slug,
            "description": doc.description,
            "status": doc.status,
            "department_name": doc.department.name if doc.department else "",
            "department_slug": doc.department.slug if doc.department else "",
            "category_name": doc.category.name if doc.category else "Sem Categoria",
            "category_slug": doc.category.slug if doc.category else "",
            "tags": doc_tags,
            "score": score,
            "match_locations": match_locations,
            "snippet": snippet,
            "version_number": active_version.version_number if active_version else 1,
            "updated_at": doc.updated_at.isoformat() if doc.updated_at else None
        })

    # Ordena por relevância (score decrescente) e depois por data de atualização mais recente
    results.sort(key=lambda r: (r["score"], r["updated_at"] or ""), reverse=True)

    return {
        "query": q,
        "total": len(results),
        "results": results[:limit]
    }
