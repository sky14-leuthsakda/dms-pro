from django.contrib import admin
from .models import Document, Category, AuditLog

# ລົງທະບຽນ Document ໃຫ້ເຫັນໃນ Admin Panel
admin.site.register(Document)

# ລົງທະບຽນ Category ໃຫ້ເຫັນໃນ Admin Panel
admin.site.register(Category)

# ລົງທະບຽນ AuditLog ໃຫ້ເຫັນໃນ Admin Panel
admin.site.register(AuditLog)