import pytest
from django.test import Client, override_settings
from django.urls import clear_url_caches

from apps.core import background
from apps.core.middleware import DesktopTokenMiddleware

pytestmark = pytest.mark.django_db


def test_health():
    assert Client().get("/api/v1/health/").json()["ok"] is True


class TestToken:
    def middleware(self, token):
        with override_settings(DESKTOP_TOKEN=token):
            return DesktopTokenMiddleware(lambda request: "ok")

    def call(self, middleware, **headers):
        from django.test import RequestFactory

        return middleware(RequestFactory().get("/api/v1/boards/", **headers))

    def test_without_a_token_configured_everything_passes(self):
        assert self.call(self.middleware("")) == "ok"

    def test_a_missing_or_wrong_token_is_403(self):
        middleware = self.middleware("s3cret")
        assert self.call(middleware).status_code == 403
        assert self.call(middleware, HTTP_X_FLUX_TOKEN="nope").status_code == 403

    def test_the_right_token_passes(self):
        assert self.call(self.middleware("s3cret"), HTTP_X_FLUX_TOKEN="s3cret") == "ok"


class TestSpa:
    @pytest.fixture
    def frontend(self, tmp_path):
        (tmp_path / "index.html").write_text("<!doctype html><title>Flux</title>")
        import config.urls

        with override_settings(FRONTEND_DIR=tmp_path):
            import importlib

            importlib.reload(config.urls)
            clear_url_caches()
            yield tmp_path
        importlib.reload(config.urls)
        clear_url_caches()

    def test_client_routes_get_the_index(self, frontend):
        response = Client().get("/boards/123/canvas/456")
        assert response.status_code == 200
        assert b"<title>Flux</title>" in response.content

    def test_api_paths_are_left_alone(self, frontend):
        assert Client().get("/api/v1/nope/").status_code == 404
        assert Client().get("/api/v1/health/").status_code == 200


class TestEnqueue:
    class Task:
        name = "fake"

        def __init__(self):
            self.ran, self.delayed = [], []

        def run(self, *args):
            self.ran.append(args)

        def delay(self, *args):
            self.delayed.append(args)

    def test_celery_mode_delays(self, settings):
        settings.BACKGROUND_TASKS = "celery"
        task = self.Task()
        background.enqueue(task, "a")
        assert task.delayed == [("a",)] and task.ran == []

    def test_thread_mode_runs_in_the_pool(self, settings):
        settings.BACKGROUND_TASKS = "thread"
        task = self.Task()
        background.enqueue(task, "a", 2).result(timeout=5)
        assert task.ran == [("a", 2)] and task.delayed == []

    def test_a_failing_task_is_logged_not_raised(self, settings, caplog):
        settings.BACKGROUND_TASKS = "thread"
        task = self.Task()
        task.run = lambda *args: 1 / 0
        background.enqueue(task).result(timeout=5)
        assert "Background task fake" in caplog.text
