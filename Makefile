COMPOSE = docker compose -f docker/docker-compose.yml --env-file docker/.env

.PHONY: up down dev backend-start worker test test-sqlite eval seed seed-clear logs shell makemigrations migrate \
	desktop desktop-install desktop-dev desktop-seed desktop-import

## Start everything (builds if needed, migrations run automatically)
up:
	$(COMPOSE) up -d --build

## Stop all containers
down:
	$(COMPOSE) down

## Dev mode — start only the database and Redis
dev:
	$(COMPOSE) up -d db redis

## Start the Celery worker locally (requires make dev first)
worker:
	cd backend && uv run celery -A config worker --loglevel=info --concurrency=2

## Run the backend test suite (requires make dev first)
test:
	cd backend && uv run pytest

## Run the backend tests on SQLite, the desktop app's database
test-sqlite:
	cd backend && uv run pytest --ds=config.settings.test_sqlite -p no:cacheprovider

## Load demo workspaces, boards and cards (re-run to reset them; your own boards are untouched)
seed:
	cd backend && uv run python manage.py seed_demo

## Remove the demo data
seed-clear:
	cd backend && uv run python manage.py seed_demo --clear

## Measure search quality (add ARGS=--live to also score tool calling against the Anthropic API)
eval:
	cd backend && uv run python manage.py run_evals $(ARGS)

## Start backend dev server (requires make dev first)
backend-start:
	cd backend && uv run python manage.py runserver 7000


## Tail logs (all services, or pass s=backend/frontend/db)
logs:
	$(COMPOSE) logs -f $(s)

## Open a Django shell inside the backend container
shell:
	$(COMPOSE) exec backend python manage.py shell

## Generate migration files from model changes (runs locally)
makemigrations:
	cd backend && uv run python manage.py makemigrations

## Apply migrations (containers must be up)
migrate:
	$(COMPOSE) exec backend python manage.py migrate

# --- Desktop app (see docs/desktop-app.md) --------------------------------------------------------

PG_URL ?= postgres://flux:flux@localhost:5434/flux

## Build the desktop app: frontend, bundled backend, then the RPM in desktop/dist/
desktop:
	cd frontend && pnpm install --frozen-lockfile && pnpm build --mode desktop
	cd backend && uv sync --group desktop && uv run --group desktop pyinstaller --noconfirm flux-backend.spec
	cd desktop && pnpm install --frozen-lockfile && pnpm build

## Install (or update) the newest built RPM; the same version again is reinstalled
desktop-install:
	@pkg=$$(ls -t desktop/dist/flux-desktop-*.x86_64.rpm | head -1); \
	if [ "$$(rpm -q --qf '%{VERSION}' flux-desktop 2>/dev/null)" = "$$(rpm -qp --qf '%{VERSION}' $$pkg)" ]; then \
		sudo dnf reinstall -y ./$$pkg; else sudo dnf install -y ./$$pkg; fi

## Run the desktop shell against the backend in the repo (no PyInstaller), on ~/.local/share/flux-dev; builds the frontend first
desktop-dev:
	cd frontend && pnpm build --mode desktop
	cd desktop && pnpm dev

## Copy the boards from the Docker Postgres into the desktop app (make dev first; quit Flux first)
## make desktop-dev's own data folder (the installed app uses ~/.local/share/flux)
DEV_DATA ?= $(HOME)/.local/share/flux-dev

## Demo data in the dev folder; it shares the installed app's downloaded models. ARGS=--clear removes it.
desktop-seed:
	mkdir -p $(DEV_DATA)
	[ -e $(DEV_DATA)/models ] || ln -s $(HOME)/.local/share/flux/models $(DEV_DATA)/models
	cd backend && FLUX_DATA_DIR=$(DEV_DATA) uv run python desktop_main.py manage migrate --verbosity 0
	cd backend && FLUX_DATA_DIR=$(DEV_DATA) uv run python desktop_main.py manage seed_demo $(ARGS)

desktop-import:
	cd backend && uv run python desktop_main.py manage import_postgres --from $(PG_URL) $(ARGS)
