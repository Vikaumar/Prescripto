import { useState, useRef, useEffect } from 'react';
import { chat } from '../services/api';
import './ChatBot.css';

function ChatBot({ prescriptionId }) {
    const [messages, setMessages] = useState([
        {
            role: 'assistant',
            content: 'Hello! 👋 I\'m your Prescripto assistant. I can help you understand your prescription. Ask me anything about your medicines, dosages, or any medical terms you don\'t understand.',
        },
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isMinimized, setIsMinimized] = useState(true); // Start minimized
    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const handleSend = async () => {
        const trimmedInput = input.trim();
        if (!trimmedInput || isLoading) return;

        // Add user message
        const userMessage = { role: 'user', content: trimmedInput };
        setMessages((prev) => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);

        try {
            const response = await chat(trimmedInput, prescriptionId);
            const assistantMessage = {
                role: 'assistant',
                content: response.data.response,
            };
            setMessages((prev) => [...prev, assistantMessage]);
        } catch {
            const errorMessage = {
                role: 'assistant',
                content: 'Sorry, I encountered an error. Please try again.',
                isError: true,
            };
            setMessages((prev) => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
            inputRef.current?.focus();
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const suggestedQuestions = [
        'What are the side effects?',
        'When should I take this?',
        'Can I take this with food?',
        'What if I miss a dose?',
    ];

    const handleSuggestionClick = (question) => {
        setInput(question);
        inputRef.current?.focus();
    };

    if (isMinimized) {
        return (
            <button
                type="button"
                className="chatbot-fab"
                onClick={() => setIsMinimized(false)}
                aria-label="Open Prescripto AI assistant"
            >
                <span className="fab-icon" aria-hidden="true">💬</span>
                <span className="fab-text">Chat</span>
            </button>
        );
    }

    return (
        <div className="chatbot" role="region" aria-label="Prescripto AI assistant">
            <div className="chatbot-header">
                <div className="chatbot-title">
                    <div className="chatbot-avatar" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                    </div>
                    <div>
                        <h4>Prescripto Assistant</h4>
                        <span className="chatbot-status">
                            {isLoading ? 'Typing...' : 'AI Educational Helper'}
                        </span>
                    </div>
                </div>
                <button
                    type="button"
                    className="chatbot-minimize"
                    onClick={() => setIsMinimized(true)}
                    aria-label="Minimize chat"
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                        <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                </button>
            </div>
            <p className="chatbot-disclaimer">
                AI responses are for educational understanding only and are not verified medical advice.
            </p>

            <div className="chatbot-messages">
                {messages.map((msg, index) => (
                    <div
                        key={index}
                        className={`message ${msg.role} ${msg.isError ? 'error' : ''}`}
                    >
                        {msg.role === 'assistant' && (
                            <div className="message-avatar">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                                </svg>
                            </div>
                        )}
                        <div className="message-content">
                            <p>{msg.content}</p>
                        </div>
                    </div>
                ))}

                {isLoading && (
                    <div className="message assistant">
                        <div className="message-avatar">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                            </svg>
                        </div>
                        <div className="message-content typing">
                            <span className="dot"></span>
                            <span className="dot"></span>
                            <span className="dot"></span>
                        </div>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>

            {messages.length === 1 && (
                <div className="chatbot-suggestions">
                    <p className="suggestions-label">Quick questions:</p>
                    <div className="suggestions-list">
                        {suggestedQuestions.map((q, i) => (
                            <button
                                key={i}
                                className="suggestion-btn"
                                onClick={() => handleSuggestionClick(q)}
                            >
                                {q}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="chatbot-input">
                <input
                    ref={inputRef}
                    type="text"
                    aria-label="Ask about your prescription"
                    placeholder="Ask about your prescription..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isLoading}
                />
                <button
                    type="button"
                    className="send-btn"
                    onClick={handleSend}
                    disabled={!input.trim() || isLoading}
                    aria-label="Send message"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="22" y1="2" x2="11" y2="13" />
                        <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                </button>
            </div>
        </div>
    );
}

export default ChatBot;
