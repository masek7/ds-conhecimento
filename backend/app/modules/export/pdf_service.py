import io
import re
from pathlib import Path
from typing import List, Optional
from PIL import Image as PILImage, ImageOps
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    KeepTogether, HRFlowable, ListFlowable, ListItem, Image as RLImage
)
from reportlab.pdfgen import canvas

from app.models.entities import Media
from app.modules.importer.service import STORAGE_MEDIA_DIR

class NumberedCanvas(canvas.Canvas):
    """
    Dois passos (two-pass) para calcular o total de páginas dinamicamente
    e desenhar cabeçalhos, rodapés e marca d'água corporativa em todas as páginas.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()

        # Rodapé discreto mantendo apenas a referência de página
        self.setStrokeColor(colors.HexColor("#E2E8F0"))
        self.setLineWidth(0.5)
        self.line(20 * mm, 16 * mm, A4[0] - 20 * mm, 16 * mm)

        self.setFont("Helvetica", 7.5)
        self.setFillColor(colors.HexColor("#64748B"))
        page_str = f"Página {self._pageNumber} de {page_count}"
        self.drawRightString(A4[0] - 20 * mm, 11 * mm, page_str)
        self.restoreState()


_MD_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
_HTML_IMG_RE = re.compile(r'<img\b[^>]*\bsrc=["\']([^"\']+)["\'][^>]*>', re.IGNORECASE)
_HTML_ALT_RE = re.compile(r'\balt=["\']([^"\']*)["\']', re.IGNORECASE)
_MD_LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
_MEDIA_API_RE = re.compile(r"/api/media/([A-Za-z0-9_-]+)")


_XML_AMP_RE = re.compile(r"&(?![a-zA-Z0-9#]+;)")


def _escape_xml_text(text: str) -> str:
    """Escapa caracteres XML reservados (&, <, >) para evitar falhas no parser ReportLab."""
    escaped = _XML_AMP_RE.sub("&amp;", text)
    return escaped.replace("<", "&lt;").replace(">", "&gt;")


def _format_inline_markdown(text: str) -> str:
    """Converte negrito, itálico, código inline e links Markdown para markup ReportLab."""
    code_spans: List[str] = []

    def _stash_code(match: re.Match) -> str:
        idx = len(code_spans)
        code_spans.append(_escape_xml_text(match.group(1)))
        return f"\x00CODE{idx}\x00"

    formatted = re.sub(r"`([^`]+)`", _stash_code, text)
    formatted = _escape_xml_text(formatted)

    def _replace_link(match: re.Match) -> str:
        label = match.group(1).strip()
        url = match.group(2).strip()
        if url.startswith("/api/media/"):
            return f"<b>{label}</b>"
        return f'<u><font color="#1D4ED8">{label}</font></u>'

    formatted = _MD_LINK_RE.sub(_replace_link, formatted)
    formatted = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", formatted)
    formatted = re.sub(r"\*([^*]+)\*", r"<i>\1</i>", formatted)

    for idx, code_text in enumerate(code_spans):
        formatted = formatted.replace(
            f"\x00CODE{idx}\x00",
            f'<font name="Courier" backColor="#F1F5F9">{code_text}</font>',
        )

    return formatted


def _resolve_media_image_path(
    media_url: str,
    db_session,
    doc_id: Optional[str] = None,
) -> Optional[Path]:
    """Resolve uma URL `/api/media/<id>` para o arquivo físico em `STORAGE_MEDIA_DIR`."""
    if not db_session:
        return None
    m = _MEDIA_API_RE.search(media_url)
    if not m:
        return None
    media_id = m.group(1)

    query = db_session.query(Media).filter(Media.id == media_id)
    if doc_id:
        query = query.filter(Media.document_id == doc_id)
    media_record = query.first()
    if media_record and media_record.storage_key:
        candidate = STORAGE_MEDIA_DIR / media_record.storage_key
        if candidate.is_file():
            return candidate

    safe_id = Path(media_id).name
    for fallback in STORAGE_MEDIA_DIR.glob(f"{safe_id}*"):
        if fallback.is_file():
            return fallback
    return None


def _build_image_flowables(
    media_url: str,
    alt_text: str,
    styles: dict,
    db_session,
    doc_id: Optional[str] = None,
) -> List:
    """Carrega, orienta e redimensiona proporcionalmente a imagem para caber na página A4."""
    img_path = _resolve_media_image_path(media_url, db_session, doc_id)
    if not img_path:
        label = alt_text.strip() or "Imagem"
        return [
            Paragraph(
                f'<i><font color="#64748B">[Imagem indisponível: {label}]</font></i>',
                styles["Body"],
            ),
            Spacer(1, 2 * mm),
        ]

    try:
        with PILImage.open(img_path) as raw_img:
            pil_img = ImageOps.exif_transpose(raw_img)
            if pil_img.mode not in ("RGB", "RGBA"):
                pil_img = pil_img.convert("RGBA" if "A" in pil_img.getbands() else "RGB")
            orig_w_px, orig_h_px = pil_img.size
            img_buffer = io.BytesIO()
            pil_img.save(img_buffer, format="PNG")
            img_buffer.seek(0)
    except Exception:
        label = alt_text.strip() or "Imagem"
        return [
            Paragraph(
                f'<i><font color="#64748B">[Não foi possível renderizar a imagem: {label}]</font></i>',
                styles["Body"],
            ),
            Spacer(1, 2 * mm),
        ]

    if orig_w_px <= 0 or orig_h_px <= 0:
        return []

    max_w = A4[0] - 40 * mm
    max_h = 195 * mm
    # Converte pixels (96 DPI padrão de tela) para pontos PDF (72 DPI)
    nat_w = orig_w_px * 0.75
    nat_h = orig_h_px * 0.75
    scale = min(max_w / nat_w, max_h / nat_h, 1.0)
    draw_w = nat_w * scale
    draw_h = nat_h * scale

    rl_img = RLImage(img_buffer, width=draw_w, height=draw_h)
    rl_img.hAlign = "CENTER"
    return [Spacer(1, 2 * mm), rl_img, Spacer(1, 3 * mm)]


def parse_markdown_to_flowables(
    md_text: str,
    styles: dict,
    db_session=None,
    doc_id: Optional[str] = None,
    skip_initial_title: Optional[str] = None,
) -> List:
    """
    Converte Markdown em elementos Flowables do ReportLab mantendo a tipografia
    e hierarquia do DS Conhecimento Black Edition, incluindo imagens e anexos.
    """
    flowables = []
    lines = md_text.splitlines()
    i = 0
    seen_first_block = False

    while i < len(lines):
        line = lines[i].rstrip()

        # Linha em branco
        if not line.strip():
            if seen_first_block:
                flowables.append(Spacer(1, 3 * mm))
            i += 1
            continue

        # Linha horizontal
        if re.match(r"^---+$", line.strip()):
            seen_first_block = True
            flowables.append(Spacer(1, 2 * mm))
            flowables.append(HRFlowable(width="100%", thickness=0.8, color=colors.HexColor("#E2E8F0"), spaceAfter=4*mm))
            i += 1
            continue

        # Headings
        if line.startswith("# "):
            text = line[2:].strip()
            normalized_heading = re.sub(r"[*_`]+", "", text).strip().casefold()
            normalized_title = (
                re.sub(r"[*_`]+", "", skip_initial_title).strip().casefold()
                if skip_initial_title
                else ""
            )
            if not seen_first_block and normalized_title and normalized_heading == normalized_title:
                seen_first_block = True
                i += 1
                continue
            seen_first_block = True
            flowables.append(Paragraph(_format_inline_markdown(text), styles["DocHeading1"]))
            i += 1
            continue
        elif line.startswith("## "):
            seen_first_block = True
            text = line[3:].strip()
            flowables.append(Paragraph(_format_inline_markdown(text), styles["DocHeading2"]))
            i += 1
            continue
        elif line.startswith("### "):
            seen_first_block = True
            text = line[4:].strip()
            flowables.append(Paragraph(_format_inline_markdown(text), styles["DocHeading3"]))
            i += 1
            continue

        seen_first_block = True

        # Blockquote / Callout
        if line.startswith(">"):
            quote_lines = []
            while i < len(lines) and lines[i].startswith(">"):
                quote_lines.append(_format_inline_markdown(lines[i].lstrip("> ").strip()))
                i += 1
            quote_text = "<br/>".join(quote_lines)

            p = Paragraph(quote_text, styles["CalloutText"])
            table = Table([[p]], colWidths=[A4[0] - 40 * mm])
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
                ("LINEBEFORE", (0, 0), (0, -1), 3.0, colors.HexColor("#0F172A")),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]))
            flowables.append(table)
            flowables.append(Spacer(1, 3 * mm))
            continue

        # Tabelas Markdown
        if "|" in line and (line.startswith("|") or lines[i].count("|") >= 2):
            table_rows = []
            while i < len(lines) and "|" in lines[i]:
                row_str = lines[i].strip()
                # Pula linha separadora |---|---|
                if re.match(r"^\|(?:\s*:?-+:?\s*\|)+$", row_str):
                    i += 1
                    continue
                cells = [c.strip() for c in row_str.split("|")[1:-1]]
                if cells:
                    table_rows.append(cells)
                i += 1

            if table_rows:
                num_cols = len(table_rows[0])
                total_w = A4[0] - 40 * mm
                col_w = total_w / num_cols

                formatted_rows = []
                for row_idx, row in enumerate(table_rows):
                    f_row = []
                    style_to_use = styles["TableHeader"] if row_idx == 0 else styles["TableCell"]
                    for cell in row:
                        cell_fmt = _format_inline_markdown(cell)
                        f_row.append(Paragraph(cell_fmt, style_to_use))
                    formatted_rows.append(f_row)

                t = Table(formatted_rows, colWidths=[col_w] * num_cols)
                t.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F1F5F9")),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                    ("BOX", (0, 0), (-1, -1), 1.0, colors.HexColor("#0F172A")),
                ]))
                flowables.append(t)
                flowables.append(Spacer(1, 3 * mm))
            continue

        # Listas com marcadores
        if re.match(r"^\s*[-*]\s+", line):
            list_items = []
            while i < len(lines) and re.match(r"^\s*[-*]\s+", lines[i]):
                raw_item = re.sub(r"^\s*[-*]\s+", "", lines[i]).strip()
                raw_item = _format_inline_markdown(raw_item)
                p = Paragraph(f"• &nbsp; {raw_item}", styles["Body"])
                list_items.append(p)
                i += 1
            for li in list_items:
                flowables.append(li)
            flowables.append(Spacer(1, 2 * mm))
            continue

        # Imagens Markdown (![alt](url)) ou HTML (<img src="...">)
        if _MD_IMAGE_RE.search(line) or _HTML_IMG_RE.search(line):
            normalized_line = _HTML_IMG_RE.sub(
                lambda m: f"![{(_HTML_ALT_RE.search(m.group(0)).group(1) if _HTML_ALT_RE.search(m.group(0)) else 'Imagem')}]({m.group(1)})",
                line,
            )
            cursor = 0
            for match in _MD_IMAGE_RE.finditer(normalized_line):
                before_text = normalized_line[cursor:match.start()].strip()
                if before_text:
                    flowables.append(Paragraph(_format_inline_markdown(before_text), styles["Body"]))
                alt_text = match.group(1)
                img_url = match.group(2)
                flowables.extend(_build_image_flowables(img_url, alt_text, styles, db_session, doc_id))
                cursor = match.end()
            after_text = normalized_line[cursor:].strip()
            if after_text:
                flowables.append(Paragraph(_format_inline_markdown(after_text), styles["Body"]))
            i += 1
            continue

        # Parágrafo normal
        para_text = _format_inline_markdown(line)
        flowables.append(Paragraph(para_text, styles["Body"]))
        i += 1

    return flowables


def generate_document_pdf(doc, version, department, category, db_session) -> bytes:
    """
    Gera o buffer binário do PDF oficial corporativo com base nos metadados do documento
    e na versão especificada.
    """
    buffer = io.BytesIO()

    doc_template = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=22 * mm,
        bottomMargin=22 * mm
    )

    base_styles = getSampleStyleSheet()

    styles = {
        "BrandHeader": ParagraphStyle(
            "BrandHeader",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=12,
            textColor=colors.HexColor("#0F172A")
        ),
        "BrandSub": ParagraphStyle(
            "BrandSub",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=7.5,
            leading=9,
            textColor=colors.HexColor("#64748B")
        ),
        "DocTitle": ParagraphStyle(
            "DocTitle",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=18,
            leading=22,
            textColor=colors.HexColor("#0F172A"),
            spaceAfter=4 * mm
        ),
        "DocHeading1": ParagraphStyle(
            "DocHeading1",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=14,
            leading=18,
            textColor=colors.HexColor("#0F172A"),
            spaceBefore=6 * mm,
            spaceAfter=2 * mm,
            keepWithNext=True
        ),
        "DocHeading2": ParagraphStyle(
            "DocHeading2",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=colors.HexColor("#334155"),
            spaceBefore=4 * mm,
            spaceAfter=2 * mm,
            keepWithNext=True
        ),
        "DocHeading3": ParagraphStyle(
            "DocHeading3",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10,
            leading=13,
            textColor=colors.HexColor("#334155"),
            spaceBefore=3 * mm,
            spaceAfter=1 * mm,
            keepWithNext=True
        ),
        "Body": ParagraphStyle(
            "Body",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor("#1E293B"),
            spaceAfter=2 * mm
        ),
        "CalloutText": ParagraphStyle(
            "CalloutText",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=13,
            textColor=colors.HexColor("#1E293B")
        ),
        "TableHeader": ParagraphStyle(
            "TableHeader",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#0F172A")
        ),
        "TableCell": ParagraphStyle(
            "TableCell",
            parent=base_styles["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#1E293B")
        ),
        "MetaLabel": ParagraphStyle(
            "MetaLabel",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=7.5,
            leading=9,
            textColor=colors.HexColor("#64748B")
        ),
        "MetaValue": ParagraphStyle(
            "MetaValue",
            parent=base_styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=10.5,
            textColor=colors.HexColor("#0F172A")
        )
    }

    elements = []

    # Título do Documento
    elements.append(Paragraph(_escape_xml_text(doc.title), styles["DocTitle"]))
    elements.append(Spacer(1, 3 * mm))

    # =========================================================================
    # CORPO DO DOCUMENTO (MARKDOWN PARSING)
    # =========================================================================
    content_flowables = parse_markdown_to_flowables(
        version.content_markdown,
        styles,
        db_session=db_session,
        doc_id=doc.id,
        skip_initial_title=doc.title,
    )
    elements.extend(content_flowables)

    # Constrói documento com NumberedCanvas
    doc_template.build(elements, canvasmaker=NumberedCanvas)

    buffer.seek(0)
    return buffer.getvalue()
