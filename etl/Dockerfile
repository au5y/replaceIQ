FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY relocateiq_etl ./relocateiq_etl
ENV DATA_DIR=/data
CMD ["python", "-m", "relocateiq_etl.run"]
