import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";

const app = express();

// Basic CORS setup for local development
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*", methods: ["GET", "POST"]
  }
});

const channels = new Map();

function serializeChannel(channel) {
  return {
    ownerId: channel.ownerId, users: Array.from(channel.users.values()), messages: channel.messages
  };
}

function removeUserFromAllChannels(socketId) {
  channels.forEach((channel, channelName) => {
    if (channel.users.has(socketId)) {
      channel.users.delete(socketId);
      io.to(channelName).emit("users_update", Array.from(channel.users.values()));
    }
  });
}


function broadcastChannelsList() {
  const list = Array.from(channels.keys());
  io.emit("channels_list", list);
}

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("get_channels", () => {
    broadcastChannelsList();
  });

  socket.on("create_channel", ({name}) => {
    if (!name || typeof name !== "string") return;

    const trimmed = name.trim();
    if (!trimmed) return;

    if (!channels.has(trimmed)) {
      const channel = {
        ownerId: socket.id, users: new Map(), messages: []
      };
      channels.set(trimmed, channel);
      console.log(`Channel created: ${trimmed} by ${socket.id}`);
      broadcastChannelsList();
    }
  });

  socket.on("join_channel", ({channelName, username}) => {
    if (!channels.has(channelName)) return;

    const channel = channels.get(channelName);
    const safeName = typeof username === "string" && username.trim() ? username.trim() : `User-${socket.id.slice(0, 5)}`;

    channel.users.set(socket.id, {id: socket.id, name: safeName});

    socket.join(channelName);

    const data = serializeChannel(channel);
    socket.emit("channel_joined", {
      channelName, ownerId: data.ownerId, users: data.users, messages: data.messages
    });

    io.to(channelName).emit("users_update", data.users);

    console.log(`User ${safeName} joined channel ${channelName}`);
  });

  socket.on("leave_channel", ({channelName}) => {
    if (!channels.has(channelName)) return;
    const channel = channels.get(channelName);

    if (channel.users.has(socket.id)) {
      channel.users.delete(socket.id);
      socket.leave(channelName);
      io.to(channelName).emit("users_update", Array.from(channel.users.values()));
      console.log(`User ${socket.id} left channel ${channelName}`);
    }
  });

  socket.on("send_message", ({channelName, username, text}) => {
    if (!channels.has(channelName)) return;
    if (!text || !text.trim()) return;

    const channel = channels.get(channelName);
    const safeText = text.trim();
    const safeName = typeof username === "string" && username.trim() ? username.trim() : "Anonymous";

    const message = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      username: safeName,
      text: safeText,
      time: new Date().toISOString()
    };

    channel.messages.push(message);

    io.to(channelName).emit("new_message", message);
  });

  socket.on("remove_user", ({channelName, userId}) => {
    if (!channels.has(channelName)) return;
    const channel = channels.get(channelName);

    if (socket.id !== channel.ownerId) {
      console.log(`Socket ${socket.id} tried to remove user from ${channelName} but is not the owner`);
      return;
    }

    if (!channel.users.has(userId)) return;

    const kickedUser = channel.users.get(userId);
    channel.users.delete(userId);

    io.to(channelName).emit("users_update", Array.from(channel.users.values()));

    const userSocket = io.sockets.sockets.get(userId);
    if (userSocket) {
      userSocket.leave(channelName);
      userSocket.emit("kicked", {channelName});
    }

    console.log(`User ${kickedUser?.name || userId} was removed from channel ${channelName}`);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    removeUserFromAllChannels(socket.id);
  });
});

app.get("/", (_req, res) => {
  res.send("Real-time chat backend is running.");
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});