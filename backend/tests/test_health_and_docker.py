import unittest
from pathlib import Path
from app.core.database import SessionLocal, Base, engine
from app.api import health_check

class TestHealthAndDockerConfig(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()

    def tearDown(self):
        self.db.close()

    def test_01_healthcheck_endpoint(self):
        """Critério: Endpoint /api/health retorna 200, status healthy e valida conexão com banco de dados"""
        res = health_check(db=self.db)
        self.assertEqual(res["status"], "healthy")
        self.assertEqual(res["service"], "ds-conhecimento")
        self.assertEqual(res["database"], "connected")

    def test_02_dockerfile_and_compose_manifests_exist(self):
        """Critério: Manifestos de containerização Dockerfile, docker-compose.yml e .dockerignore estão presentes e configurados"""
        root_dir = Path(__file__).resolve().parent.parent.parent
        dockerfile = root_dir / "Dockerfile"
        compose_file = root_dir / "docker-compose.yml"
        dockerignore = root_dir / ".dockerignore"

        self.assertTrue(dockerfile.exists(), f"Dockerfile não encontrado em {dockerfile}")
        self.assertTrue(compose_file.exists(), f"docker-compose.yml não encontrado em {compose_file}")
        self.assertTrue(dockerignore.exists(), f".dockerignore não encontrado em {dockerignore}")

        # Validações estruturais do Dockerfile e entrypoint
        df_content = dockerfile.read_text(encoding="utf-8")
        self.assertIn("EXPOSE 8000", df_content)
        self.assertIn("docker-entrypoint.sh", df_content)
        self.assertIn("HEALTHCHECK", df_content)

        entrypoint = root_dir / "backend" / "docker-entrypoint.sh"
        self.assertTrue(entrypoint.exists(), f"docker-entrypoint.sh não encontrado em {entrypoint}")
        ep_content = entrypoint.read_text(encoding="utf-8")
        self.assertIn("alembic upgrade head", ep_content)
        self.assertIn("uvicorn", ep_content)

        # Validações do Compose
        compose_content = compose_file.read_text(encoding="utf-8")
        self.assertIn("services:", compose_content)
        self.assertIn("8000:8000", compose_content)
        self.assertIn("volumes:", compose_content)

if __name__ == "__main__":
    unittest.main()
