import React, { useEffect, useState } from "react";
import { socket } from "./socket";
import LoginScreen from "./components/LoginScreen.jsx";
import ChannelList from "./components/ChannelList.jsx";
import ChatWindow from "./components/ChatWindow.jsx";
import Participants from "./components/Participants.jsx";
import UserSearch from "./components/UserSearch.jsx";

export default function App() {
  const [username, setUsername] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [socketId, setSocketId] = useState(null);

  const [channels, setChannels] = useState([]);
  const [currentChannel, setCurrentChannel] = useState(null);

  const [messages, setMessages] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [channelOwnerId, setChannelOwnerId] = useState(null);

  useEffect(() => {
    socket.on("connect", () => {
      setSocketId(socket.id);
    });

    socket.on("channels_list", (list) => {
      setChannels(list);
    });

    socket.on("channel_joined", (data) => {
      setCurrentChannel(data.channelName);
      setMessages(data.messages || []);
      setParticipants(data.users || []);
      setChannelOwnerId(data.ownerId || null);
    });

    socket.on("users_update", (users) => {
      setParticipants(users || []);
    });

    socket.on("new_message", (message) => {
      setMessages((prev) => [...prev, message]);
    });

    socket.on("kicked", ({channelName}) => {
      if (currentChannel === channelName) {
        alert("You were removed from the channel by owner.");
        setCurrentChannel(null);
        setMessages([]);
        setParticipants([]);
        setChannelOwnerId(null);
      }
    });

    return () => {
      socket.off("connect");
      socket.off("channels_list");
      socket.off("channel_joined");
      socket.off("users_update");
      socket.off("new_message");
      socket.off("kicked");
    };
  }, [currentChannel]);

  const handleLogin = (name) => {
    setUsername(name);
    setIsLoggedIn(true);
    socket.emit("get_channels");
  };

  const handleCreateChannel = (name) => {
    socket.emit("create_channel", {name});
  };

  const handleSelectChannel = (channelName) => {
    if (currentChannel && currentChannel !== channelName) {
      socket.emit("leave_channel", {channelName: currentChannel});
    }
    socket.emit("join_channel", {channelName, username});
  };

  const handleSendMessage = (text) => {
    if (!currentChannel) return;
    socket.emit("send_message", {
      channelName: currentChannel, username, text
    });
  };

  const handleRemoveUser = (userId) => {
    if (!currentChannel) return;
    socket.emit("remove_user", {
      channelName: currentChannel, userId
    });
  };

  const isChannelOwner = socketId && channelOwnerId === socketId;

  if (!isLoggedIn) {
    return <LoginScreen onLogin={handleLogin}/>;
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div>
          <h1>Real-time Chat</h1>
        </div>
        <div className="user-info">
          <span className="user-name">User: {username}</span>
          <span className="user-id">Socket: {socketId}</span>
        </div>
      </header>

      <main className="layout">
        <aside className="sidebar">
          <ChannelList
            channels={channels}
            currentChannel={currentChannel}
            onCreateChannel={handleCreateChannel}
            onSelectChannel={handleSelectChannel}
          />
        </aside>

        <section className="chat-section">
          {currentChannel ? (<ChatWindow
              channelName={currentChannel}
              messages={messages}
              onSendMessage={handleSendMessage}
            />) : (<div className="empty-state">
              <h2>Select a channel</h2>
              <p>Create or join a channel to start chatting.</p>
            </div>)}
        </section>

        <aside className="sidebar">
          <UserSearch participants={participants}/>
          <Participants
            participants={participants}
            isOwner={isChannelOwner}
            onRemoveUser={handleRemoveUser}
            ownerId={channelOwnerId}
          />
        </aside>
      </main>
    </div>
  );
}