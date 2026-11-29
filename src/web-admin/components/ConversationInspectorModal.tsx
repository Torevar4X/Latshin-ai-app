import React from 'react';
import { X, MessageSquare, Sparkles, User, Clock, ShieldCheck, Download, Copy, Check } from 'lucide-react';
import { Conversation, Message } from '../../types';

interface ConversationInspectorModalProps {
  conversation: Conversation | null;
  messages: Message[];
  onClose: () => void;
}

export const ConversationInspectorModal: React.FC<ConversationInspectorModalProps> = ({
  conversation,
  messages,
  onClose,
}) => {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  if (!conversation) return null;

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportJson = () => {
    const data = {
      conversation,
      messages,
      exported_at: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `conversation-${conversation.id}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in">
      <div 
        className="w-full max-w-3xl glass-panel border border-white/20 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden max-h-[85vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4.5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>{conversation.title}</span>
                <span className="text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-2 py-0.2 rounded-full">
                  {messages.length} messages
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                ID: {conversation.id} · User: {conversation.user_id} · Updated: {new Date(conversation.updated_at).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJson}
              className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Export Conversation as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs font-mono">
              No message logs recorded for this conversation thread.
            </div>
          ) : (
            messages.map((m) => (
              <div 
                key={m.id} 
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} space-y-1`}
              >
                <div className="flex items-center gap-1.5 px-1 text-[10px] text-slate-400 font-mono">
                  {m.role === 'assistant' ? (
                    <>
                      <Sparkles className="w-3 h-3 text-blue-400" />
                      <span className="font-semibold text-blue-300">Latshin AI Assistant</span>
                      {m.model_used && (
                        <span className="bg-white/5 border border-white/10 px-1.5 py-0.2 rounded text-[9px]">
                          {m.model_used}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <User className="w-3 h-3 text-slate-400" />
                      <span className="font-semibold text-slate-300">User Prompt</span>
                    </>
                  )}
                  <span>·</span>
                  <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                </div>

                <div 
                  className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed transition-all ${
                    m.role === 'user'
                      ? 'bg-blue-600/30 border border-blue-400/40 text-blue-50 rounded-br-xs backdrop-blur-md font-sans'
                      : 'bg-white/[0.06] border border-white/15 text-slate-100 rounded-bl-xs backdrop-blur-md font-sans'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>

                <button
                  onClick={() => handleCopy(m.content, m.id)}
                  className="px-2 py-0.5 text-[10px] text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {copiedId === m.id ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                  <span>{copiedId === m.id ? 'Copied' : 'Copy Text'}</span>
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950/70 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400 px-5">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Audit & Compliance Inspection Mode</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
