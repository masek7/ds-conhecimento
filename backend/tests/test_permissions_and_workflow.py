import pytest
from app.core.database import SessionLocal, Base, engine
from app.models.entities import (
    User, Department, DepartmentMembership, Role, Permission,
    UserRoleAssignment, Document, DocumentVersion, DocumentPermission
)
from app.modules.permissions.service import check_document_access

@pytest.fixture(scope="module")
def db():
    from app.seed import seed_database
    Base.metadata.create_all(bind=engine)
    seed_database()
    session = SessionLocal()
    yield session
    session.close()

def test_admin_has_full_access(db):
    admin_user = db.query(User).filter_by(username="admin").first()
    assert admin_user is not None
    
    doc = db.query(Document).first()
    assert doc is not None

    assert check_document_access(admin_user, doc, "view", db) is True
    assert check_document_access(admin_user, doc, "edit", db) is True
    assert check_document_access(admin_user, doc, "publish", db) is True

def test_leitor_can_only_view_published(db):
    leitor = db.query(User).filter_by(username="joao.santos").first()
    assert leitor is not None

    pub_doc = db.query(Document).filter_by(status="published").first()
    assert pub_doc is not None
    assert check_document_access(leitor, pub_doc, "view", db) is True
    assert check_document_access(leitor, pub_doc, "edit", db) is False
    assert check_document_access(leitor, pub_doc, "publish", db) is False

    draft_doc = db.query(Document).filter_by(status="draft").first()
    if draft_doc:
        assert check_document_access(leitor, draft_doc, "view", db) is False

def test_explicit_deny_precedence_adr005(db):
    leitor = db.query(User).filter_by(username="joao.santos").first()
    pub_doc = db.query(Document).filter_by(status="published").first()

    # Cria bloqueio nominal explícito (Deny)
    deny_perm = DocumentPermission(
        document_id=pub_doc.id,
        user_id=leitor.id,
        permission_key="doc.view",
        effect="deny",
        created_by=leitor.id
    )
    db.add(deny_perm)
    db.commit()

    # Precedência: Deny explícito deve bloquear mesmo sendo documento publicado
    assert check_document_access(leitor, pub_doc, "view", db) is False

    # Remove o bloqueio de teste
    db.delete(deny_perm)
    db.commit()

    # Retorna ao normal (Allow por papel de Leitor)
    assert check_document_access(leitor, pub_doc, "view", db) is True
