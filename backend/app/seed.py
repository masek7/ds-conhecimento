from sqlalchemy.orm import Session
from app.core.database import SessionLocal, engine, Base
from app.core.security import hash_password
from app.models.entities import (
    User, Department, DepartmentMembership, Role, Permission,
    UserRoleAssignment, Category, Document, DocumentVersion,
    Tag, Comment, AuditLog, Media, DocumentPermission,
    DocumentLock, DocumentEditQueue, DocumentViewer, DocumentDraft, document_tags, role_permissions,
)

def seed_database():
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()

    # Se já existir, limpa dados antigos em ordem segura para FKs (SQLite foreign_keys=ON)
    db.query(AuditLog).delete()
    db.query(DocumentViewer).delete()
    db.query(DocumentDraft).delete()
    db.query(DocumentEditQueue).delete()
    db.query(DocumentLock).delete()
    db.query(Comment).delete()
    db.query(Media).delete()
    db.query(DocumentPermission).delete()
    db.execute(document_tags.delete())
    db.query(Document).update({Document.published_version_id: None})
    db.query(DocumentVersion).delete()
    db.query(Document).delete()
    db.query(Tag).delete()
    db.query(Category).delete()
    db.query(UserRoleAssignment).delete()
    db.query(DepartmentMembership).delete()
    db.execute(role_permissions.delete())
    db.query(Role).delete()
    db.query(Permission).delete()
    db.query(User).delete()
    db.query(Department).delete()
    db.commit()

    # 1. Permissões
    perms_data = [
        ("admin.all", "Acesso irrestrito a todas as funções e configurações"),
        ("doc.view", "Visualizar documentos publicados aos quais possui acesso"),
        ("doc.create", "Criar novos rascunhos de documentos"),
        ("doc.edit", "Editar rascunhos de documentos no seu escopo"),
        ("doc.review", "Avaliar e solicitar ajustes em documentos submetidos para revisão"),
        ("doc.publish", "Aprovar e publicar versões de documentos"),
        ("doc.archive", "Arquivar documentos obsoletos"),
        ("dept.manage", "Gerenciar membros e configurações do departamento"),
    ]
    perms = {}
    for key, desc in perms_data:
        p = Permission(key=key, description=desc)
        db.add(p)
        perms[key] = p

    db.flush()

    # 2. Papéis
    admin_role = Role(name="Administrador", description="Administração global do sistema", is_system=True)
    admin_role.permissions.extend(perms.values())

    gestor_role = Role(name="Gestor de Departamento", description="Gestão de documentos e equipe do departamento", is_system=True)
    gestor_role.permissions.extend([
        perms["doc.view"], perms["doc.create"], perms["doc.edit"],
        perms["doc.review"], perms["doc.publish"], perms["doc.archive"], perms["dept.manage"]
    ])

    editor_role = Role(name="Editor", description="Criação e edição de rascunhos", is_system=True)
    editor_role.permissions.extend([perms["doc.view"], perms["doc.create"], perms["doc.edit"]])

    revisor_role = Role(name="Revisor", description="Revisão e homologação de documentos", is_system=True)
    revisor_role.permissions.extend([perms["doc.view"], perms["doc.review"]])

    leitor_role = Role(name="Leitor", description="Consulta de documentos autorizados", is_system=True)
    leitor_role.permissions.extend([perms["doc.view"]])

    for r in [admin_role, gestor_role, editor_role, revisor_role, leitor_role]:
        db.add(r)

    db.flush()

    # 3. Departamentos
    dept_ti = Department(name="Tecnologia da Informação", slug="ti", description="Infraestrutura, Segurança e Sistemas Corporativos")
    dept_rh = Department(name="Recursos Humanos", slug="rh", description="Gestão de Pessoas, Onboarding e Benefícios")
    dept_fin = Department(name="Financeiro & Controladoria", slug="financeiro", description="Contabilidade, Contas a Pagar/Receber e Planejamento")
    dept_op = Department(name="Operações & Logística", slug="operacoes", description="Atendimento, Logística e Processos")

    for d in [dept_ti, dept_rh, dept_fin, dept_op]:
        db.add(d)

    db.flush()

    # 4. Usuários
    pwd = hash_password("Demo1234!")

    u_admin = User(username="admin", display_name="Carlos Silva (Administrador)", email="carlos.silva@empresa.com", password_hash=pwd)
    u_gestor_ti = User(username="mariana.costa", display_name="Mariana Costa (Gestora TI)", email="mariana.costa@empresa.com", password_hash=pwd)
    u_gestor_rh = User(username="fernanda.souza", display_name="Fernanda Souza (Gestora RH)", email="fernanda.souza@empresa.com", password_hash=pwd)
    u_editor_ti = User(username="lucas.mendes", display_name="Lucas Mendes (Editor TI)", email="lucas.mendes@empresa.com", password_hash=pwd)
    u_revisor_rh = User(username="renata.alves", display_name="Renata Alves (Revisora RH)", email="renata.alves@empresa.com", password_hash=pwd)
    u_leitor = User(username="joao.santos", display_name="João Santos (Leitor Geral)", email="joao.santos@empresa.com", password_hash=pwd)

    for u in [u_admin, u_gestor_ti, u_gestor_rh, u_editor_ti, u_revisor_rh, u_leitor]:
        db.add(u)

    db.flush()

    # Atribuições
    db.add(DepartmentMembership(user_id=u_admin.id, department_id=dept_ti.id))
    db.add(UserRoleAssignment(user_id=u_admin.id, role_id=admin_role.id, department_id=None))

    db.add(DepartmentMembership(user_id=u_gestor_ti.id, department_id=dept_ti.id))
    db.add(UserRoleAssignment(user_id=u_gestor_ti.id, role_id=gestor_role.id, department_id=dept_ti.id))

    db.add(DepartmentMembership(user_id=u_gestor_rh.id, department_id=dept_rh.id))
    db.add(UserRoleAssignment(user_id=u_gestor_rh.id, role_id=gestor_role.id, department_id=dept_rh.id))

    db.add(DepartmentMembership(user_id=u_editor_ti.id, department_id=dept_ti.id))
    db.add(UserRoleAssignment(user_id=u_editor_ti.id, role_id=editor_role.id, department_id=dept_ti.id))

    db.add(DepartmentMembership(user_id=u_revisor_rh.id, department_id=dept_rh.id))
    db.add(UserRoleAssignment(user_id=u_revisor_rh.id, role_id=revisor_role.id, department_id=dept_rh.id))

    db.add(DepartmentMembership(user_id=u_leitor.id, department_id=dept_op.id))
    db.add(UserRoleAssignment(user_id=u_leitor.id, role_id=leitor_role.id, department_id=None))

    # 5. Categorias e Segmentos de Sistemas Corporativos (ADR-005)
    # Globais
    cat_corp = Category(name="Políticas Corporativas Gerais", slug="politicas-corporativas", department_id=None)
    cat_sec = Category(name="Segurança da Informação", slug="seguranca-informacao", department_id=dept_ti.id)
    
    # Segmentos / Sistemas específicos sob TI
    cat_erp = Category(name="ERP Corporativo (SAP / Protheus)", slug="erp-corporativo", department_id=dept_ti.id)
    cat_crm = Category(name="CRM & Gestão Comercial", slug="crm-vendas", department_id=dept_ti.id)
    cat_portal_rh = Category(name="Portal do Colaborador & Ponto", slug="portal-colaborador", department_id=dept_ti.id)
    
    # Segmentos sob RH
    cat_rh_onboard = Category(name="Integração & Treinamento", slug="onboarding", department_id=dept_rh.id)
    cat_rh_benef = Category(name="Benefícios & Jornada", slug="beneficios", department_id=dept_rh.id)
    
    # Segmentos sob Financeiro
    cat_fin_reemb = Category(name="Prestação de Contas & Reembolsos", slug="prestacao-contas", department_id=dept_fin.id)

    cats = [cat_corp, cat_sec, cat_erp, cat_crm, cat_portal_rh, cat_rh_onboard, cat_rh_benef, cat_fin_reemb]
    for c in cats:
        db.add(c)

    db.flush()

    # 6. Tags
    tag_critico = Tag(name="Crítico", slug="critico")
    tag_erp = Tag(name="ERP", slug="erp")
    tag_crm = Tag(name="CRM", slug="crm")
    tag_rh = Tag(name="RH", slug="rh")
    tag_financeiro = Tag(name="Financeiro", slug="financeiro")
    tag_seguranca = Tag(name="Segurança", slug="seguranca")
    tag_iso = Tag(name="ISO-27001", slug="iso-27001")

    for t in [tag_critico, tag_erp, tag_crm, tag_rh, tag_financeiro, tag_seguranca, tag_iso]:
        db.add(t)

    db.flush()

    # Helper para criar docs
    def create_doc(title, slug, desc, dept, cat, owner, status, v_num, md, summary, tags_list):
        doc = Document(
            title=title, slug=slug, description=desc,
            department_id=dept.id, category_id=cat.id if cat else None,
            owner_user_id=owner.id, status=status
        )
        doc.tags.extend(tags_list)
        db.add(doc)
        db.flush()

        ver = DocumentVersion(
            document_id=doc.id, version_number=v_num, title_snapshot=title,
            content_markdown=md, change_summary=summary, created_by=owner.id
        )
        db.add(ver)
        db.flush()
        if status == "published":
            doc.published_version_id = ver.id
        return doc

    # --- SISTEMA 1: ERP CORPORATIVO ---
    create_doc(
        "POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal",
        "fechamento-mensal-estoque-erp",
        "Procedimento operacional para encerramento do período fiscal e reconciliação de almoxarifado no ERP.",
        dept_ti, cat_erp, u_gestor_ti, "published", 2,
        """# POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal

> **Sistema:** ERP Corporativo (Módulo Fiscal / Estoque)  
> **Responsável:** Controladoria & TI

---

## 1. Objetivo
Padronizar a rotina de virada de mês no ERP, assegurando conciliação entre movimentações físicas de inventário e os registros contábeis.

---

## 2. Pré-requisitos
1. Bloqueio temporário de emissão de novas notas fiscais de entrada às 18h00 do último dia útil.
2. Homologação das transferências entre filiais pendentes na fila de processamento.

---

## 3. Passo a Passo no Sistema
1. Acessar o menu `Módulos > Fiscal > Rotinas Mensais > Conciliação de Inventário`.
2. Selecionar o período de apuração e executar a rotina de cálculo em modo simulação.
3. Validar se a divergência monetária calculada é inferior a 0,02%.
4. Confirmar o encerramento do período e emitir o relatório contábil assinado digitalmente.
""",
        "Atualizado com a nova alíquota e validação automática de inventário.",
        [tag_erp, tag_critico, tag_financeiro]
    )

    create_doc(
        "POP-ERP-002: Cadastro e Homologação Tributária de Fornecedores",
        "cadastro-fornecedores-homologacao-erp",
        "Diretrizes para cadastro de novos parceiros comerciais, consulta de Sintegra e parametrização fiscal no ERP.",
        dept_ti, cat_erp, u_editor_ti, "published", 1,
        """# POP-ERP-002: Cadastro e Homologação de Fornecedores

## 1. Finalidade
Evitar inconsistências fiscais e autuações tributárias decorrentes de cadastros de terceiros incompletos ou em situação irregular no Sintegra.

## 2. Fluxo de Validação
1. Obter cartão CNPJ atualizado e Certidão Negativa de Débitos (CND).
2. Consultar situação cadastral na SEFAZ de origem.
3. Preencher o formulário no ERP no caminho `Compras > Cadastros > Fornecedores`.
4. Vincular o código de tributação conforme o regime tributário declarado (Simples Nacional, Lucro Presumido ou Real).
""",
        "Homologação inicial para a equipe de suprimentos.",
        [tag_erp]
    )

    create_doc(
        "POP-ERP-003: Alçadas de Aprovação de Pedidos de Compra",
        "alcadas-aprovacao-compras-erp",
        "Tabela de limites de aprovação hierárquica e fluxo de liberação de pedidos no ERP.",
        dept_ti, cat_erp, u_gestor_ti, "published", 1,
        """# POP-ERP-003: Alçadas de Aprovação de Compras

| Faixa de Valor (R$) | Aprovador Obrigatório | Prazo de Resposta |
|---|---|---|
| Até R$ 5.000,00 | Coordenador Direto | 24 horas |
| De R$ 5.001 a R$ 25.000 | Gestor do Departamento | 48 horas |
| Acima de R$ 25.000 | Diretoria Executiva | 3 dias úteis |
""",
        "Tabela de alçadas em vigor.",
        [tag_erp, tag_critico]
    )

    # --- SISTEMA 2: CRM & GESTÃO COMERCIAL ---
    create_doc(
        "POP-CRM-001: Emissão e Aprovação de Propostas Comerciais",
        "emissao-propostas-comerciais-crm",
        "Roteiro para elaboração de cotações, descontos contratuais e geração de minutas no CRM.",
        dept_ti, cat_crm, u_gestor_ti, "published", 1,
        """# POP-CRM-001: Emissão de Propostas no CRM

> **Sistema:** CRM Comercial  
> **Público-alvo:** Equipe de Vendas e Inside Sales

## 1. Etapas
1. Selecionar o cliente na base corporativa.
2. Adicionar os itens conforme tabela de preços vigente.
3. Descontos superiores a 10% exigem aprovação do Gerente Comercial dentro da própria oportunidade.
4. Exportar a minuta oficial em PDF assinado via plataforma digital.
""",
        "Publicação inicial com regras de alçada de desconto.",
        [tag_crm]
    )

    create_doc(
        "POP-CRM-002: Fluxo de Transição de Oportunidade para Cliente",
        "transicao-oportunidade-cliente-crm",
        "Critérios mandatórios para conversão de leads no funil de vendas e integração com o faturamento.",
        dept_ti, cat_crm, u_editor_ti, "in_review", 1,
        """# POP-CRM-002: Transição de Oportunidade para Cliente

*Em revisão técnica pela gerência comercial.*

Define os campos obrigatórios antes do fechamento: Inscrição Estadual, Contato do Financeiro e E-mail de Envio de Nota Fiscal Eletrônica.
""",
        "Submetido para alinhamento com faturamento.",
        [tag_crm]
    )

    # --- SISTEMA 3: PORTAL DO COLABORADOR & PONTO ---
    create_doc(
        "POP-SIS-001: Registro de Ponto e Justificativa de Atestados",
        "registro-ponto-justificativas-portal",
        "Manual de utilização do sistema de ponto eletrônico móvel e regras para anexar atestados médicos.",
        dept_ti, cat_portal_rh, u_gestor_rh, "published", 1,
        """# POP-SIS-001: Ponto Eletrônico e Atestados

## 1. Registro de Jornada
Todos os colaboradores devem assinalar entrada, pausas de intervalo e saída pelo aplicativo corporativo ou terminal biométrico.

## 2. Prazos para Atestados
- Enviar foto nítida do documento no portal em até 48 horas após a ausência.
- O documento deve conter carimbo legível e CRM do profissional de saúde.
""",
        "Manual publicado para todos os colaboradores.",
        [tag_rh]
    )

    # --- SEGURANÇA DA INFORMAÇÃO ---
    create_doc(
        "POP-TI-001: Política de Criação e Gestão de Senhas Corporativas",
        "politica-gestao-senhas",
        "Diretrizes mandatórias para complexidade, rotação e armazenamento de senhas dos colaboradores.",
        dept_ti, cat_sec, u_gestor_ti, "published", 2,
        """# POP-TI-001: Política de Criação e Gestão de Senhas Corporativas

> **Classificação:** Uso Interno Restrito | **Norma:** ISO/IEC 27001  
> **Aprovador:** Mariana Costa (Gestora de TI)

---

## 1. Objetivo e Âmbito
Garantir a integridade e confidencialidade dos acessos a todos os sistemas corporativos (ERP, CRM, E-mail e Rede).

---

## 2. Requisitos Mandatórios
- **Comprimento:** Mínimo de 14 caracteres.
- **Variedade:** Letras maiúsculas, minúsculas, números e caracteres especiais.
- **MFA Obrigatório:** O segundo fator é mandatório em todos os acessos externos.
""",
        "Revisão com exigência de 14 caracteres mínimos e MFA.",
        [tag_seguranca, tag_iso, tag_critico]
    )

    create_doc(
        "POP-TI-003: Plano de Resposta a Incidentes Cibernéticos",
        "plano-resposta-incidentes",
        "Procedimentos de contenção, erradicação e recuperação em caso de ataque ou indisponibilidade crítica.",
        dept_ti, cat_sec, u_editor_ti, "in_review", 1,
        """# POP-TI-003: Plano de Resposta a Incidentes

Procedimentos técnicos de isolamento de rede e protocolo de contingência em caso de anomalia crítica.
""",
        "Submetido para homologação da gerência.",
        [tag_seguranca, tag_iso]
    )

    # --- RECURSOS HUMANOS ---
    create_doc(
        "PRO-RH-001: Procedimento Operacional Padrão de Integração (Onboarding)",
        "onboarding-integracao-colaboradores",
        "Roteiro de acolhimento, cadastros institucionais e ambientação de novos colaboradores.",
        dept_rh, cat_rh_onboard, u_gestor_rh, "published", 1,
        """# PRO-RH-001: Integração de Novos Colaboradores

Roteiro completo de acolhimento durante os primeiros 7 dias de integração.
""",
        "Versão inicial homologada.",
        [tag_rh, tag_critico]
    )

    # --- FINANCEIRO ---
    create_doc(
        "MAN-FIN-001: Manual de Prestação de Contas e Reembolso de Despesas",
        "manual-reembolso-despesas",
        "Normas para comprovação, alçadas e prazos de restituição de despesas de viagens corporativas.",
        dept_fin, cat_fin_reemb, u_admin, "published", 1,
        """# MAN-FIN-001: Prestação de Contas e Reembolso

Normas corporativas para reembolso de alimentação, quilometragem e hospedagem a serviço.
""",
        "Publicação vigente.",
        [tag_financeiro, tag_critico]
    )

    # Auditoria inicial
    db.add(AuditLog(
        actor_user_id=u_admin.id,
        action="DATABASE_RESEED_SYSTEMS",
        target_type="system",
        target_id=None,
        details={"systems_added": ["ERP Protheus", "CRM Vendas", "Portal RH", "Segurança"]}
    ))

    db.commit()
    db.close()

if __name__ == "__main__":
    seed_database()
    print("Database seeded with Multi-System segments successfully!")
