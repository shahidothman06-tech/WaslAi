import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select

from app.api.deps import Client, CurrentUser, RateLimited, session_token
from app.core.config import get_settings
from app.db.session import DbSession
from app.models import User, Workspace, WorkspaceMember
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])

Password = Annotated[str, Field(min_length=8, max_length=128)]


class RegisterIn(BaseModel):
    email: EmailStr
    password: Password
    full_name: Annotated[str, Field(min_length=1, max_length=120)]
    locale: Literal["ar", "en"] = "ar"


class LoginIn(BaseModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]


class TokenIn(BaseModel):
    token: Annotated[str, Field(min_length=10, max_length=200)]


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(TokenIn):
    password: Password


class ProfileIn(BaseModel):
    full_name: Annotated[str, Field(min_length=1, max_length=120)] | None = None
    locale: Literal["ar", "en"] | None = None
    theme: Literal["light", "dark", "system"] | None = None


class ChangePasswordIn(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    new_password: Password


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    locale: str
    theme: str
    email_verified: bool

    @classmethod
    def of(cls, user: User) -> "UserOut":
        return cls(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            locale=user.locale,
            theme=user.theme,
            email_verified=user.email_verified_at is not None,
        )


class WorkspaceSummary(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    plan_id: str
    role: str


class MeOut(BaseModel):
    user: UserOut
    workspaces: list[WorkspaceSummary]


class OkOut(BaseModel):
    ok: bool = True


def _set_session_cookie(response: Response, raw: str) -> None:
    s = get_settings()
    response.set_cookie(
        s.session_cookie_name,
        raw,
        max_age=s.session_ttl_days * 86400,
        httponly=True,
        secure=s.secure_cookies,
        samesite="lax",
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(
        s.session_cookie_name, path="/", httponly=True, secure=s.secure_cookies, samesite="lax"
    )


async def _me(db: DbSession, user: User) -> MeOut:
    rows = (
        await db.execute(
            select(Workspace, WorkspaceMember.role)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(WorkspaceMember.user_id == user.id)
            .order_by(Workspace.created_at)
        )
    ).all()
    return MeOut(
        user=UserOut.of(user),
        workspaces=[
            WorkspaceSummary(id=w.id, name=w.name, slug=w.slug, plan_id=w.plan_id, role=role.value)
            for w, role in rows
        ],
    )


@router.post("/register", status_code=status.HTTP_201_CREATED, dependencies=[RateLimited])
async def register(body: RegisterIn, response: Response, db: DbSession, client: Client) -> MeOut:
    """Create an account and its personal workspace, then sign the user in."""
    await auth_service.register(
        db, email=body.email, password=body.password, full_name=body.full_name, locale=body.locale
    )
    user, raw = await auth_service.login(
        db, email=body.email, password=body.password, client=client
    )
    _set_session_cookie(response, raw)
    return await _me(db, user)


@router.post("/login", dependencies=[RateLimited])
async def login(body: LoginIn, response: Response, db: DbSession, client: Client) -> MeOut:
    user, raw = await auth_service.login(
        db, email=body.email, password=body.password, client=client
    )
    _set_session_cookie(response, raw)
    return await _me(db, user)


@router.post("/logout")
async def logout(request: Request, response: Response, db: DbSession) -> OkOut:
    token = session_token(request)
    if token:
        await auth_service.logout(db, token)
    _clear_session_cookie(response)
    return OkOut()


@router.post("/logout-all")
async def logout_all(user: CurrentUser, response: Response, db: DbSession) -> OkOut:
    await auth_service.logout_everywhere(db, user.id)
    _clear_session_cookie(response)
    return OkOut()


@router.get("/me")
async def me(user: CurrentUser, db: DbSession) -> MeOut:
    return await _me(db, user)


@router.patch("/me")
async def update_me(body: ProfileIn, user: CurrentUser, db: DbSession) -> MeOut:
    """Update name, language and theme preferences."""
    await auth_service.update_profile(
        db, user, full_name=body.full_name, locale=body.locale, theme=body.theme
    )
    return await _me(db, user)


@router.post("/change-password", dependencies=[RateLimited])
async def change_password(
    body: ChangePasswordIn, request: Request, user: CurrentUser, db: DbSession
) -> OkOut:
    """Change password; every other session is signed out."""
    await auth_service.change_password(
        db, user, body.current_password, body.new_password, keep_token=session_token(request) or ""
    )
    return OkOut()


@router.post("/verify-email", dependencies=[RateLimited])
async def verify_email(body: TokenIn, db: DbSession) -> OkOut:
    await auth_service.verify_email(db, body.token)
    return OkOut()


@router.post("/resend-verification", dependencies=[RateLimited])
async def resend_verification(user: CurrentUser, db: DbSession) -> OkOut:
    await auth_service.resend_verification(db, user)
    return OkOut()


@router.post("/forgot-password", dependencies=[RateLimited])
async def forgot_password(body: ForgotPasswordIn, db: DbSession) -> OkOut:
    await auth_service.request_password_reset(db, body.email)
    return OkOut()


@router.post("/reset-password", dependencies=[RateLimited])
async def reset_password(body: ResetPasswordIn, response: Response, db: DbSession) -> OkOut:
    await auth_service.reset_password(db, body.token, body.password)
    _clear_session_cookie(response)
    return OkOut()
