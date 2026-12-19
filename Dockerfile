FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.html style.css workbench.css sheet.css hosted.css theme.css theme.js bootstrap.js site-mode.js seed.js app.js workflow.js navigation.js platform-browser.js analysis-schema.js sheet.js server.js hosted.js video-link.js public-reader.js setup-video-models.js ./
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production STUDIO_PORT=8765 STUDIO_DATA_DIR=/data STUDIO_VIDEO_CACHE=/data/video-cache
EXPOSE 8765
CMD ["node","server.js"]
