# DMS Pro — ລະບົບຈັດການເອກະສານ

ລະບົບຈັດການເອກະສານ (Document Management System) ພັດທະນາດ້ວຍ Django ແລະ PostgreSQL
ສຳລັບອັບໂຫລດ, ຄົ້ນຫາ, ຈັດໝວດໝູ່ ແລະ ຈັດການເອກະສານພາຍໃນອົງກອນ ພ້ອມລະບົບ audit log
ບັນທຶກທຸກການກະທຳຂອງຜູ້ໃຊ້

## Tech Stack

- **Backend:** Python, Django 5.2
- **Database:** PostgreSQL
- **Frontend:** Django Templates, Bootstrap
- **Security:** python-dotenv (environment variables)

## Features

- ລ໊ອກອິນ / ລະບົບສິດ (admin / staff)
- ອັບໂຫລດ, ແກ້ໄຂ, ລົບເອກະສານ
- ຄົ້ນຫາ ແລະ ກອງຕາມ category
- Dashboard ສະຫຼຸບສະຖິຕິ
- Audit Log (ບັນທຶກ login, upload, edit, delete)

## ໂຄງສ້າງ Project

    docms/
    ├── backend/ # Django project (models, views, logic)
    └── frontend/ # Templates, static files

## Installation (ວິທີຕິດຕັ້ງ)

1. Clone repository:
```bash
   git clone <your-repo-url>
   cd docms
```

2. ສ້າງ virtual environment ແລະ ຕິດຕັ້ງ package:
```bash
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
```

3. ຕັ້ງຄ່າ environment variables:
   ສ້າງໄຟລ໌ `backend/.env` ດ້ວຍເນື້ອຫາ:

    SECRET_KEY=<your-secret-key>
    DEBUG=True
    ALLOWED_HOSTS=127.0.0.1,localhost
    DB_NAME=docms_db
    DB_USER=postgres
    DB_PASSWORD=<your-password>
    DB_HOST=localhost
    DB_PORT=5432

4. Migrate database:
```bash
   python manage.py migrate
```

5. Run server:
```bash
   python manage.py runserver
```

6. ເປີດ browser ໄປທີ່ `http://127.0.0.1:8000/`

## Status

🚧 ກຳລັງພັດທະນາຕໍ່ (file validation, pagination, ແລະ feature ອື່ນໆ)