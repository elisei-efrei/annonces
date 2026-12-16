FROM node:20

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV DB_PATH=/app/data/annonces.db
RUN mkdir -p /app/data

EXPOSE 3000
CMD ["node", "server.js"]