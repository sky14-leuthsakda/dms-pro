from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('documents', '0007_tag_alter_category_options_alter_document_options_and_more'),
    ]

    operations = [
        migrations.AlterField(
            model_name='document',
            name='status',
            field=models.CharField(
                choices=[
                    ('draft', 'ຮ່າງ'),
                    ('review', 'ກຳລັງກວດສອບ'),
                    ('approved', 'ອະນຸມັດແລ້ວ'),
                    ('archived', 'ເກັບໄວ້'),
                ],
                default='approved',
                max_length=20,
            ),
        ),
        migrations.AlterField(
            model_name='document',
            name='confidentiality',
            field=models.CharField(
                choices=[
                    ('public', 'ທົ່ວໄປ'),
                    ('internal', 'ພາຍໃນ'),
                    ('confidential', 'ລັບ'),
                    ('restricted', 'ລັບທີ່ສຸດ'),
                ],
                default='internal',
                max_length=20,
            ),
        ),
    ]
