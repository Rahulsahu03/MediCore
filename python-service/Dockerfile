# MediCore Python Analytics Service Dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app ./app
COPY tests ./tests
RUN groupadd --system medicore \
    && useradd --system --gid medicore --create-home medicore \
    && chown -R medicore:medicore /app

USER medicore

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=5)" || exit 1

# Start the application
CMD ["sh", "-c", "uvicorn app.main:app --host ${ANALYTICS_HOST:-0.0.0.0} --port ${ANALYTICS_PORT:-8000}"]
