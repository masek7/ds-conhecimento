import html
from html.parser import HTMLParser
import os
import re
import io
import uuid
import hashlib
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
import mammoth
from app.core.config import settings

STORAGE_ORIGINALS_DIR = settings.STORAGE_PATH / "originals"
STORAGE_MEDIA_DIR = settings.STORAGE_PATH / "media"
STORAGE_TEMP_DIR = settings.STORAGE_PATH / "temp"

STORAGE_ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_TEMP_DIR.mkdir(parents=True, exist_ok=True)


def calculate_sha256(data: bytes) -> str:
    hasher = hashlib.sha256()
    hasher.update(data)
    return hasher.hexdigest()


def slugify(text: str) -> str:
    s = text.lower()
    s = re.sub(r"[àáâãäå]", "a", s)
    s = re.sub(r"[èéêë]", "e", s)
    s = re.sub(r"[ìíîï]", "i", s)
    s = re.sub(r"[òóôõö]", "o", s)
    s = re.sub(r"[ùúûü]", "u", s)
    s = re.sub(r"[ç]", "c", s)
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")[:80]


class _HtmlToMarkdownParser(HTMLParser):
    """Converte HTML gerado pelo Mammoth (ou HTML geral) em Markdown GFM limpo."""

    _HEADING_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
    _BOLD_TAGS = {"strong", "b"}
    _ITALIC_TAGS = {"em", "i"}
    _SKIP_TAGS = {"script", "style"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._buffers: List[List[str]] = [[]]
        self._buffer_tags: List[str] = []
        self._list_stack: List[Dict[str, Any]] = []
        self._link_stack: List[str] = []
        self._table_stack: List[List[List[str]]] = []
        self._in_pre = 0
        self._in_code = 0
        self._in_blockquote = 0
        self._in_table_cell = 0
        self._in_li = 0
        self._skip_depth = 0

    def _write(self, text: str) -> None:
        self._buffers[-1].append(text)

    def _push_buffer(self, tag: str) -> None:
        self._buffers.append([])
        self._buffer_tags.append(tag)

    def _pop_buffer(self, expected_tag: str) -> Optional[str]:
        if expected_tag not in self._buffer_tags:
            return None
        # Fecha eventuais tags internas não fechadas até encontrar expected_tag
        trailing = ""
        while self._buffer_tags:
            top_tag = self._buffer_tags.pop()
            content = "".join(self._buffers.pop()) + trailing
            if top_tag == expected_tag:
                return content
            trailing = content
        return None

    @staticmethod
    def _wrap_inline_emphasis(content: str, marker: str) -> str:
        match = re.match(r"^(\s*)(.*?)(\s*)$", content, flags=re.S)
        if not match or not match.group(2):
            return content
        return f"{match.group(1)}{marker}{match.group(2)}{marker}{match.group(3)}"

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        tag = tag.lower()
        if tag in self._SKIP_TAGS:
            self._skip_depth += 1
            return
        if self._skip_depth > 0:
            return

        attr_map = {k.lower(): (v or "") for k, v in attrs}

        if tag in self._HEADING_TAGS:
            self._push_buffer(tag)
        elif tag == "p":
            self._push_buffer("p")
        elif tag in self._BOLD_TAGS:
            if self._in_pre == 0 and self._in_code == 0:
                self._push_buffer(tag)
        elif tag in self._ITALIC_TAGS:
            if self._in_pre == 0 and self._in_code == 0:
                self._push_buffer(tag)
        elif tag == "pre":
            self._in_pre += 1
            self._push_buffer("pre")
        elif tag == "code":
            if self._in_pre == 0:
                self._in_code += 1
                self._push_buffer("code")
        elif tag == "blockquote":
            self._in_blockquote += 1
            self._push_buffer("blockquote")
        elif tag == "a":
            href = html.unescape(attr_map.get("href", "")).strip()
            self._link_stack.append(href)
            self._push_buffer("a")
        elif tag == "br":
            if self._in_pre > 0:
                self._write("\n")
            elif self._in_table_cell > 0:
                self._write(" ")
            else:
                self._write("\n")
        elif tag == "hr":
            self._write("\n\n---\n\n")
        elif tag == "img":
            src = html.unescape(attr_map.get("src", "")).strip()
            raw_alt = html.unescape(attr_map.get("alt", "")).replace("\xa0", " ").strip()
            alt = (raw_alt or "Imagem extraída do DOCX").replace("]", r"\]")
            if src:
                if self._in_table_cell > 0:
                    self._write(f"![{alt}]({src})")
                else:
                    self._write(f"\n\n![{alt}]({src})\n\n")
        elif tag in ("ul", "ol"):
            start_val = 1
            if tag == "ol":
                raw_start = attr_map.get("start", "").strip()
                if raw_start.isdigit():
                    start_val = int(raw_start)
            if not self._list_stack:
                self._write("\n\n")
            else:
                self._write("\n")
            self._list_stack.append({"type": tag, "counter": start_val - 1, "in_item": False})
        elif tag == "li":
            if self._list_stack:
                self._list_stack[-1]["counter"] += 1
                self._list_stack[-1]["in_item"] = True
            self._in_li += 1
            self._push_buffer("li")
        elif tag == "table":
            self._table_stack.append([])
            self._push_buffer("table")
        elif tag == "tr":
            if self._table_stack:
                self._table_stack[-1].append([])
        elif tag in ("td", "th"):
            self._in_table_cell += 1
            self._push_buffer(tag)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag in self._SKIP_TAGS:
            if self._skip_depth > 0:
                self._skip_depth -= 1
            return
        if self._skip_depth > 0:
            return

        if tag in self._HEADING_TAGS:
            content = self._pop_buffer(tag)
            if content is not None:
                cleaned = re.sub(r"\s+", " ", content).strip()
                if cleaned:
                    level = int(tag[1])
                    self._write(f"\n\n{'#' * level} {cleaned}\n\n")
        elif tag == "p":
            content = self._pop_buffer("p")
            if content is not None:
                cleaned = content.strip()
                if cleaned:
                    if self._in_table_cell > 0 or self._in_li > 0:
                        self._write(cleaned + "\n")
                    else:
                        self._write(f"\n\n{cleaned}\n\n")
        elif tag in self._BOLD_TAGS:
            if self._in_pre == 0 and self._in_code == 0:
                content = self._pop_buffer(tag)
                if content is not None:
                    self._write(self._wrap_inline_emphasis(content, "**"))
        elif tag in self._ITALIC_TAGS:
            if self._in_pre == 0 and self._in_code == 0:
                content = self._pop_buffer(tag)
                if content is not None:
                    self._write(self._wrap_inline_emphasis(content, "*"))
        elif tag == "pre":
            if self._in_pre > 0:
                self._in_pre -= 1
            content = self._pop_buffer("pre")
            if content is not None:
                code_body = content.strip("\r\n")
                fence = "````" if "```" in code_body else "```"
                self._write(f"\n\n{fence}\n{code_body}\n{fence}\n\n")
        elif tag == "code":
            if self._in_pre == 0:
                if self._in_code > 0:
                    self._in_code -= 1
                content = self._pop_buffer("code")
                if content is not None and content != "":
                    if "`" in content:
                        self._write(f"`` {content} ``")
                    else:
                        self._write(f"`{content}`")
        elif tag == "blockquote":
            if self._in_blockquote > 0:
                self._in_blockquote -= 1
            content = self._pop_buffer("blockquote")
            if content is not None:
                cleaned = re.sub(r"\n{3,}", "\n\n", content.strip())
                if cleaned:
                    quoted_lines = [
                        f"> {line.strip()}" if line.strip() else ">"
                        for line in cleaned.splitlines()
                    ]
                    self._write("\n\n" + "\n".join(quoted_lines) + "\n\n")
        elif tag == "a":
            href = self._link_stack.pop() if self._link_stack else ""
            content = self._pop_buffer("a")
            if content is not None:
                text = content.strip()
                if not text:
                    return
                if href and text != href:
                    self._write(f"[{text}]({href})")
                else:
                    self._write(text)
        elif tag == "li":
            if self._in_li > 0:
                self._in_li -= 1
            if self._list_stack:
                self._list_stack[-1]["in_item"] = False
            content = self._pop_buffer("li")
            if content is not None:
                depth = max(0, len(self._list_stack) - 1)
                indent = "  " * depth
                child_indent = "  " * (depth + 1)
                if self._list_stack and self._list_stack[-1]["type"] == "ol":
                    marker = f"{self._list_stack[-1]['counter']}. "
                else:
                    marker = "- "

                raw_lines = content.strip("\n").splitlines()
                out_lines: List[str] = []
                first_emitted = False
                for raw_line in raw_lines:
                    if not raw_line.strip():
                        continue
                    if raw_line.startswith(child_indent):
                        if not first_emitted:
                            out_lines.append(f"{indent}{marker}")
                            first_emitted = True
                        out_lines.append(raw_line)
                    elif not first_emitted:
                        out_lines.append(f"{indent}{marker}{raw_line.strip()}")
                        first_emitted = True
                    else:
                        out_lines.append(f"{indent}  {raw_line.strip()}")
                if out_lines:
                    self._write("\n".join(out_lines) + "\n")
        elif tag in ("ul", "ol"):
            if self._list_stack:
                self._list_stack.pop()
            if not self._list_stack:
                self._write("\n")
        elif tag in ("td", "th"):
            if self._in_table_cell > 0:
                self._in_table_cell -= 1
            content = self._pop_buffer(tag)
            if content is not None:
                cell_text = re.sub(r"\s+", " ", content).strip()
                cell_text = cell_text.replace("|", r"\|")
                if self._table_stack and self._table_stack[-1]:
                    self._table_stack[-1][-1].append(cell_text)
        elif tag == "table":
            self._pop_buffer("table")
            if self._table_stack:
                rows = [r for r in self._table_stack.pop() if r]
                if rows:
                    max_cols = max(len(r) for r in rows)
                    if max_cols > 0:
                        padded_rows = [
                            row + [""] * (max_cols - len(row))
                            for row in rows
                        ]
                        table_lines = [
                            "| " + " | ".join(padded_rows[0]) + " |",
                            "| " + " | ".join(["---"] * max_cols) + " |",
                        ]
                        for data_row in padded_rows[1:]:
                            table_lines.append("| " + " | ".join(data_row) + " |")
                        self._write("\n\n" + "\n".join(table_lines) + "\n\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        text = data.replace("\xa0", " ")
        if self._in_pre > 0 or self._in_code > 0:
            self._write(text)
            return
        # Ignora espaços/quebras puras entre elementos de bloco em listas e tabelas
        if not text.strip() and (
            (self._list_stack and not self._list_stack[-1]["in_item"])
            or (self._table_stack and self._in_table_cell == 0)
        ):
            return
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        # Evita ruído de espaços/quebras soltas entre tags HTML de bloco
        normalized = re.sub(r"[ \t\n]+", " ", text)
        self._write(normalized)

    def get_markdown(self) -> str:
        # Fecha eventuais buffers residuais de HTML malformado
        while len(self._buffers) > 1:
            residual = "".join(self._buffers.pop())
            self._buffers[-1].append(residual)
        raw = "".join(self._buffers[0])
        # Remove espaços em branco em linhas vazias sem alterar indentação de listas/código
        cleaned_lines = [
            "" if not line.strip() else line.rstrip()
            for line in raw.splitlines()
        ]
        md = "\n".join(cleaned_lines)
        md = re.sub(r"\n{3,}", "\n\n", md)
        return md.strip()


def convert_html_to_markdown(html_text: str) -> str:
    if not html_text:
        return ""
    parser = _HtmlToMarkdownParser()
    parser.feed(html_text)
    parser.close()
    return parser.get_markdown()


def extract_docx_content(docx_bytes: bytes, filename: str) -> Dict[str, Any]:
    """
    Processa o DOCX original através do Mammoth, extraindo imagens para disco
    e gerando Markdown estruturado, alertas de perda de formatação e metadados.
    """
    sha256 = calculate_sha256(docx_bytes)
    size_bytes = len(docx_bytes)
    file_token = str(uuid.uuid4())

    # Salva temporariamente o arquivo original
    temp_path = STORAGE_TEMP_DIR / f"{file_token}.docx"
    with open(temp_path, "wb") as f:
        f.write(docx_bytes)

    # Extrator customizado de imagens embutidas do DOCX
    extracted_images = []

    def convert_image(image):
        with image.open() as image_bytes:
            data = image_bytes.read()
            ext = image.content_type.split("/")[-1].lower() if "/" in image.content_type else "png"
            if ext not in ["png", "jpeg", "jpg", "gif", "webp"]:
                ext = "png"
            img_id = str(uuid.uuid4())
            img_filename = f"{img_id}.{ext}"
            img_path = STORAGE_MEDIA_DIR / img_filename
            with open(img_path, "wb") as img_file:
                img_file.write(data)

            extracted_images.append({
                "id": img_id,
                "filename": img_filename,
                "mime_type": image.content_type,
                "size_bytes": len(data),
                "sha256": calculate_sha256(data)
            })

            # URL servida pela aplicação
            return {"src": f"/api/media/{img_id}"}

    # Conversão via Mammoth
    buf = io.BytesIO(docx_bytes)
    result = mammoth.convert_to_html(
        buf,
        convert_image=mammoth.images.img_element(convert_image)
    )

    html_content = result.value
    markdown_content = convert_html_to_markdown(html_content)

    # Identifica mensagens e avisos do Mammoth
    warnings: List[str] = [msg.message for msg in result.messages if msg.message]

    if extracted_images:
        warnings.append(f"{len(extracted_images)} imagem(ns) foram extraídas com sucesso e vinculadas.")

    # Adiciona aviso mandatório de governança conforme context.md
    warnings.append("O arquivo DOCX original foi preservado com integridade SHA-256. Este rascunho requer revisão humana antes da publicação.")

    # Sugestão de Título (texto plano limpo, sem entidades HTML ou sintaxe Markdown)
    suggested_title = None
    first_heading = re.search(r"^#\s+(.*?)$", markdown_content, flags=re.M)
    if first_heading:
        raw_title = first_heading.group(1).strip()
        raw_title = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", raw_title)
        raw_title = re.sub(r"\*\*(.*?)\*\*", r"\1", raw_title)
        raw_title = re.sub(r"\*(.*?)\*", r"\1", raw_title)
        raw_title = re.sub(r"`([^`]+)`", r"\1", raw_title)
        suggested_title = html.unescape(raw_title).strip()
    if not suggested_title:
        # Extrai a partir do nome do arquivo
        clean_name = re.sub(r"\.docx$", "", filename, flags=re.I)
        clean_name = clean_name.replace("_", " ").replace("-", " ")
        suggested_title = html.unescape(clean_name).strip().title()

    suggested_slug = slugify(suggested_title)

    return {
        "file_token": file_token,
        "original_filename": filename,
        "sha256": sha256,
        "size_bytes": size_bytes,
        "markdown": markdown_content,
        "warnings": warnings,
        "suggested_title": suggested_title,
        "suggested_slug": suggested_slug,
        "extracted_images": extracted_images
    }
