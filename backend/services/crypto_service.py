import uuid
import hashlib
import hmac
import secrets
import os
from django.conf import settings


def generate_certificate_id(prefix="CERT"):
    """
    ສ້າງ Unique Certificate ID ສຳລັບ Digital Signature (e.g. CERT-A1B2C3D4E5F67890)
    """
    return f"{prefix}-{uuid.uuid4().hex[:16].upper()}"


def calculate_file_hash(data):
    """
    ຄຳນວນຄ່າ SHA-256 Hash ຈາກ bytes, file-like stream, Django FieldFile ຫຼື file path.
    ພ້ອມລະບົບ auto-seek rewind ປ້ອງກັນ stream exhaustion ແລະ chunked streaming ປ້ອງກັນ Memory OOM.
    """
    if data is None:
        return ""

    sha256 = hashlib.sha256()

    # 1. ຖ້າເປັນ String ທີ່ເປັນ File Path ທີ່ມີຢູ່ຈິງໃນ Disk
    if isinstance(data, str):
        if os.path.isfile(data):
            try:
                with open(data, 'rb') as f:
                    for chunk in iter(lambda: f.read(65536), b""):
                        sha256.update(chunk)
                return sha256.hexdigest()
            except Exception:
                return ""
        data = data.encode('utf-8')

    # 2. ຖ້າເປັນ Django FieldFile ຫຼື File wrapper ທີ່ປິດຢູ່
    if hasattr(data, 'open') and hasattr(data, 'closed') and data.closed:
        try:
            data.open('rb')
        except Exception:
            pass

    # 3. ຖ້າເປັນ file-like object / stream (ມີ method read)
    if hasattr(data, 'read'):
        orig_pos = 0
        can_seek = hasattr(data, 'seek') and callable(data.seek)
        if can_seek:
            try:
                orig_pos = data.tell()
                data.seek(0)
            except Exception:
                pass

        try:
            for chunk in iter(lambda: data.read(65536), b""):
                sha256.update(chunk)
        finally:
            if can_seek:
                try:
                    data.seek(orig_pos)
                except Exception:
                    pass

        return sha256.hexdigest()

    # 4. ຖ້າເປັນ bytes, bytearray, memoryview
    if isinstance(data, (bytes, bytearray, memoryview)):
        sha256.update(data)
        return sha256.hexdigest()

    # 5. Fallback ສຳລັບ object ອື່ນໆ
    try:
        sha256.update(str(data).encode('utf-8'))
        return sha256.hexdigest()
    except Exception:
        return ""


def verify_file_hash(data, expected_hash):
    """
    ກວດສອບ Hash ຂອງໄຟລ໌ກັບຄ່າ Hash ທີ່ຄາດໄວ້ ໂດຍໃຊ້ constant-time comparison
    ປ້ອງກັນ Timing Attacks
    """
    if not expected_hash:
        return False
    current_hash = calculate_file_hash(data)
    if not current_hash:
        return False
    return hmac.compare_digest(current_hash.lower(), str(expected_hash).strip().lower())


def generate_signature_manifest_seal(certificate_id, document_hash, signer_id, signed_at_str, secret_key=None):
    """
    ສ້າງ Digital HMAC Seal ເພື່ອຢັ້ງຢືນຄວາມຖືກຕ້ອງຂອງໃບຢັ້ງຢືນ (Anti-Tampering Seal)
    ປ້ອງກັນການແອບແກ້ໄຂ Database ໂດຍກົງ
    """
    if secret_key is None:
        secret_key = getattr(settings, 'SECRET_KEY', 'dms-fallback-secret-key')
    payload = f"{certificate_id}:{document_hash}:{signer_id}:{signed_at_str}".encode('utf-8')
    return hmac.new(secret_key.encode('utf-8'), payload, hashlib.sha256).hexdigest()


def verify_signature_manifest_seal(certificate_id, document_hash, signer_id, signed_at_str, seal, secret_key=None):
    """
    ກວດສອບ Digital HMAC Seal ຂອງໃບຢັ້ງຢືນ
    """
    if not seal:
        return False
    expected_seal = generate_signature_manifest_seal(certificate_id, document_hash, signer_id, signed_at_str, secret_key)
    return hmac.compare_digest(expected_seal, str(seal).strip())


def generate_secure_token(nbytes=32):
    """
    ສ້າງ Cryptographically Secure URL-safe Token (ສຳລັບ OTP, Public Share, One-time sign)
    """
    return secrets.token_urlsafe(nbytes)

