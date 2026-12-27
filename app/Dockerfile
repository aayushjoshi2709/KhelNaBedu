# Web build of the app, served by nginx. The API is reached on the same
# address (the ingress routes /api and /ws to the backend).
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public ids for sign-in buttons. Unset leaves that button saying it is not set up.
ARG EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB
ARG EXPO_PUBLIC_FACEBOOK_APP_ID
ENV EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB=$EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB \
    EXPO_PUBLIC_FACEBOOK_APP_ID=$EXPO_PUBLIC_FACEBOOK_APP_ID
RUN npx expo export --platform web

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 80
