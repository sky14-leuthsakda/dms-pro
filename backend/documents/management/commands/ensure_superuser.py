import os
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User


class Command(BaseCommand):
    help = 'ສ້າງ ຫຼື ຣີເຊັດ password ຂອງ superuser ຈາກ environment variables'

    def handle(self, *args, **options):
        username = os.environ.get('ADMIN_USERNAME')
        password = os.environ.get('ADMIN_PASSWORD')
        email = os.environ.get('ADMIN_EMAIL', 'admin@example.com')

        if not username or not password:
            self.stdout.write('ADMIN_USERNAME/ADMIN_PASSWORD ບໍ່ໄດ້ຕັ້ງໄວ້ — ຂ້າມ')
            return

        user, created = User.objects.get_or_create(
            username=username,
            defaults={'email': email, 'is_staff': True, 'is_superuser': True}
        )
        user.set_password(password)
        user.is_staff = True
        user.is_superuser = True
        user.email = email
        user.save()

        if created:
            self.stdout.write(f'ສ້າງ superuser "{username}" ໃໝ່ສຳເລັດ')
        else:
            self.stdout.write(f'ຣີເຊັດ password ຂອງ "{username}" ສຳເລັດ')