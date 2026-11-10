import os
import re
import io
import uuid
import hashlib
from pathlib import Path
from typing import Dict, Any, List, Tuple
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


def convert_html_to_markdown(html_text: str) -> str:
    md = html_text

    # Cabeçalhos
    md = re.sub(r"<h1>(.*?)</h1>", r"\n# \1\n", md, flags=re.I)
    md = re.sub(r"<h2>(.*?)</h2>", r"\n## \1\n", md, flags=re.I)
    md = re.sub(r"<h3>(.*?)</h3>", r"\n### \1\n", md, flags=re.I)

    # Formatação básica
    md = re.sub(r"<strong>(.*?)</strong>", r"**\1**", md, flags=re.I)
    md = re.sub(r"<b>(.*?)</b>", r"**\1**", md, flags=re.I)
    md = re.sub(r"<em>(.*?)</em>", r"*\1*", md, flags=re.I)
    md = re.sub(r"<i>(.*?)</i>", r"*\1*", md, flags=re.I)

    # Citações / Callouts
    md = re.sub(r"<blockquote>(.*?)</blockquote>", r"\n> \1\n", md, flags=re.I)

    # Tabelas para padrão GFM
    def convert_table(match):
        table_content = match.group(1)
        rows = re.findall(r"<tr>(.*?)</tr>", table_content, flags=re.I | re.S)
        if not rows:
            return ""
        result = ["\n"]
        for idx, row in enumerate(rows):
            cells = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, flags=re.I | re.S)
            cleaned = [re.sub(r"<[^>]+>", "", c).strip() for c in cells]
            if not cleaned:
                continue
            result.append("| " + " | ".join(cleaned) + " |")
            if idx == 0:
                result.append("| " + " | ".join(["---"] * len(cleaned)) + " |")
        result.append("\n")
        return "\n".join(result)

    md = re.sub(r"<table>(.*?)</table>", convert_table, md, flags=re.I | re.S)

    # Listas
    md = re.sub(r"<li><p>(.*?)</p></li>", r"- \1\n", md, flags=re.I)
    md = re.sub(r"<li>(.*?)</li>", r"- \1\n", md, flags=re.I)
    md = re.sub(r"<ul>([\s\S]*?)</ul>", r"\n\1\n", md, flags=re.I)
    md = re.sub(r"<ol>([\s\S]*?)</ol>", r"\n\1\n", md, flags=re.I)

    # Parágrafos e quebras
    md = re.sub(r"<p>(.*?)</p>", r"\n\1\n", md, flags=re.I)
    md = re.sub(r"<br\s*/?>", r"\n", md, flags=re.I)

    # Remove tags residuais mantendo texto e imagens
    md = re.sub(r"<(?!img)[^>]+>", "", md)

    # Converte tags de imagem HTML em Markdown: <img src="..." alt="..." />
    def convert_img(match):
        tag = match.group(0)
        src_match = re.search(r'src=["\']([^"\']+)["\']', tag)
        alt_match = re.search(r'alt=["\']([^"\']*)["\']', tag)
        src = src_match.group(1) if src_match else ""
        alt = alt_match.group(1) if alt_match else "Imagem extraída do DOCX"
        return f"\n![{alt}]({src})\n"

    md = re.sub(r"<img[^>]*>", convert_img, md, flags=re.I)

    # Limpeza de linhas em branco excessivas
    md = re.sub(r"\n{3,}", "\n\n", md)
    return md.strip()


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

    # Sugestão de Título
    suggested_title = None
    first_heading = re.search(r"^#\s+(.*?)$", markdown_content, flags=re.M)
    if first_heading:
        suggested_title = first_heading.group(1).strip()
    else:
        # Extrai a partir do nome do arquivo
        clean_name = re.sub(r"\.docx$", "", filename, flags=re.I)
        clean_name = clean_name.replace("_", " ").replace("-", " ")
        suggested_title = clean_name.strip().title()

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
