# API Notes

API REST multiusuario para gestionar notas personales, construida con **FastAPI** asíncrono, **SQLAlchemy 2** y **PostgreSQL**. Cada usuario se registra, inicia sesión con **JWT** y solo puede ver y modificar sus propias notas. Incluye un frontend estático (HTML, CSS y JavaScript sin dependencias) servido por la propia API.

---

## Características

- Registro e inicio de sesión con contraseñas hasheadas (Argon2 vía `pwdlib`) y tokens JWT con expiración configurable.
- CRUD completo de notas, aislado por usuario: las notas de otro usuario devuelven `404`.
- Perfil de usuario: consultar y actualizar nombre y email, comprobando que el email no esté en uso.
- Arquitectura en capas: **routers → services → repositories**, con excepciones de dominio (`400`, `401`, `404`, `409`) traducidas a respuestas HTTP en un único handler.
- Migraciones con **Alembic** (asíncrono) dentro de un schema propio de PostgreSQL (`notes`).
- Login resistente a ataques de tiempo: si el email no existe se verifica igualmente un hash ficticio, para que la respuesta no revele qué emails están registrados. Hay un test específico que lo comprueba.
- Tests unitarios, de integración y de seguridad con **pytest** + **pytest-asyncio** + **httpx**.

## Stack

| Capa | Tecnologías |
|---|---|
| API | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, pydantic-settings |
| Base de datos | PostgreSQL, SQLAlchemy 2 (async, `asyncpg`), Alembic |
| Seguridad | PyJWT, pwdlib + Argon2 |
| Tests | pytest, pytest-asyncio, httpx |
| Frontend | HTML, CSS y JavaScript (ES modules), sin build |

## Estructura del proyecto

```
.
├── main.py              # App FastAPI: CORS, handler de excepciones, routers y frontend en /app
├── core/                # Configuración, base de datos, seguridad (JWT/hash), dependencias y excepciones
├── models/              # Modelos SQLAlchemy (User, Note) sobre una entidad base con UUID y timestamps
├── schemas/             # Esquemas Pydantic de entrada y salida
├── repositories/        # Acceso a datos
├── services/            # Lógica de negocio
├── routers/             # Endpoints: auth, user, notes
├── migrations/          # Migraciones de Alembic
├── tests/
│   ├── unit_tests/          # Hash de contraseñas y tokens JWT
│   ├── integration_tests/   # Endpoints y servicios de autenticación, dependencia get_current_user
│   └── security_tests/      # Tiempo de respuesta del login
└── frontend/            # Cliente web estático (ver frontend/README.md)
```

## Requisitos previos

- Python 3.11 o superior
- PostgreSQL 14 o superior

## Instalación

```bash
git clone https://github.com/raudev-h/API-Notes.git
cd API-Notes

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### Variables de entorno

Copia `.env.example` a `.env` y ajusta los valores:

```env
DATABASE_URL=postgresql+asyncpg://usuario:password@localhost:5432/notes_db
TEST_DATABASE_URL=postgresql+asyncpg://usuario:password@localhost:5432/notes_test
JWT_SECRET_KEY=una-cadena-larga-y-aleatoria
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
CORS_ORIGINS=http://localhost:5500,http://127.0.0.1:5500,http://localhost:5173
```

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Conexión a la base de datos principal (driver `asyncpg`). |
| `TEST_DATABASE_URL` | Base de datos para los tests. Usa una distinta de la principal: los tests crean y borran las tablas. |
| `JWT_SECRET_KEY` | Clave para firmar los tokens. |
| `JWT_ALGORITHM` | Algoritmo de firma (por defecto `HS256`). |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Duración del token (por defecto 30). |
| `CORS_ORIGINS` | Orígenes permitidos separados por comas. Solo hace falta si el frontend se sirve desde otro origen. |

### Base de datos

Las tablas viven en el schema `notes`, que la migración no crea. Créalo antes de migrar:

```bash
psql "postgresql://usuario:password@localhost:5432/notes_db" -c "CREATE SCHEMA IF NOT EXISTS notes;"
alembic upgrade head
```

## Ejecución

```bash
uvicorn main:app --reload
```

- API: <http://127.0.0.1:8000>
- Documentación interactiva (Swagger UI): <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- Frontend: <http://127.0.0.1:8000/app/>

## Endpoints

Los endpoints marcados con 🔒 requieren la cabecera `Authorization: Bearer <token>`.

### Autenticación

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/auth/register` | Crea un usuario (`name`, `email`, `password`, `confirm_password`). Devuelve `201`, o `409` si el email ya existe. |
| `POST` | `/auth/login` | Recibe `email` y `password` y devuelve `{ "access_token", "token_type": "bearer" }`. |

### Usuario

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/user/me` 🔒 | Perfil del usuario autenticado. |
| `PATCH` | `/user/me` 🔒 | Actualiza `name` y/o `email`. |

### Notas

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/notes/` 🔒 | Lista las notas del usuario. |
| `GET` | `/notes/{note_id}` 🔒 | Obtiene una nota. |
| `POST` | `/notes/` 🔒 | Crea una nota (`title`, `content`). Devuelve `201`. |
| `PATCH` | `/notes/{note_id}` 🔒 | Actualiza `title` y/o `content`. |
| `DELETE` | `/notes/{note_id}` 🔒 | Elimina una nota. Devuelve `204`. |

### Ejemplo rápido

```bash
# Registro
curl -X POST http://127.0.0.1:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ana","email":"ana@example.com","password":"password123","confirm_password":"password123"}'

# Login
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@example.com","password":"password123"}' | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# Crear una nota
curl -X POST http://127.0.0.1:8000/notes/ \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Primera nota","content":"Hola desde la API"}'
```

## Reglas de validación

- `name`: mínimo 2 caracteres.
- `password`: mínimo 8 caracteres, y debe coincidir con `confirm_password`.
- El email se guarda en minúsculas y es único.
- `title`: entre 1 y 225 caracteres; `content`: entre 1 y 500.

## Tests

Necesitan una base de datos de PostgreSQL configurada en `TEST_DATABASE_URL`. Cada test crea el schema y las tablas y los borra al terminar.

```bash
pytest
```

| Carpeta | Qué cubre |
|---|---|
| `tests/unit_tests` | Hash y verificación de contraseñas, creación y decodificación de JWT (incluidos tokens inválidos y expirados). |
| `tests/integration_tests` | Registro y login (datos correctos, email duplicado, contraseña incorrecta, usuario inexistente) y la dependencia `get_current_user`. |
| `tests/security_tests` | Que el login tarde lo mismo con un email inexistente que con una contraseña incorrecta. |

## Frontend

El directorio `frontend/` contiene un cliente web sin dependencias ni paso de build, servido en `/app`. Tiene autoguardado, borradores, atajos de teclado y tema claro y oscuro. Los detalles están en [`frontend/README.md`](./frontend/README.md).

## Autor

**Raúl Alberto Hechavarría Mantilla**: [GitHub](https://github.com/raudev-h) · [LinkedIn](https://www.linkedin.com/in/raul-hechavarria-mantilla-133325453/)
