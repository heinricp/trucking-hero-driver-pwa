# Stage 1: Build
FROM node:22-slim AS build

WORKDIR /app

# Build-time environment variables inlined by Vite into the static bundle
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_APP_VERSION=1.0.0

ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
ENV VITE_APP_VERSION=$VITE_APP_VERSION

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source and build static bundle
COPY . .
RUN npm run build

# Stage 2: Production (Static SPA served by Nginx on Cloud Run $PORT)
FROM nginx:alpine AS production

# Cloud Run injects PORT (default 8080); nginx envsubst renders default.conf.template
ENV PORT=8080

COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
