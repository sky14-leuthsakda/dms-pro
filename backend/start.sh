#!/bin/sh
python manage.py migrate
python manage.py ensure_superuser
exec python manage.py runserver 0.0.0.0:$PORT