FROM node:22-alpine

WORKDIR /app

# Install production dependencies first so Docker caches this layer unless package files change
COPY package*.json ./
RUN npm ci --omit=dev

# Copy application source and seed script
COPY src ./src
COPY seeds ./seeds

ENV NODE_ENV=production
EXPOSE 5000

# Run as non-root user for container security
USER node

CMD ["node", "src/server.js"]
