from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('signatures', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='signaturerequest',
            name='status',
            field=models.CharField(
                choices=[
                    ('pending', 'ລໍຖ້າການເຊັນ'),
                    ('signed', 'ເຊັນແລ້ວ'),
                    ('declined', 'ປະຕິເສດ'),
                ],
                default='pending',
                max_length=20,
            ),
        ),
    ]
