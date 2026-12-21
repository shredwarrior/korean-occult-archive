# Koccult: Korean Occult Archive — Railway image. Builds the static site, then serves dist/ with server.cjs.
FROM node:22-alpine
WORKDIR /app

# Railway passes service variables to the build only when they are declared here.
ARG SITE_URL=https://koccult.toointothis.com
ARG GTM_ID
ARG ADSENSE_CLIENT
ARG ADSENSE_SLOTS
ARG GSC_VERIFICATION
ENV CI=true

COPY . .
RUN SITE_URL="$SITE_URL" GTM_ID="${GTM_ID:-GTM-THCX982N}" ADSENSE_CLIENT="$ADSENSE_CLIENT" ADSENSE_SLOTS="$ADSENSE_SLOTS" GSC_VERIFICATION="$GSC_VERIFICATION" node build.cjs

ENV NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "server.cjs"]
