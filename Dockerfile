# Stage 1: Build
FROM node:20-alpine AS build

ARG APP_VERSION=unknown
ENV NUXT_PUBLIC_APP_VERSION=$APP_VERSION

# Set production environment for build
ENV NODE_ENV=production

# Install build dependencies for some npm packages if needed
RUN apk add --no-cache libc6-compat

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies
RUN npm ci --include=dev

# Copy the rest of the source code
COPY . .

# Build the app
RUN npm run build

# Stage 2: Production
FROM node:20-alpine AS production

ARG APP_VERSION=unknown
ENV NUXT_PUBLIC_APP_VERSION=$APP_VERSION

WORKDIR /app

# Set production environment
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001

# Copy the build output from the build stage
COPY --from=build /app/.output ./.output

# Expose the port the app runs on
EXPOSE 3001

# Start the application
CMD ["node", ".output/server/index.mjs"]
