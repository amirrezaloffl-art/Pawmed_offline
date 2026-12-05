from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from schemas import LoginRequest, TokenResponse, UserOut
from auth import DEFAULT_PASSWORD, NETWORK_ACCESS, verify_user, create_token, require_auth, current_user
from database import CLOUD, current_clinic, get_db
from models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    if not verify_user(body.username, body.password, db):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong username or password")
    user = db.query(User).filter(User.username == body.username).first()
    if NETWORK_ACCESS and body.password == DEFAULT_PASSWORD:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="This account still has the default password — change it in the desktop app first")
    clinic = current_clinic.get() if CLOUD else None
    if clinic:
        import tenancy
        tenancy.touch_web(clinic)
    return TokenResponse(token=create_token(body.username, clinic), user=user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.get("/check", dependencies=[Depends(require_auth)])
def check():
    return {"ok": True}
