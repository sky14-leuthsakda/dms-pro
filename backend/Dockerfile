# ໃຊ້ Python 3.11 ເປັນພື້ນຖານ (base image)
FROM python:3.11-slim

# ຕັ້ງ folder ເຮັດວຽກພາຍໃນ container
WORKDIR /app

# ຕິດຕັ້ງ dependency ຂອງລະບົບ ທີ່ pypdf/cryptography ຕ້ອງການ
RUN apt-get update && apt-get install -y \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements.txt ເຂົ້າກ່ອນ (ໃຊ້ cache ຂອງ Docker ໃຫ້ build ໄວຂຶ້ນຄັ້ງຕໍ່ໄປ)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy code ທັງໝົດຂອງ backend ເຂົ້າ container
COPY . .

# ເປີດ port 8000 ໃຫ້ພາຍນອກເຂົ້າຫາໄດ້
EXPOSE 8000

# ຄຳສັ່ງເລີ່ມຕົ້ນເມື່ອ container ຖືກ run
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]