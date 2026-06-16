// 需安裝：npm install express socket.io cors
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  socket.on('join', ({ noteId, u_mail }) => {
    if (!noteId) return;
    socket.join(`note_${noteId}`);
    socket.data.u_mail = u_mail;
  });

  // client 發送本地變更 (簡單: 傳整段 HTML 與 timestamp)
  socket.on('local-change', ({ noteId, content, ts }) => {
    // 廣播給同 room 的其他 client
    socket.to(`note_${noteId}`).emit('remote-change', { content, ts });
  });

  // optional: notify saved to DB
  socket.on('saved', ({ noteId, savedBy }) => {
    socket.to(`note_${noteId}`).emit('remote-saved', { savedBy, ts: Date.now() });
  });
});

server.listen(3000, () => console.log('socket server listening on :3000'));