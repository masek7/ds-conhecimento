import hmac
import hashlib
import base64
import json
import time
from typing import Optional, Dict, Any
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from app.core.config import settings

ph = PasswordHasher()

def hash_password(password: str) -> str:
    """Hash a password using Argon2id"""
    return ph.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against Argon2id hash"""
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False

def create_access_token(data: Dict[str, Any], expires_in_seconds: Optional[int] = None) -> str:
    """Generate a tamper-proof HMAC-SHA256 signed bearer token (JWT HS256)"""
    ttl = expires_in_seconds if expires_in_seconds is not None else settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    payload = data.copy()
    payload["exp"] = int(time.time()) + ttl

    header_bytes = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).rstrip(b'=')
    payload_bytes = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b'=')

    signing_input = header_bytes + b'.' + payload_bytes
    signature = hmac.new(settings.SECRET_KEY.encode(), signing_input, hashlib.sha256).digest()
    sig_bytes = base64.urlsafe_b64encode(signature).rstrip(b'=')

    return (signing_input + b'.' + sig_bytes).decode()

def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Decode and cryptographically verify token signature and expiration"""
    try:
        parts = token.strip().split('.')
        if len(parts) != 3:
            return None

        header_b64, payload_b64, sig_b64 = parts
        signing_input = (header_b64 + '.' + payload_b64).encode()

        expected_sig = hmac.new(settings.SECRET_KEY.encode(), signing_input, hashlib.sha256).digest()
        rem = len(sig_b64) % 4
        sig_padded = sig_b64 + ('=' * (4 - rem) if rem else '')
        actual_sig = base64.urlsafe_b64decode(sig_padded.encode())

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        rem_p = len(payload_b64) % 4
        payload_padded = payload_b64 + ('=' * (4 - rem_p) if rem_p else '')
        payload = json.loads(base64.urlsafe_b64decode(payload_padded.encode()).decode())

        if "exp" in payload and payload["exp"] < time.time():
            return None

        return payload
    except Exception:
        return None

