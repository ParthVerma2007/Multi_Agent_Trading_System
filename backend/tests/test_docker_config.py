"""
Tests for the independently deployable backend Docker configuration.
"""

from __future__ import annotations

from pathlib import Path

BACKEND_DIR = Path(__file__).parent.parent


class TestDockerComposeConfig:
    def test_docker_compose_exists(self):
        assert (BACKEND_DIR / "docker-compose.yml").exists()

    def test_docker_compose_is_valid_yaml(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        assert parsed is not None

    def test_docker_compose_has_services(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        assert "services" in parsed

    def test_docker_compose_has_api_service(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        assert "api" in parsed["services"]

    def test_docker_compose_has_healthcheck(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        api_service = parsed["services"]["api"]
        assert "healthcheck" in api_service, "api service should have a healthcheck"

    def test_docker_compose_has_volumes(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        # Either top-level volumes or service-level volumes
        has_volumes = "volumes" in parsed or "volumes" in parsed["services"].get("api", {})
        assert has_volumes

    def test_docker_compose_exposes_port_8765(self):
        import yaml

        content = (BACKEND_DIR / "docker-compose.yml").read_text()
        parsed = yaml.safe_load(content)
        ports = parsed["services"]["api"].get("ports", [])
        port_strings = [str(p) for p in ports]
        assert any("8765" in p for p in port_strings)

    def test_dockerfile_exists(self):
        assert (BACKEND_DIR / "Dockerfile").exists()

    def test_dockerfile_has_healthcheck(self):
        content = (BACKEND_DIR / "Dockerfile").read_text()
        assert "HEALTHCHECK" in content

    def test_dockerfile_runs_as_non_root_user(self):
        content = (BACKEND_DIR / "Dockerfile").read_text()
        assert "USER" in content

    def test_env_example_exists(self):
        assert (BACKEND_DIR / ".env.example").exists()

    def test_env_example_has_key_vars(self):
        content = (BACKEND_DIR / ".env.example").read_text(encoding="utf-8")
        assert "AI_PROVIDER" in content
        assert "FRONTEND_ORIGINS" in content
        assert "API_PORT" in content


class TestDeployScript:
    def test_deploy_script_exists(self):
        scripts_dir = BACKEND_DIR / "scripts"
        assert (scripts_dir / "deploy.sh").exists()

    def test_deploy_script_is_executable_or_has_shebang(self):
        scripts_dir = BACKEND_DIR / "scripts"
        content = (scripts_dir / "deploy.sh").read_text()
        assert content.startswith("#!")
