from pathlib import Path
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import select

from deps.auth import AuthUser, require_roles
from deps.deps import SessionDep
from models.pet import Pet
from models.users.user import Usuario

router = APIRouter(prefix="/pets", tags=["Pets"])

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads" / "pets"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

AdminUser = Annotated[AuthUser, Depends(require_roles("admin"))]


@router.post("/")
async def enviar_pet(
    session: SessionDep,
    nome: str = Form(...),
    nome_usuario: str = Form(...),
    foto: UploadFile = File(...),
):
    nome = nome.strip()
    nome_usuario = nome_usuario.strip()

    if len(nome) < 2:
        raise HTTPException(status_code=400, detail="Informe o nome do animal.")
    if len(nome_usuario) < 2:
        raise HTTPException(status_code=400, detail="Informe seu nome.")
    if not foto.content_type or not foto.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Envie uma imagem válida.")

    extensoes_permitidas = {".jpg", ".jpeg", ".png", ".webp"}
    extensao = Path(foto.filename or "").suffix.lower()
    if extensao not in extensoes_permitidas:
        raise HTTPException(status_code=400, detail="Formato permitido: JPG, PNG ou WEBP.")

    filename = f"{uuid4()}{extensao}"
    caminho = UPLOAD_DIR / filename
    conteudo = await foto.read()
    if len(conteudo) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="A imagem deve ter no máximo 5 MB.")

    caminho.write_bytes(conteudo)

    pet = Pet(
        nome=nome,
        nome_usuario=nome_usuario,
        imagem_url=f"/api/pets/imagem/{filename}",
        aprovado=False,
    )
    session.add(pet)
    session.commit()
    session.refresh(pet)

    try:
        from services.notification_service import NotificationService

        usuarios = session.exec(select(Usuario)).all()
        admin_ids = [
            usuario.id
            for usuario in usuarios
            if usuario.id is not None and (usuario.matricula or "").lower() == "admin"
        ]
        if admin_ids:
            NotificationService(session).notificar_multiplos(
                usuario_ids=admin_ids,
                titulo="Nova Foto para Aprovação",
                mensagem=f"{nome_usuario} enviou a foto do animal {nome}. Revise na campanha animal.",
                link_destino="/admin",
            )
    except Exception:
        pass

    return {
        "mensagem": "Foto enviada para aprovação.",
        "pet": {
            "id": pet.id,
            "nome": pet.nome,
            "nome_usuario": pet.nome_usuario,
            "aprovado": pet.aprovado,
        },
    }


@router.get("/")
def listar_pets_aprovados(session: SessionDep):
    pets = session.exec(select(Pet).where(Pet.aprovado == True)).all()
    return [
        {
            "id": pet.id,
            "nome": pet.nome,
            "nome_usuario": pet.nome_usuario,
            "imagem_url": pet.imagem_url,
        }
        for pet in pets
    ]


@router.get("/admin")
def listar_pets_admin(session: SessionDep, current_user: AdminUser):
    pets = session.exec(select(Pet).order_by(Pet.id.desc())).all()
    return [
        {
            "id": pet.id,
            "nome": pet.nome,
            "nome_usuario": pet.nome_usuario,
            "imagem_url": pet.imagem_url,
            "aprovado": pet.aprovado,
        }
        for pet in pets
    ]


@router.patch("/{pet_id}/aprovar")
def aprovar_pet(pet_id: int, session: SessionDep, current_user: AdminUser):
    pet = session.get(Pet, pet_id)
    if not pet:
        raise HTTPException(status_code=404, detail="Animal não encontrado.")
    pet.aprovado = True
    session.add(pet)
    session.commit()
    session.refresh(pet)
    return {"mensagem": "Foto aprovada.", "id": pet.id, "aprovado": True}


@router.patch("/{pet_id}/rejeitar")
def rejeitar_pet(pet_id: int, session: SessionDep, current_user: AdminUser):
    pet = session.get(Pet, pet_id)
    if not pet:
        raise HTTPException(status_code=404, detail="Animal não encontrado.")

    pet.aprovado = False
    session.add(pet)
    session.commit()
    session.refresh(pet)

    caminho = UPLOAD_DIR / Path(pet.imagem_url).name
    if caminho.exists():
        caminho.unlink()
    session.delete(pet)
    session.commit()
    return {"mensagem": "Foto rejeitada e removida."}


@router.get("/imagem/{filename}")
def obter_imagem(filename: str):
    caminho = UPLOAD_DIR / filename
    if not caminho.exists() or not caminho.is_file():
        raise HTTPException(status_code=404, detail="Imagem não encontrada.")
    return FileResponse(caminho)
