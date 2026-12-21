import io
import os
import re

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from PIL import Image

# Maximum allowed document upload size (10 MB)
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

# Allowed document extensions
ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.jpg', '.jpeg', '.png']

# Expected magic byte headers per document extension
MAGIC_BYTES_MAP = {
    '.pdf': (b'%PDF-',),
    '.png': (b'\x89PNG\r\n\x1a\n',),
    '.jpg': (b'\xff\xd8\xff',),
    '.jpeg': (b'\xff\xd8\xff',),
    '.doc': (b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1',),
    '.xls': (b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1',),
    '.ppt': (b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1',),
    '.docx': (b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08'),
    '.xlsx': (b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08'),
    '.pptx': (b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08'),
}

IMAGE_EXT_TO_FORMAT = {
    '.png': 'PNG',
    '.jpg': 'JPEG',
    '.jpeg': 'JPEG',
    '.webp': 'WEBP',
}


def validate_file_size(file):
    """Validate that an uploaded file does not exceed 10 MB."""
    if file.size > MAX_FILE_SIZE:
        size_mb = round(file.size / (1024 * 1024), 2)
        raise ValidationError(
            f'ຂະໜາດໄຟລ໌ໃຫຍ່ເກີນໄປ ({size_mb}MB) — ອະນຸຍາດສູງສຸດ 10MB'
        )


def validate_image_bytes(raw_bytes, allowed_formats=('PNG', 'JPEG', 'WEBP')):
    """Verify image integrity and allowed format from raw bytes using Pillow."""
    if not raw_bytes:
        raise ValidationError('ຮູບພາບບໍ່ຖືກຕ້ອງ ຫຼື ໄຟລ໌ວ່າງເປົ່າ')

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img_format = (img.format or '').upper()
            img.verify()
    except Exception:
        raise ValidationError('ຮູບພາບບໍ່ຖືກຕ້ອງ')

    normalized_allowed = {fmt.upper() for fmt in allowed_formats}
    if img_format not in normalized_allowed:
        raise ValidationError(
            f'ບໍ່ຮອງຮັບຮູບແບບຮູບພາບ "{img_format}" — ອະນຸຍາດພຽງແຕ່: {", ".join(sorted(normalized_allowed))}'
        )
    return img_format


def validate_image_file(file, max_size=5 * 1024 * 1024, allowed_formats=('PNG', 'JPEG', 'WEBP')):
    """Validate uploaded image size, content integrity, and format without exhausting the stream."""
    if not file:
        raise ValidationError('ກະລຸນາເລືອກໄຟລ໌ຮູບພາບ')

    declared_size = getattr(file, 'size', None)
    if declared_size is not None and declared_size > max_size:
        raise ValidationError(f'ຂະໜາດຮູບຕ້ອງບໍ່ເກີນ {round(max_size / (1024 * 1024), 1)} MB')

    ext = os.path.splitext(getattr(file, 'name', '') or '')[1].lower()
    if ext and ext not in IMAGE_EXT_TO_FORMAT:
        raise ValidationError(f'ບໍ່ຮອງຮັບໄຟລ໌ຮູບພາບນາມສະກຸນ "{ext}"')

    try:
        if hasattr(file, 'seek'):
            file.seek(0)
        raw_bytes = file.read()
    finally:
        if hasattr(file, 'seek'):
            file.seek(0)

    if len(raw_bytes) > max_size:
        raise ValidationError(f'ຂະໜາດຮູບຕ້ອງບໍ່ເກີນ {round(max_size / (1024 * 1024), 1)} MB')

    img_format = validate_image_bytes(raw_bytes, allowed_formats=allowed_formats)
    if ext:
        expected_format = IMAGE_EXT_TO_FORMAT.get(ext)
        if expected_format and img_format != expected_format:
            raise ValidationError(
                f'ເນື້ອໃນຮູບພາບ ({img_format}) ບໍ່ກົງກັບນາມສະກຸນ "{ext}"'
            )


def validate_file_magic_bytes(file):
    """Validate file header magic bytes (and Pillow image integrity for images) against extension."""
    ext = os.path.splitext(getattr(file, 'name', '') or '')[1].lower()
    expected_prefixes = MAGIC_BYTES_MAP.get(ext)
    if not expected_prefixes:
        raise ValidationError(f'ບໍ່ຮອງຮັບໄຟລ໌ນາມສະກຸນ "{ext}"')

    try:
        if hasattr(file, 'seek'):
            file.seek(0)
        raw_bytes = file.read()
    finally:
        if hasattr(file, 'seek'):
            file.seek(0)

    if not any(raw_bytes.startswith(prefix) for prefix in expected_prefixes):
        raise ValidationError(
            f'ເນື້ອໃນໄຟລ໌ບໍ່ກົງກັບນາມສະກຸນ "{ext}" — ກະລຸນາອັບໂຫຼດໄຟລ໌ທີ່ຖືກຕ້ອງ'
        )

    if ext == '.png':
        validate_image_bytes(raw_bytes, allowed_formats=('PNG',))
    elif ext in ('.jpg', '.jpeg'):
        validate_image_bytes(raw_bytes, allowed_formats=('JPEG',))


def validate_file_extension(file):
    """Validate allowed extension and verify magic bytes on newly uploaded streams."""
    ext = os.path.splitext(getattr(file, 'name', '') or '')[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            f'ບໍ່ຮອງຮັບໄຟລ໌ນາມສະກຸນ "{ext}" — ອະນຸຍາດພຽງແຕ່: {", ".join(ALLOWED_EXTENSIONS)}'
        )

    is_uploaded = isinstance(file, UploadedFile) or (
        isinstance(getattr(file, 'file', None), UploadedFile)
        and not getattr(file, '_committed', True)
    )
    if is_uploaded:
        validate_file_magic_bytes(file)


def sanitize_download_filename(filename, default='download'):
    """Sanitize a filename for safe use in Content-Disposition response headers."""
    if not filename:
        return default
    cleaned = str(filename).replace('\r', '').replace('\n', '').replace('\x00', '')
    cleaned = cleaned.replace('\\', '/')
    cleaned = os.path.basename(cleaned)
    cleaned = cleaned.replace('"', '').replace('/', '').replace('\\', '')
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    if not cleaned or cleaned in {'.', '..'}:
        return default
    return cleaned