FROM python:3.11-slim
WORKDIR /app/backend
RUN apt-get update && apt-get install -y \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY frontend/ /app/frontend
RUN chmod +x start.sh
EXPOSE 8000
CMD ["sh", "start.sh"]