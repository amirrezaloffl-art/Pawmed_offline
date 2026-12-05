import os
from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from jose import jwt, JWTError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from database import CLOUD, current_clinic, get_db
from models import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer()

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-not-for-production")
ALGORITHM = "HS256"
DEFAULT_PASSWORD = "clinic1234"     # the desktop's first admin; never accepted on the website
NETWORK_ACCESS = CLOUD or os.environ.get("PAWMED_LAN") == "1"

# Website: the desktop's built-in key is public, so with it anyone could sign a token
# for any clinic. Refuse to start without a real key of its own.
if NETWORK_ACCESS and (SECRET_KEY == "dev-secret-not-for-production" or len(SECRET_KEY) < 32):
    raise RuntimeError("Cloud and LAN access need a SECRET_KEY with at least 32 random characters")
TOKEN_EXPIRE_HOURS = 12


def verify_user(username: str, plain: str, db: Session) -> bool:
    user = db.query(User).filter(User.username == username, User.is_active == True).first()
    if not user:
        return False
    return pwd_context.verify(plain, user.password_hash)


def create_token(username: str, clinic: str = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(hours=TOKEN_EXPIRE_HOURS)
    claims = {"sub": username, "exp": expire}
    if clinic:
        claims["cid"] = clinic      # website: the clinic this sign-in belongs to
    return jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM)


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def require_auth(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        if not payload.get("sub"):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    _check_clinic(payload)


def _check_clinic(payload):
    # Website: the token must belong to the clinic this request was bound to (tenancy.py),
    # and a desktop token (no clinic) is never accepted there.
    if CLOUD and (not payload.get("cid") or payload.get("cid") != current_clinic.get()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer),
                 db: Session = Depends(get_db)) -> User:
    """Decode the token and load the live user row (active only)."""
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        if not username:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    _check_clinic(payload)
    user = db.query(User).filter(User.username == username, User.is_active == True).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User no longer active")
    return user


def require_role(*roles):
    """Dependency factory: allow only the given roles (admin always allowed)."""
    def _guard(user: User = Depends(current_user)) -> User:
        if user.role not in roles and user.role != "admin":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted")
        return user
    return _guard
