# MediCore Backend Dockerfile
FROM node:22-alpine

WORKDIR /app

# Install dependencies
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# Copy application code
COPY backend/src ./src
COPY backend/scripts ./scripts
COPY migrations ./migrations
RUN chown -R node:node /app

USER node

# Expose port
EXPOSE 5000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:5000/health/ready || exit 1

# Apply schema and seed the configured administrator before serving requests.
CMD ["sh", "-c", "npm run migrate && npm run seed && npm start"]
