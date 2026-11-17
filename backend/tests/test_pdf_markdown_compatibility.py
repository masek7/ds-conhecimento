from datetime import datetime, timezone
from types import SimpleNamespace
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Table, Paragraph
from app.modules.export.pdf_service import (
    generate_document_pdf,
    parse_markdown_to_flowables,
)


def _build_pdf_styles():
    base_styles = getSampleStyleSheet()
    return {
        "DocHeading1": ParagraphStyle("DocHeading1", parent=base_styles["Heading1"]),
        "DocHeading2": ParagraphStyle("DocHeading2", parent=base_styles["Heading2"]),
        "DocHeading3": ParagraphStyle("DocHeading3", parent=base_styles["Heading3"]),
        "Body": ParagraphStyle("Body", parent=base_styles["Normal"]),
        "CalloutText": ParagraphStyle("CalloutText", parent=base_styles["Normal"]),
        "TableHeader": ParagraphStyle("TableHeader", parent=base_styles["Normal"]),
        "TableCell": ParagraphStyle("TableCell", parent=base_styles["Normal"]),
    }


def test_pdf_generator_compatibility_with_tiptap3_hardbreak_and_callouts():
    """
    Valida que o Markdown serializado pelo motor Tiptap 3 (@tiptap/markdown)
    com override de HardBreak ('  \\n') e decodificação de '&' é processado pelo
    ReportLab (pdf_service.py) sem barras invertidas literais ('\\') nem '&amp;'
    duplamente escapado.
    """
    tiptap_serialized_md = (
        "# POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal\n\n"
        "> **Sistema:** ERP Corporativo (Módulo Fiscal / Estoque)  \n"
        "> **Responsável:** Controladoria & TI\n\n"
        "---\n\n"
        "## 1. Objetivo\n\n"
        "Padronizar a rotina de virada de mês no ERP."
    )

    styles = _build_pdf_styles()
    flowables = parse_markdown_to_flowables(tiptap_serialized_md, styles)

    # Localiza a tabela de Callout gerada pelo ReportLab
    callout_tables = [f for f in flowables if isinstance(f, Table)]
    assert len(callout_tables) == 1

    callout_paragraph = callout_tables[0]._cellvalues[0][0]
    assert isinstance(callout_paragraph, Paragraph)
    assert "<b>Sistema:</b> ERP Corporativo (Módulo Fiscal / Estoque)<br/><b>Responsável:</b> Controladoria &amp; TI" in callout_paragraph.text
    assert "Controladoria & TI" in callout_paragraph.getPlainText()
    assert "\\" not in callout_paragraph.text
    assert "&amp;amp;" not in callout_paragraph.text


def test_pdf_generator_compatibility_with_tiptap3_tables_images_and_real_sops():
    """
    Valida a geração binária completa do PDF (%PDF-1.4) para documentos contendo
    HardBreak, blocos de imagem CorporateImage (/api/media/*), tabelas GFM e callouts
    após round-trip no Tiptap 3.
    """
    tiptap_composite_md = """# POP-INFRA-014: Contingência e Failover de Banco de Dados Primário

> **Sistema:** Cluster PostgreSQL Corporativo (Produção)  
> **Responsável:** Engenharia de Confiabilidade & DBA  
> **RTO Alvo:** 15 minutos | **RPO Alvo:** < 30 segundos

---

## 1. Critérios de Acionamento

O procedimento de failover manual somente deve ser iniciado quando o nó primário apresentar indisponibilidade confirmada por mais de **5 minutos consecutivos**.

![Topologia do Cluster HA](/api/media/topologia-postgres-ha.png)

---

## 2. Tabela de Nós e Endereçamento Anonimizado

| Função do Nó | Hostname Interno | Porta | Modo de Replicação |
| --- | --- | --- | --- |
| Primário (Escrita) | `db-prod-primary.corp.internal` | `5432` | Origem WAL |
| Réplica Síncrona 01 | `db-prod-sync01.corp.internal` | `5432` | `synchronous_commit = on` |
| Réplica de Leitura 02 | `db-prod-read02.corp.internal` | `5432` | Assíncrono (Relatórios) |
"""

    doc = SimpleNamespace(
        id=14,
        title="POP-INFRA-014: Contingência e Failover de Banco de Dados Primário",
        slug="pop-infra-014-contingencia-db",
        status="published",
    )
    version = SimpleNamespace(
        version_number=2,
        content_markdown=tiptap_composite_md,
        created_at=datetime(2026, 11, 11, 12, 0, tzinfo=timezone.utc),
    )
    department = SimpleNamespace(name="Tecnologia da Informação")
    category = SimpleNamespace(name="Segurança da Informação")

    pdf_bytes = generate_document_pdf(doc, version, department, category, db_session=None)

    assert isinstance(pdf_bytes, bytes)
    assert pdf_bytes.startswith(b"%PDF-")
    assert len(pdf_bytes) > 2000
