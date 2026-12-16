import React, { useState, useRef, useEffect, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import './ChatWidget.css';

const GREETING = { id: 'greeting', role: 'assistant', text: 'Hi, what do you feel like talking about?' };

const markdownComponents = {
    code({ inline, className, children, ...props }) {
        const match = /language-(\w+)/.exec(className || '');
        if (inline || !match) return <code className={className} {...props}>{children}</code>;
        return (
            <SyntaxHighlighter style={vscDarkPlus} language={match[1]} PreTag="div" {...props}>
                {String(children).replace(/\n$/, '')}
            </SyntaxHighlighter>
        );
    },
};

function formatDate(iso) {
    return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
}

function Sources({ sources }) {
    if (!sources?.length) return null;
    // several chunks can come from the same entry; show each entry once
    const unique = [...new Map(sources.map(s => [s.journalId, s])).values()];
    return (
        <div className="chat-sources">
            <span className="chat-sources-label">From your journal:</span>
            {unique.map(s => (
                <span key={s.journalId} className="chat-source" title={`similarity ${s.score.toFixed(2)}`}>
                    {s.title}{s.date && <em> · {formatDate(s.date)}</em>}
                </span>
            ))}
        </div>
    );
}

export default function ChatWidget() {
    const [open, setOpen] = useState(false);
    const [full, setFull] = useState(false);
    const [messages, setMessages] = useState([GREETING]);
    const [input, setInput] = useState('');
    const [activeRequest, setActiveRequest] = useState(null);
    const [indexProgress, setIndexProgress] = useState(null);

    const messagesRef = useRef(null);
    const activeRequestRef = useRef(null);
    const pendingText = useRef('');
    const frame = useRef(null);

    const patchMessage = useCallback((id, patch) => {
        setMessages(prev => prev.map(m => (m.id === id ? { ...m, ...patch(m) } : m)));
    }, []);

    // Tokens can arrive faster than it's worth re-rendering markdown, so
    // buffer them and flush at most once per animation frame.
    const flush = useCallback(() => {
        frame.current = null;
        const id = activeRequestRef.current;
        const text = pendingText.current;
        pendingText.current = '';
        if (id && text) patchMessage(id, m => ({ text: m.text + text }));
    }, [patchMessage]);

    useEffect(() => {
        const { chat, index } = window.electronAPI;
        const isCurrent = (requestId) => requestId === activeRequestRef.current;

        const unsubs = [
            chat.onToken(({ requestId, text }) => {
                if (!isCurrent(requestId)) return;
                pendingText.current += text;
                frame.current ??= requestAnimationFrame(flush);
            }),
            chat.onSources(({ requestId, sources }) => {
                if (isCurrent(requestId)) patchMessage(requestId, () => ({ sources }));
            }),
            chat.onError(({ requestId, error }) => {
                if (isCurrent(requestId)) patchMessage(requestId, () => ({ error }));
            }),
            chat.onEnd(({ requestId }) => {
                if (!isCurrent(requestId)) return;
                flush();
                activeRequestRef.current = null;
                setActiveRequest(null);
            }),
            index.onProgress(p => setIndexProgress(p.done < p.total ? p : null)),
        ];

        return () => {
            unsubs.forEach(off => off());
            if (frame.current) cancelAnimationFrame(frame.current);
        };
    }, [flush, patchMessage]);

    // Stick to the bottom while a reply streams in, unless the user has
    // scrolled up to re-read something.
    useEffect(() => {
        const el = messagesRef.current;
        if (!el) return;
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        if (nearBottom || !activeRequest) el.scrollTop = el.scrollHeight;
    }, [messages, open, full, activeRequest]);

    const sendMessage = (e) => {
        e?.preventDefault();
        const text = input.trim();
        if (!text || activeRequest) return;

        const requestId = crypto.randomUUID();
        const history = [...messages, { role: 'user', text }]
            .filter(m => m.id !== GREETING.id && m.text && !m.error)
            .map(m => ({ role: m.role, content: m.text }));

        setMessages(prev => [
            ...prev,
            { id: crypto.randomUUID(), role: 'user', text },
            { id: requestId, role: 'assistant', text: '' },
        ]);
        setInput('');

        activeRequestRef.current = requestId;
        setActiveRequest(requestId);
        window.electronAPI.chat.start(requestId, history);
    };

    const stop = () => {
        if (activeRequest) window.electronAPI.chat.cancel(activeRequest);
    };

    return (
        <>
            <div className={`chat-overlay ${open ? 'open' : ''} ${full ? 'full' : ''}`}>
                <div className="chat-window">
                    <div className="chat-header">
                        <div>
                            <div className="chat-title">Journal AI</div>
                            {indexProgress && (
                                <div className="chat-subtitle">
                                    Indexing journals {indexProgress.done}/{indexProgress.total}
                                </div>
                            )}
                        </div>
                        <div className="chat-controls">
                            <button className="icon-btn" onClick={() => setFull(f => !f)} title={full ? 'Shrink' : 'Expand'}>
                                {full ? '⤢' : '⤡'}
                            </button>
                            <button className="icon-btn" onClick={() => setOpen(false)} title="Close">✕</button>
                        </div>
                    </div>

                    <div className="chat-messages" ref={messagesRef}>
                        {messages.map(m => (
                            <div key={m.id} className={`chat-message ${m.role}`}>
                                <div className="chat-message-text">
                                    {m.role === 'assistant' && !m.text && !m.error && m.id === activeRequest ? (
                                        <span className="typing"><i /><i /><i /></span>
                                    ) : (
                                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                                            {m.text}
                                        </ReactMarkdown>
                                    )}
                                    {m.error && <div className="chat-error">{m.error}</div>}
                                </div>
                                {m.role === 'assistant' && <Sources sources={m.sources} />}
                            </div>
                        ))}
                    </div>

                    <form className="chat-input" onSubmit={sendMessage}>
                        <input
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            placeholder="Send a message..."
                            autoFocus
                        />
                        {activeRequest ? (
                            <button type="button" className="send-btn stop" onClick={stop}>Stop</button>
                        ) : (
                            <button type="submit" className="send-btn" disabled={!input.trim()}>Send</button>
                        )}
                    </form>
                </div>
            </div>

            <button className={`chat-fab ${open ? 'hidden' : ''}`} onClick={() => setOpen(true)} title="Open chat">
                💬
            </button>
        </>
    );
}
