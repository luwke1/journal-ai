import React, { useState, useRef, useEffect } from 'react';
import '../index.css';

const ChatWidget = () => {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, role: 'assistant', text: "Hi — I'm your local AI assistant. How can I help today?" }
  ]);
  const [input, setInput] = useState('');
  const messagesRef = useRef(null);

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }
  }, [messages, open, full]);

  const toggleOpen = () => setOpen(o => !o);
  const toggleFull = () => setFull(f => !f);

  const sendMessage = (e) => {
    e && e.preventDefault();
    const text = input.trim();
    if (!text) return;
    const userMsg = { id: Date.now(), role: 'user', text };
    setMessages(m => [...m, userMsg]);
    setInput('');

    // Placeholder frontend-only response (replace with Ollama integration later)
    setTimeout(() => {
      const bot = { id: Date.now() + 1, role: 'assistant', text: `Echo: ${text}` };
      setMessages(m => [...m, bot]);
    }, 600);
  };

  return (
    <>
      <div className={`chat-overlay ${open ? 'open' : ''} ${full ? 'full' : ''}`} aria-hidden={!open}>
        <div className="chat-window">
          <div className="chat-header">
            <div className="chat-title">Journal AI</div>
            <div className="chat-controls">
              <button className="icon-btn" onClick={toggleFull} title="Toggle full panel">
                {full ? '⤢' : '⤡'}
              </button>
              <button className="icon-btn" onClick={toggleOpen} title="Close chat">✕</button>
            </div>
          </div>
          <div className="chat-messages" ref={messagesRef}>
            {messages.map(m => (
              <div key={m.id} className={`chat-message ${m.role}`}>
                <div className="chat-message-text">{m.text}</div>
              </div>
            ))}
          </div>
          <form className="chat-input" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Send a message..."
              aria-label="Message"
            />
            <button type="submit" className="send-btn">Send</button>
          </form>
        </div>
      </div>

      <button
        className={`chat-fab ${open ? 'hidden' : ''}`}
        onClick={toggleOpen}
        aria-label="Open chat"
        title="Open AI Assistant"
      >
        🤖
      </button>
    </>
  );
};

export default ChatWidget;
