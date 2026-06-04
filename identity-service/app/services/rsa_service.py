import os
from typing import Dict, Any
from Crypto.PublicKey import RSA
from Crypto.PublicKey.RSA import RsaKey
from app.core.config import settings

class RSAService:
    def __init__(self) -> None:
        self.key_file: str = settings.RSA_KEY_FILE
        self._key: RsaKey = self._load_or_generate_keys()

    def _load_or_generate_keys(self) -> RsaKey:
        if not os.path.exists(self.key_file):
            key = RSA.generate(2048)
            with open(self.key_file, "wb") as f:
                f.write(key.export_key())
        else:
            with open(self.key_file, "rb") as f:
                key = RSA.import_key(f.read())
        
        if not isinstance(key, RsaKey):
            raise TypeError("Failed to load a valid RSA key")
        return key

    @property
    def public_key(self) -> Dict[str, str]:
        return {"e": str(self._key.e), "n": str(self._key.n)}

    def sign_blinded_token(self, blinded_token: int) -> int:
        # RSA Blind Signing: s' = (m')^d mod n
        # self._key.d is valid for RsaKey
        return pow(blinded_token, int(self._key.d), int(self._key.n))

rsa_service = RSAService()
