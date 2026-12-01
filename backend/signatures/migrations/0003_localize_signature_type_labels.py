from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('signatures', '0002_localize_signature_request_status_labels'),
    ]

    operations = [
        migrations.AlterField(
            model_name='documentsignature',
            name='signature_type',
            field=models.CharField(
                choices=[
                    ('draw', 'ແຕ້ມລາຍເຊັນ'),
                    ('upload', 'ອັບໂຫຼດຮູບລາຍເຊັນ'),
                    ('saved', 'ໃຊ້ລາຍເຊັນທີ່ບັນທຶກໄວ້'),
                ],
                default='draw',
                max_length=20,
            ),
        ),
    ]
