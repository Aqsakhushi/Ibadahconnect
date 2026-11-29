import { useState } from 'react';
import { FaPaperPlane, FaRobot, FaTimes } from 'react-icons/fa';
import API from '../api';

const WELCOME_MESSAGE = {
  role: 'assistant',
  content: 'Hi! Ask me anything. I can help with general questions and IbadahConnect services.',
};

export default function DashboardAIChat({ floating = false }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = text.trim();
    if (!content || sending) return;

    const nextMessages = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setText('');
    setSending(true);

    try {
      const { data } = await API.post('/ai/chat', {
        messages: nextMessages.slice(-10).map(({ role, content: message }) => ({
          role,
          content: message,
        })),
      });
      setMessages((current) => [...current, {
        role: 'assistant',
        content: data.reply,
      }]);
    } catch (error) {
      setMessages((current) => [...current, {
        role: 'assistant',
        content: error.response?.data?.message || 'I could not get an answer right now. Please try again.',
      }]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20 ${
          floating ? 'fixed bottom-5 right-5 z-[65] border-emerald-800 bg-emerald-900 shadow-xl hover:bg-emerald-800' : ''
        }`}
      >
        {open ? <FaTimes /> : <FaRobot className="text-accent" />}
        {open ? 'Close AI chat' : 'Ask AI'}
      </button>

      {open && (
        <section
          aria-label="AI assistant"
          className="fixed bottom-5 right-5 z-[90] flex h-[min(620px,80vh)] w-[min(390px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
        >
          <header className="flex items-center gap-3 bg-[#0A2B23] px-4 py-3 text-white">
            <FaRobot className="text-accent" />
            <div className="flex-1">
              <h2 className="text-sm font-bold">IbadahConnect AI</h2>
              <p className="text-[11px] text-white/70">Ask general questions or get service help</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close AI chat">
              <FaTimes />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-gray-50 p-4" aria-live="polite">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm ${
                  message.role === 'user'
                    ? 'ml-auto rounded-br-sm bg-emerald-800 text-white'
                    : 'rounded-bl-sm border border-gray-200 bg-white text-gray-800'
                }`}
              >
                {message.content}
              </div>
            ))}
            {sending && <p className="text-xs text-gray-500">Thinking...</p>}
          </div>

          <p className="border-t border-gray-100 px-4 pt-2 text-[10px] leading-4 text-gray-500">
            Your message is sent to an AI provider. Avoid sharing passwords or sensitive personal information. AI responses can be inaccurate; consult a qualified scholar for religious rulings.
          </p>
          <form onSubmit={sendMessage} className="flex gap-2 p-3">
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={4000}
              placeholder="Ask a question..."
              aria-label="Ask the AI assistant"
              className="min-w-0 flex-1 rounded-full border border-gray-200 px-4 py-2 text-sm outline-none focus:border-emerald-700"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send question"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-800 text-white transition hover:bg-emerald-900 disabled:opacity-40"
            >
              <FaPaperPlane />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
