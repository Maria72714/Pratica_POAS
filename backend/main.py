import logging
import pathlib
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config.security import SecurityConfig
from config.logging_config import setup_logging
from routes.atendimentos import atendimento, atendimento_prof, ca
from routes.usuarios import usuarios
from routes.alunos import alunos
from routes import notificacoes, professores, solicitacao, chat, admin, suap, pets, auth
from deps.deps import lifespan
from deps.auth_middleware import JWTAuthMiddleware

load_dotenv()

logger = setup_logging()
logger = logging.getLogger(__name__)

try:
    SecurityConfig.validate_all()
except RuntimeError as e:
    logger.critical(f"Erro na configuração de segurança: {e}")
    raise

app = FastAPI(lifespan=lifespan, title="POAS API", version="1.0.0")

allowed_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
).split(",")

app.add_middleware(JWTAuthMiddleware)

# O CORS precisa ser o middleware mais externo (adicionado por último) para que os
# cabeçalhos de CORS também sejam aplicados às respostas de erro (401/403/500)
# geradas pelo JWTAuthMiddleware.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# O router do CA é registrado ANTES do router genérico de atendimentos para que
# a rota fixa "/atendimentos/mural" não seja capturada por "/atendimentos/{id}".
app.include_router(ca.router, prefix="/api")
app.include_router(atendimento.router, prefix="/api")
app.include_router(atendimento_prof.router, prefix="/api")
app.include_router(usuarios.router, prefix="/api")
app.include_router(alunos.router, prefix="/api")
app.include_router(notificacoes.router, prefix="/api")
app.include_router(professores.router, prefix="/api")
app.include_router(solicitacao.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(suap.router, prefix="/api")
app.include_router(pets.router, prefix="/api")
# auth já usa prefix="/api" internamente — inclui /login, /logout e /auth/suap
app.include_router(auth.router)

uploads_laudos = pathlib.Path(__file__).parent / "uploads" / "laudos"
uploads_laudos.mkdir(parents=True, exist_ok=True)
