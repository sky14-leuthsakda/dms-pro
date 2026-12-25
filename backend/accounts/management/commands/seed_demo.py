import io
import os

from cryptography.fernet import Fernet
from django.conf import settings
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas

from accounts.models import Department, UserProfile
from accounts.services import auth_service
from documents.models import AuditLog, Category, Document, DocumentTemplate, Notification, Tag
from signatures.models import OrganizationStamp, PersonalSignature, SignatureRequest


def _build_pdf_bytes(title, lines):
    """Generate a valid single-page PDF document for demo templates and documents."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.setFont('Helvetica-Bold', 16)
    pdf.drawString(72, 760, title)
    pdf.setFont('Helvetica', 11)
    y = 730
    for line in lines:
        pdf.drawString(72, y, line)
        y -= 20
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def _build_png_bytes(label, border_rgb, bg_rgba=(255, 255, 255, 0), size=(320, 120)):
    """Generate a valid RGBA PNG image for demo personal signatures."""
    image = Image.new('RGBA', size, bg_rgba)
    draw = ImageDraw.Draw(image)
    draw.rectangle([4, 4, size[0] - 5, size[1] - 5], outline=border_rgb + (255,), width=4)
    draw.line([(24, size[1] - 32), (size[0] - 24, size[1] - 32)], fill=border_rgb + (255,), width=2)
    draw.text((24, 24), label, fill=border_rgb + (255,))
    buffer = io.BytesIO()
    image.save(buffer, format='PNG')
    return buffer.getvalue()


def _build_circular_stamp_bytes(title, subtitle, ink_rgb, size=280):
    """Generate a transparent circular double-ring seal PNG in classic red or blue ink."""
    image = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    ink = ink_rgb + (255,)
    soft_ink = ink_rgb + (220,)

    draw.ellipse([8, 8, size - 9, size - 9], outline=ink, width=6)
    draw.ellipse([20, 20, size - 21, size - 21], outline=ink, width=2)
    draw.ellipse([64, 64, size - 65, size - 65], outline=soft_ink, width=2)

    cx = size // 2
    cy = size // 2
    draw.line([(36, cy - 22), (size - 36, cy - 22)], fill=soft_ink, width=2)
    draw.line([(36, cy + 22), (size - 36, cy + 22)], fill=soft_ink, width=2)

    title_font = ImageFont.load_default(size=22)
    sub_font = ImageFont.load_default(size=16)

    title_box = draw.textbbox((0, 0), title, font=title_font)
    title_w = title_box[2] - title_box[0]
    title_h = title_box[3] - title_box[1]
    draw.text((cx - title_w // 2, cy - title_h // 2 - 3), title, fill=ink, font=title_font)

    sub_box = draw.textbbox((0, 0), subtitle, font=sub_font)
    sub_w = sub_box[2] - sub_box[0]
    draw.text((cx - sub_w // 2, 34), subtitle, fill=ink, font=sub_font)
    draw.text((cx - sub_w // 2, size - 54), '* VERIFIED *', fill=ink, font=sub_font)

    buffer = io.BytesIO()
    image.save(buffer, format='PNG')
    return buffer.getvalue()


class Command(BaseCommand):
    help = 'Seed idempotent demo departments, role accounts, templates, documents, and signatures for dev/mobile testing.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--password',
            default=os.getenv('SEED_DEMO_PASSWORD', 'DemoPass123!'),
            help='Password assigned to newly created demo users (default: DemoPass123!).',
        )
        parser.add_argument(
            '--force',
            action='store_true',
            help='Allow running seed_demo even when DEBUG is False.',
        )

    def _validate_environment(self, force):
        if not settings.DEBUG and not force:
            raise CommandError(
                'Refusing to run seed_demo when DEBUG=False. Pass --force only in non-production environments.'
            )
        raw_key = getattr(settings, 'FILE_ENCRYPTION_KEY', None) or ''
        try:
            Fernet(raw_key.encode())
        except Exception as exc:
            raise CommandError(
                'Valid FILE_ENCRYPTION_KEY is required before seeding encrypted documents and signatures.'
            ) from exc

    @transaction.atomic
    def handle(self, *args, **options):
        self._validate_environment(force=options['force'])
        demo_password = options['password']

        # 1. Departments
        departments = {}
        dept_specs = [
            ('IT', 'ພະແນກໄອທີ', 'ເຕັກໂນໂລຊີ, ໂຄງລ່າງພື້ນຖານ ແລະ ພັດທະນາລະບົບ'),
            ('FIN', 'ພະແນກການເງິນ', 'ງົບປະມານ, ໃບບິນ ແລະ ການອະນຸມັດການເງິນ'),
            ('HR', 'ພະແນກບຸກຄະລາກອນ', 'ບໍລິຫານບຸກຄະລາກອນ, ນະໂຍບາຍ ແລະ ການຂໍລາພັກ'),
        ]
        for code, name, description in dept_specs:
            dept, _ = Department.objects.get_or_create(
                code=code,
                defaults={'name': name, 'description': description},
            )
            departments[code] = dept

        # 2. Demo Users covering all SkyDocs roles
        users = {}
        user_specs = [
            ('demo_admin', 'admin@dms-pro.local', 'ຜູ້ດູແລ', 'ລະບົບ', 'admin', 'IT'),
            ('demo_ceo', 'ceo@dms-pro.local', 'ສົມສັກ', 'ຜູ້ອຳນວຍການ', 'ceo', None),
            ('demo_manager_it', 'manager.it@dms-pro.local', 'ຄຳຫຼ້າ', 'ຫົວໜ້າພະແນກໄອທີ', 'manager', 'IT'),
            ('demo_manager_fin', 'manager.fin@dms-pro.local', 'ວັນ', 'ຫົວໜ້າພະແນກການເງິນ', 'manager', 'FIN'),
            ('demo_editor_hr', 'editor.hr@dms-pro.local', 'ນ້ອຍ', 'ພະນັກງານບຸກຄະລາກອນ', 'editor', 'HR'),
            ('demo_emp_it', 'emp.it@dms-pro.local', 'ອະນຸສອນ', 'ພະນັກງານໄອທີ', 'user', 'IT'),
            ('demo_emp_fin', 'emp.fin@dms-pro.local', 'ແກ້ວ', 'ພະນັກງານການເງິນ', 'user', 'FIN'),
        ]
        for username, email, first_name, last_name, role, dept_code in user_specs:
            dept = departments.get(dept_code)
            existing = User.objects.filter(username=username).first()
            if existing:
                if dept is not None:
                    profile, _ = UserProfile.objects.get_or_create(user=existing)
                    if profile.department_id is None:
                        profile.department = dept
                        profile.save(update_fields=['department'])
                users[username] = existing
                continue

            if User.objects.filter(email__iexact=email).exists():
                self.stdout.write(
                    self.style.WARNING(f"Skipped user '{username}': email '{email}' already exists.")
                )
                continue

            users[username] = auth_service.create_user_account(
                username=username,
                password=demo_password,
                email=email,
                first_name=first_name,
                last_name=last_name,
                role=role,
                department=dept,
            )

        # 3. Categories & Tags
        categories = {}
        category_specs = [
            ('ສັນຍາ', 'ສັນຍາ ແລະ ຂໍ້ຕົກລົງ', 'bi-file-earmark-check', '#2563EB'),
            ('ບົດບັນທຶກ', 'ບົດບັນທຶກກອງປະຊຸມ', 'bi-journal-text', '#0EA5E9'),
            ('ແຈ້ງການ', 'ແຈ້ງການພາຍໃນອົງກອນ', 'bi-megaphone', '#F59E0B'),
            ('ການເງິນ', 'ໃບສະເໜີງົບປະມານ ແລະ ການເງິນ', 'bi-cash-stack', '#10B981'),
        ]
        for name, desc, icon, color in category_specs:
            cat, _ = Category.objects.get_or_create(
                name=name,
                defaults={'description': desc, 'icon': icon, 'color': color},
            )
            categories[name] = cat

        tags = {}
        for tag_name, color in [('ດ່ວນ', '#EF4444'), ('ອະນຸມັດແລ້ວ', '#10B981'), ('2026', '#2563EB')]:
            tag, _ = Tag.objects.get_or_create(name=tag_name, defaults={'color': color})
            tags[tag_name] = tag

        # 4. Organization & Department Document Templates
        template_specs = [
            (
                'ແບບຟອມຂໍລາພັກ',
                'ແບບຟອມມາດຕະຖານສຳລັບພະນັກງານທຸກພະແນກ',
                'leave_request_template.pdf',
                categories['ແຈ້ງການ'],
                None,
                users.get('demo_admin'),
            ),
            (
                'ແບບຟອມຂໍສິດລະບົບ IT',
                'ແບບຟອມສຳລັບພະແນກໄອທີ',
                'it_access_template.pdf',
                categories['ບົດບັນທຶກ'],
                departments['IT'],
                users.get('demo_manager_it'),
            ),
            (
                'ແບບຟອມເບີກຈ່າຍງົບປະມານ',
                'ແບບຟອມສະເໜີອະນຸມັດງົບປະມານພະແນກການເງິນ',
                'finance_expense_template.pdf',
                categories['ການເງິນ'],
                departments['FIN'],
                users.get('demo_manager_fin'),
            ),
        ]
        for title, desc, filename, cat, dept, creator in template_specs:
            if not DocumentTemplate.objects.filter(title=title).exists():
                pdf_title = filename.replace('_', ' ').rsplit('.', 1)[0].title()
                pdf_bytes = _build_pdf_bytes(pdf_title, ['SkyDocs Official Template', f'File: {filename}'])
                DocumentTemplate.objects.create(
                    title=title,
                    description=desc,
                    file=ContentFile(pdf_bytes, name=filename),
                    category=cat,
                    department=dept,
                    file_size=len(pdf_bytes),
                    is_active=True,
                    created_by=creator,
                )

        # 5. Documents across Space Scopes
        documents = {}
        doc_specs = [
            (
                'ນະໂຍບາຍຄວາມປອດໄພຂໍ້ມູນອົງກອນ 2026',
                'ເອກະສານນະໂຍບາຍທົ່ວອົງກອນສຳລັບພະນັກງານທຸກຄົນ',
                'org_security_policy_2026.pdf',
                categories['ແຈ້ງການ'],
                None,
                'approved',
                'public',
                users.get('demo_admin'),
                ['2026', 'ອະນຸມັດແລ້ວ'],
            ),
            (
                'ແຜນງານພັດທະນາລະບົບ SkyDocs Q1-2026',
                'ເອກະສານຂໍອະນຸມັດແຜນງານປະຈຳໄຕມາດ 1',
                'it_roadmap_q1_2026.pdf',
                categories['ບົດບັນທຶກ'],
                departments['IT'],
                'review',
                'internal',
                users.get('demo_emp_it'),
                ['ດ່ວນ', '2026'],
            ),
            (
                'ສັນຍາຈັດຊື້ອຸປະກອນ Server IT-2026-01',
                'ສັນຍາລັບພາຍໃນພະແນກໄອທີ ລໍຖ້າການເຊັນອະນຸມັດ',
                'it_server_contract_2026.pdf',
                categories['ສັນຍາ'],
                departments['IT'],
                'review',
                'confidential',
                users.get('demo_emp_it'),
                ['ດ່ວນ'],
            ),
            (
                'ບົດສະຫຼຸບງົບປະມານປະຈຳເດືອນ FIN-2026',
                'ລາຍງານການເງິນພາຍໃນພະແນກການເງິນ',
                'fin_budget_summary_2026.pdf',
                categories['ການເງິນ'],
                departments['FIN'],
                'approved',
                'internal',
                users.get('demo_emp_fin'),
                ['ອະນຸມັດແລ້ວ', '2026'],
            ),
        ]
        for title, desc, filename, cat, dept, doc_status, conf, owner, tag_names in doc_specs:
            if not owner:
                continue
            existing_doc = Document.objects.filter(title=title, is_deleted=False).first()
            if existing_doc:
                documents[title] = existing_doc
                continue

            pdf_title = filename.replace('_', ' ').rsplit('.', 1)[0].title()
            pdf_bytes = _build_pdf_bytes(
                pdf_title,
                [
                    'SkyDocs Demo Document',
                    f'Department: {dept.code if dept else "Organization"}',
                    f'Confidentiality: {conf}',
                ],
            )
            doc = Document.objects.create(
                title=title,
                description=desc,
                file=ContentFile(pdf_bytes, name=filename),
                category=cat,
                department=dept,
                status=doc_status,
                confidentiality=conf,
                uploaded_by=owner,
                extracted_text=f'{title} {desc}',
                file_size=len(pdf_bytes),
            )
            doc.tags.add(*[tags[t] for t in tag_names if t in tags])
            AuditLog.objects.create(
                user=owner,
                action='upload',
                document=doc,
                description=f'[Seed] Uploaded demo document: {title}',
            )
            documents[title] = doc

        # 6. Personal Signatures & Organization Stamps
        ceo_user = users.get('demo_ceo')
        it_mgr = users.get('demo_manager_it')
        it_emp = users.get('demo_emp_it')

        if ceo_user and not PersonalSignature.objects.filter(user=ceo_user, name='ລາຍເຊັນຫຼັກຜູ້ອຳນວຍການ').exists():
            sig_png = _build_png_bytes('Somsack (CEO)', (37, 99, 235))
            PersonalSignature.objects.create(
                user=ceo_user,
                name='ລາຍເຊັນຫຼັກຜູ້ອຳນວຍການ',
                title='ຜູ້ອຳນວຍການ',
                image=ContentFile(sig_png, name='ceo_sig.png'),
                is_default=True,
            )

        if it_mgr and not PersonalSignature.objects.filter(user=it_mgr, name='ລາຍເຊັນຫົວໜ້າພະແນກໄອທີ').exists():
            sig_png = _build_png_bytes('Khamla (IT Mgr)', (15, 23, 42))
            PersonalSignature.objects.create(
                user=it_mgr,
                name='ລາຍເຊັນຫົວໜ້າພະແນກໄອທີ',
                title='ຫົວໜ້າພະແນກໄອທີ',
                image=ContentFile(sig_png, name='it_mgr_sig.png'),
                is_default=True,
            )

        if ceo_user and not OrganizationStamp.objects.filter(stamp_type='company', name='ຕາປະທັບບໍລິສັດ SkyDocs').exists():
            stamp_png = _build_circular_stamp_bytes('SKYDOCS', 'COMPANY SEAL', (220, 38, 38))
            OrganizationStamp.objects.create(
                name='ຕາປະທັບບໍລິສັດ SkyDocs',
                stamp_type='company',
                department=None,
                image=ContentFile(stamp_png, name='company_stamp.png'),
                is_active=True,
                created_by=ceo_user,
            )

        if ceo_user and not OrganizationStamp.objects.filter(stamp_type='department', department=departments['IT']).exists():
            dept_stamp_png = _build_circular_stamp_bytes('IT DEPT', 'APPROVED SEAL', (37, 99, 235))
            OrganizationStamp.objects.create(
                name='ຕາປະທັບພະແນກໄອທີ',
                stamp_type='department',
                department=departments['IT'],
                image=ContentFile(dept_stamp_png, name='it_dept_stamp.png'),
                is_active=True,
                created_by=ceo_user,
            )

        # 7. Pending Signature Requests & Notifications
        roadmap_doc = documents.get('ແຜນງານພັດທະນາລະບົບ SkyDocs Q1-2026')
        if it_emp and ceo_user and roadmap_doc:
            if not SignatureRequest.objects.filter(document=roadmap_doc, requester=it_emp, assigned_to=ceo_user).exists():
                SignatureRequest.objects.create(
                    document=roadmap_doc,
                    requester=it_emp,
                    assigned_to=ceo_user,
                    status='pending',
                    message='ກະລຸນາກວດສອບ ແລະ ເຊັນອະນຸມັດແຜນງານ Q1/2026',
                )
            if not Notification.objects.filter(recipient=ceo_user, document=roadmap_doc, notification_type='sig_request').exists():
                Notification.objects.create(
                    recipient=ceo_user,
                    actor=it_emp,
                    notification_type='sig_request',
                    title='ຄຳຮ້ອງຂໍລາຍເຊັນໃໝ່',
                    message=f'{it_emp.username} ຂໍໃຫ້ທ່ານເຊັນເອກະສານ: {roadmap_doc.title}',
                    document=roadmap_doc,
                )

        contract_doc = documents.get('ສັນຍາຈັດຊື້ອຸປະກອນ Server IT-2026-01')
        if it_emp and it_mgr and contract_doc:
            if not SignatureRequest.objects.filter(document=contract_doc, requester=it_emp, assigned_to=it_mgr).exists():
                SignatureRequest.objects.create(
                    document=contract_doc,
                    requester=it_emp,
                    assigned_to=it_mgr,
                    status='pending',
                    message='ຂໍຄວາມເຫັນຊອບຈາກຫົວໜ້າພະແນກ IT',
                )
            if not Notification.objects.filter(recipient=it_mgr, document=contract_doc, notification_type='sig_request').exists():
                Notification.objects.create(
                    recipient=it_mgr,
                    actor=it_emp,
                    notification_type='sig_request',
                    title='ຄຳຮ້ອງຂໍລາຍເຊັນໃໝ່',
                    message=f'{it_emp.username} ຂໍໃຫ້ທ່ານເຊັນເອກະສານ: {contract_doc.title}',
                    document=contract_doc,
                )

        self.stdout.write(self.style.SUCCESS('Demo data seeded successfully.'))
        self.stdout.write('Demo accounts (username / email / role / department):')
        for username, email, _, _, role, dept_code in user_specs:
            self.stdout.write(f'  - {username} ({email}) | role={role} | dept={dept_code or "ALL"}')
