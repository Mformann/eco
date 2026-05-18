## ── Build stage: install all deps + generate Prisma client ──────────────────
FROM node:20-alpine AS build
WORKDIR /app

# Copy prisma schema first — postinstall runs "prisma generate" which needs it
COPY prisma ./prisma
COPY package.json package-lock.json ./
RUN npm install

## ── Runtime stage: lean production image ────────────────────────────────────
FROM node:20-alpine AS runtime
WORKDIR /app

# Production deps only (postinstall is safe now — schema + prisma are absent,
# but @prisma/client's postinstall is a no-op when the generated client exists)
COPY package.json package-lock.json ./
RUN npm install --omit=dev --ignore-scripts

# Copy generated Prisma client from build stage
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Copy prisma schema + migrations (needed for migrate deploy at runtime)
COPY prisma ./prisma

# Copy application source
COPY . .

EXPOSE 3001

CMD ["sh", "-c", "npx prisma migrate deploy && node server.js"]
