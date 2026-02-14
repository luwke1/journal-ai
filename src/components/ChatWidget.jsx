import React, { useState, useRef, useEffect } from 'react';
import { streamChat } from '../api/ollama';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import './ChatWidget.css';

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

    const sendMessage = async (e) => {
        e && e.preventDefault();
        const text = input.trim();
        if (!text) return;

        const userMsg = { id: Date.now(), role: 'user', text };
        const updatedMessages = [...messages, userMsg];
        setMessages(updatedMessages);
        setInput('');

        const assistantId = Date.now() + 1;
        setMessages(prev => [...prev, { id: assistantId, role: 'assistant', text: '' }]);

        const history = [
            {
                role: 'system',
                content: 'You are an emotional assistant. Respond with empathy and understanding, but be honest and critical.'
            },
            ...updatedMessages.map(m => ({ role: m.role, content: m.text }))
        ];

        let accumulatedText = "";
        await streamChat(history, (chunk) => {
            accumulatedText += chunk;
            setMessages(prev => prev.map(msg =>
                msg.id === assistantId ? { ...msg, text: accumulatedText } : msg
            ));
        });
    };

    return (
        <>
            <div className={`chat-overlay ${open ? 'open' : ''} ${full ? 'full' : ''}`}>
                <div className="chat-window">
                    <div className="chat-header">
                        <div className="chat-title">Journal AI</div>
                        <div className="chat-controls">
                            <button className="icon-btn" onClick={toggleFull}>{full ? '⤢' : '⤡'}</button>
                            <button className="icon-btn" onClick={toggleOpen}>✕</button>
                        </div>
                    </div>

                    <div className="chat-messages" ref={messagesRef}>
                        {messages.map(m => (
                            <div key={m.id} className={`chat-message ${m.role}`}>
                                <div className="chat-message-text">
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            code({ node, inline, className, children, ...props }) {
                                                const match = /language-(\w+)/.exec(className || '');
                                                const content = String(children).replace(/\n$/, '');
                                                return !inline && match ? (
                                                    <SyntaxHighlighter
                                                        style={vscDarkPlus}
                                                        language={match[1]}
                                                        PreTag="div"
                                                        {...props}
                                                    >
                                                        {content}
                                                    </SyntaxHighlighter>
                                                ) : (
                                                    <code className={className} {...props}>{children}</code>
                                                );
                                            }
                                        }}
                                    >
                                        {m.text}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        ))}
                    </div>

                    <form className="chat-input" onSubmit={sendMessage}>
                        <input
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            placeholder="Send a message..."
                        />
                        <button type="submit" className="send-btn">Send</button>
                    </form>
                </div>
            </div>

            <button
                className={`chat-fab ${open ? 'hidden' : ''}`}
                onClick={toggleOpen}
            >
                🤖
            </button>
        </>
    );
};

export default ChatWidget;