import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  MessageSquareHeart,
  PhoneCall,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { MarkdownText } from '../../components/MarkdownText';

interface Citation {
  id: string;
  title: string;
  source: string;
  year: string;
  url: string;
  topic?: string;
}

interface EmergencyAlert {
  level: 'normal' | 'urgent' | 'emergency' | 'out_of_scope';
  title?: string;
  message?: string;
  headline?: string;
  guidance?: string;
  recommendedAction?: string;
  emergencyNumbers?: { region: string; number: string; note: string }[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  disclaimer?: string;
  modelUsed?: string;
  fallbackUsed?: boolean;
  emergencyAlert?: EmergencyAlert | null;
}

const SUGGESTED_TOPICS = [
  'What are the reasons for obesity?',
  'How do resting blood pressure readings support heart health?',
  'What everyday habits help maintain healthy glucose levels?',
  'How can I avoid duplicating active ingredients in OTC medicines?',
  'What does balanced weekly exercise look like for adults?',
  'Why is sleep consistency important for cardiovascular recovery?',
];

export function AssistantModule() {
  const { user, token } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      content:
        'Welcome to the Clinical Reference Assistant. Ask educational questions about preventive health, obesity, diabetes, blood pressure, anatomy, medicines, nutrition, exercise, or sleep. Responses are grounded in curated public health references (WHO, CDC, NHS, NIH, MedlinePlus, ICMR-NIN, MoHFW).',
      disclaimer:
        'Educational health information only — not a substitute for professional medical diagnosis or urgent care.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      content: trimmed,
    };
    const historySnapshot = messages.slice(-6).map((m) => ({ sender: m.sender, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: trimmed,
          history: historySnapshot,
          userRole: user?.role,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        reply?: string;
        citations?: Citation[];
        references?: Citation[];
        disclaimer?: string;
        safetyNotice?: string;
        modelUsed?: string;
        fallbackUsed?: boolean;
        emergencyAlert?: EmergencyAlert | null;
        error?: string;
      };
      const textReply = (data.answer ?? data.reply ?? '').trim();
      if (!res.ok || !textReply) {
        setError(data.error || 'The Clinical Reference Assistant is temporarily unavailable.');
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          content: textReply,
          citations: data.citations ?? data.references ?? [],
          disclaimer: data.disclaimer ?? data.safetyNotice,
          modelUsed: data.modelUsed,
          fallbackUsed: Boolean(data.fallbackUsed),
          emergencyAlert: data.emergencyAlert ?? null,
        },
      ]);
    } catch {
      setError('Unable to reach the Clinical Reference Assistant right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Suggested Topics Rail */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-[#d1c7e4] bg-[#eee8f6] p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#4c3d75]">
            <MessageSquareHeart className="h-5 w-5" />
            <h2 className="font-['Plus_Jakarta_Sans'] text-[16px] font-bold">
              Clinical Reference Assistant
            </h2>
          </div>
          <p className="text-[13px] leading-relaxed text-[#4f4663]">
            Evidence-oriented healthcare education grounded in WHO, CDC, NHS, NIH, MedlinePlus,
            ICMR-NIN, and MoHFW references.
          </p>
          <div className="rounded-xl border border-[#cfc5e0] bg-[#f6f3fb] p-3 text-[12px] text-[#4c4266]">
            <ShieldCheck className="mr-1 inline h-4 w-4 text-[#52437d]" />
            Non-diagnostic educational guidance. Emergency in India: call <strong>112</strong> or{' '}
            <strong>108</strong>.
          </div>
        </div>

        <div className="rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] p-5 space-y-2.5">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-[#51605b]">
            Suggested Study Topics
          </div>
          {SUGGESTED_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => void sendMessage(topic)}
              disabled={loading}
              className="w-full rounded-xl border border-[#ddd9d0] bg-[#f2eee6] px-3.5 py-2.5 text-left text-[13px] text-[#2c3b36] transition-colors hover:bg-[#e5e1d7] disabled:opacity-60"
            >
              {topic}
            </button>
          ))}
        </div>
      </aside>

      {/* Conversation Column */}
      <div className="lg:col-span-8 flex flex-col rounded-2xl border border-[#d6d2c8] bg-[#f8f5ef] overflow-hidden min-h-[540px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-[#285a4b] text-[#f8f6f1]'
                    : 'border border-[#dcd8ce] bg-[#f1ede4] text-[#1f2c27]'
                }`}
              >
                {msg.emergencyAlert?.level === 'emergency' && (
                  <div className="mb-3 rounded-xl border border-[#d88c79] bg-[#fae5df] p-3 text-[#7a2414]">
                    <div className="flex items-center gap-2 font-bold text-[13px]">
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      {msg.emergencyAlert.title ?? msg.emergencyAlert.headline ?? 'Emergency Medical Attention Needed'}
                    </div>
                    <p className="mt-1 text-[12px]">
                      {msg.emergencyAlert.message ?? msg.emergencyAlert.guidance}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                      <span className="rounded-md bg-[#f2cfc5] px-2 py-0.5">India: 112 / 108</span>
                      <span className="rounded-md bg-[#f2cfc5] px-2 py-0.5">Tele-MANAS: 14416</span>
                      <span className="rounded-md bg-[#f2cfc5] px-2 py-0.5">US: 911</span>
                      <span className="rounded-md bg-[#f2cfc5] px-2 py-0.5">UK: 999</span>
                    </div>
                  </div>
                )}

                {(msg.emergencyAlert?.level === 'out_of_scope' || msg.emergencyAlert?.level === 'urgent') && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#e3d2a4] bg-[#f7efd7] p-2.5 text-[12px] text-[#664f16]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <span className="font-semibold">
                        {msg.emergencyAlert.title ?? msg.emergencyAlert.headline ?? 'Clinician Evaluation Recommended'}:
                      </span>{' '}
                      {msg.emergencyAlert.message ?? msg.emergencyAlert.guidance}
                    </div>
                  </div>
                )}

                {msg.fallbackUsed && (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#e3d2a4] bg-[#f7efd7] p-2.5 text-[12px] text-[#664f16]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <span className="font-semibold">Reference Fallback Mode:</span> Live AI synthesis was unavailable for this reply; showing curated public health excerpts instead.
                    </div>
                  </div>
                )}

                {msg.sender === 'assistant' ? (
                  <MarkdownText content={msg.content} />
                ) : (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 border-t border-[#d8d4ca] pt-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#52437d]">
                      <BookOpen className="h-3.5 w-3.5" />
                      Cited References
                    </div>
                    {msg.citations.map((c, idx) => (
                      <a
                        key={`${c.id}-${idx}`}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#d4cfe0] bg-[#f7f4fb] px-2.5 py-1.5 text-[12px] text-[#3d3160] hover:bg-[#ede7f5]"
                      >
                        <span className="truncate">
                          [{idx + 1}] {c.source} ({c.year}): {c.title}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
                {(msg.disclaimer || (user?.role === 'ADMIN' && msg.modelUsed)) && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5e6b66]">
                    <span>{msg.disclaimer}</span>
                    {user?.role === 'ADMIN' && msg.modelUsed && (
                      <span className="font-['IBM_Plex_Mono'] text-[10px] uppercase">
                        {msg.modelUsed}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-[13px] text-[#55635e]">Reviewing curated references...</div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-3 rounded-xl border border-[#e3bdb1] bg-[#f6e5df] px-3.5 py-2 text-[13px] text-[#833d26]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-[#dedad1] bg-[#efebe2] p-3.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a health education question (e.g., What are the reasons for obesity?)..."
            className="flex-1 rounded-xl border border-[#cbc7bd] bg-[#fbfaf6] px-4 py-2.5 text-[14px] text-[#1f2c27] focus:border-[#285a4b] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#285a4b] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1e463a] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
