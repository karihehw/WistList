FROM node:24-slim
WORKDIR /app
COPY package.json server.mjs registry.mjs ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV HOST=0.0.0.0 PORT=4174 DATA_DIR=/data
USER node
EXPOSE 4174
CMD ["node","server.mjs"]
