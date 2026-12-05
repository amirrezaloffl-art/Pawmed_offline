FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY frontend-react/package*.json ./
RUN npm ci
COPY frontend-react/index.html frontend-react/vite.config.js ./
COPY frontend-react/public ./public
COPY frontend-react/src ./src
RUN npm run build

FROM python:3.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PAWMED_MODE=cloud \
    PAWMED_DATA_DIR=/data
WORKDIR /app/backend
COPY backend/requirements-server.txt ./
RUN pip install --no-cache-dir -r requirements-server.txt \
    && mkdir -p /data \
    && chown 10001:10001 /data
COPY backend/*.py ./
COPY backend/routers ./routers
COPY backend/scripts/clinics.py ./scripts/clinics.py
COPY frontend/petshop-app /app/frontend/petshop-app
COPY --from=frontend /build/dist /app/frontend-react/dist
USER 10001:10001
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
