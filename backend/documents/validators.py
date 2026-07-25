import os
from django.core.exceptions import ValidationError

# ຂະໜາດໄຟລ໌ສູງສຸດທີ່ອະນຸຍາດ (ຫົວໜ່ວຍ: bytes) — ຕັ້ງໄວ້ 10MB
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

# ນາມສະກຸນໄຟລ໌ທີ່ອະນຸຍາດໃຫ້ upload
ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.jpg', '.jpeg', '.png']


def validate_file_size(file):
    """ກວດຂະໜາດໄຟລ໌ ບໍ່ໃຫ້ເກີນ 10MB"""
    if file.size > MAX_FILE_SIZE:
        size_mb = round(file.size / (1024 * 1024), 2)
        raise ValidationError(
            f'ຂະໜາດໄຟລ໌ໃຫຍ່ເກີນໄປ ({size_mb}MB) — ອະນຸຍາດສູງສຸດ 10MB'
        )


def validate_file_extension(file):
    """ກວດນາມສະກຸນໄຟລ໌ ໃຫ້ຢູ່ໃນລາຍການທີ່ອະນຸຍາດ"""
    ext = os.path.splitext(file.name)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            f'ບໍ່ຮອງຮັບໄຟລ໌ນາມສະກຸນ "{ext}" — ອະນຸຍາດພຽງແຕ່: {", ".join(ALLOWED_EXTENSIONS)}'
        )