import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, Users, MessageSquare, FileText, ArrowRight, X, 
  Clock, ShieldAlert, Sparkles, Filter, CornerDownLeft, ExternalLink,
  CheckCircle2, User as UserIcon
} from 'lucide-react';
import { User, Conversation, Message, AuditLog, SubscriptionTier } from '../../types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  auditLogs: AuditLog[];
  tiers: SubscriptionTier[];
  onNavigateToUser: (user: User) => void;
  onInspectConversation: (conv: Conversation) => void;
  onNavigateToAuditLog: (log: AuditLog) => void;
}

type SearchCategory = 'all' | 'users' | 'conversations' | 'audit';

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  users,
  conversations,
  messages,
  auditLogs,
  tiers,
  onNavigateToUser,
  onInspectConversation,
  onNavigateToAuditLog,
}) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<SearchCategory>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto focus on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
      setSelectedIndex(0);
    } else {
      setQuery('');
      setActiveCategory('all');
    }
  }, [isOpen]);

  // Helper to highlight matching substrings
  const highlightMatch = (text: string, q: string) => {
    if (!q.trim() || !text) return text;
    const regex = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) => 
      regex.test(part) ? (
        <mark key={i} className="bg-blue-500/35 text-cyan-200 font-semibold px-0.5 rounded">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  // Perform search
  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();

    // Matching Users
    const matchedUsers = users.filter(u => {
      if (!q) return false;
      return (
        u.display_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.clerk_id.toLowerCase().includes(q) ||
        u.tier_id.toLowerCase().includes(q) ||
        (u.ban_reason && u.ban_reason.toLowerCase().includes(q))
      );
    });

    // Matching Conversations (title, user_id, or message text)
    const matchedConversations = conversations.filter(c => {
      if (!q) return false;
      if (c.title.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) return true;
      const convMsgs = messages[c.id] || [];
      return convMsgs.some(m => m.content.toLowerCase().includes(q));
    });

    // Matching Audit Logs
    const matchedAuditLogs = auditLogs.filter(a => {
      if (!q) return false;
      const jsonDetails = JSON.stringify({ before: a.before_state, after: a.after_state }).toLowerCase();
      return (
        a.action.toLowerCase().includes(q) ||
        a.admin_email.toLowerCase().includes(q) ||
        a.entity_table.toLowerCase().includes(q) ||
        (a.entity_id && a.entity_id.toLowerCase().includes(q)) ||
        jsonDetails.includes(q)
      );
    });

    return {
      users: matchedUsers,
      conversations: matchedConversations,
      auditLogs: matchedAuditLogs,
      totalCount: matchedUsers.length + matchedConversations.length + matchedAuditLogs.length,
    };
  }, [query, users, conversations, messages, auditLogs]);

  // Combined active list for keyboard navigation
  const activeItems = useMemo(() => {
    const list: Array<
      | { type: 'user'; data: User }
      | { type: 'conversation'; data: Conversation; snippet?: string }
      | { type: 'audit'; data: AuditLog }
    > = [];

    if (activeCategory === 'all' || activeCategory === 'users') {
      filteredResults.users.forEach(u => list.push({ type: 'user', data: u }));
    }
    if (activeCategory === 'all' || activeCategory === 'conversations') {
      filteredResults.conversations.forEach(c => {
        const convMsgs = messages[c.id] || [];
        const matchingMsg = convMsgs.find(m => m.content.toLowerCase().includes(query.trim().toLowerCase()));
        list.push({ 
          type: 'conversation', 
          data: c,
          snippet: matchingMsg ? matchingMsg.content.slice(0, 110) + '...' : undefined
        });
      });
    }
    if (activeCategory === 'all' || activeCategory === 'audit') {
      filteredResults.auditLogs.forEach(a => list.push({ type: 'audit', data: a }));
    }

    return list;
  }, [filteredResults, activeCategory, messages, query]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % (activeItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + activeItems.length) % (activeItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = activeItems[selectedIndex];
      if (current) {
        if (current.type === 'user') {
          onNavigateToUser(current.data);
          onClose();
        } else if (current.type === 'conversation') {
          onInspectConversation(current.data);
          onClose();
        } else if (current.type === 'audit') {
          onNavigateToAuditLog(current.data);
          onClose();
        }
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 md:pt-24 bg-black/80 backdrop-blur-xl animate-fade-in">
      <div 
        className="w-full max-w-3xl glass-panel border border-white/20 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden max-h-[82vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Search Header Bar */}
        <div className="p-4 border-b border-white/10 flex items-center gap-3 bg-white/[0.02]">
          <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400 shrink-0 shadow-[0_0_15px_rgba(59,130,246,0.3)]">
            <Search className="w-4 h-4" />
          </div>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search across users, conversations, messages, and audit logs..."
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none font-sans"
          />
          {query && (
            <button
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
              title="Clear Search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onClose}
            className="px-2 py-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[11px] font-mono text-slate-400 hover:text-white transition-colors"
          >
            ESC
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="px-4 py-2 border-b border-white/10 flex items-center gap-2 overflow-x-auto bg-black/20 text-xs">
          <button
            onClick={() => { setActiveCategory('all'); setSelectedIndex(0); }}
            className={`px-3 py-1 rounded-xl transition-all font-medium flex items-center gap-1.5 shrink-0 ${
              activeCategory === 'all'
                ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <span>All Results</span>
            {query.trim() && (
              <span className="font-mono text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full">
                {filteredResults.totalCount}
              </span>
            )}
          </button>

          <button
            onClick={() => { setActiveCategory('users'); setSelectedIndex(0); }}
            className={`px-3 py-1 rounded-xl transition-all font-medium flex items-center gap-1.5 shrink-0 ${
              activeCategory === 'users'
                ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-blue-300" />
            <span>Users</span>
            {query.trim() && (
              <span className="font-mono text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full">
                {filteredResults.users.length}
              </span>
            )}
          </button>

          <button
            onClick={() => { setActiveCategory('conversations'); setSelectedIndex(0); }}
            className={`px-3 py-1 rounded-xl transition-all font-medium flex items-center gap-1.5 shrink-0 ${
              activeCategory === 'conversations'
                ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-indigo-300" />
            <span>Conversations</span>
            {query.trim() && (
              <span className="font-mono text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full">
                {filteredResults.conversations.length}
              </span>
            )}
          </button>

          <button
            onClick={() => { setActiveCategory('audit'); setSelectedIndex(0); }}
            className={`px-3 py-1 rounded-xl transition-all font-medium flex items-center gap-1.5 shrink-0 ${
              activeCategory === 'audit'
                ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-emerald-300" />
            <span>Audit Logs</span>
            {query.trim() && (
              <span className="font-mono text-[10px] bg-black/40 px-1.5 py-0.2 rounded-full">
                {filteredResults.auditLogs.length}
              </span>
            )}
          </button>
        </div>

        {/* Results List Viewport */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {!query.trim() ? (
            /* Empty State: Quick Suggestions */
            <div className="py-6 px-4 space-y-4">
              <div className="text-xs text-slate-400 font-medium">Quick Suggestions & Recent Entities:</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Recent Users preview */}
                <div className="bg-white/[0.03] border border-white/5 rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-blue-300 flex items-center gap-1.5 font-mono">
                    <Users className="w-3.5 h-3.5" />
                    <span>Active Users ({users.length})</span>
                  </div>
                  <div className="space-y-1">
                    {users.slice(0, 3).map(u => (
                      <button
                        key={u.id}
                        onClick={() => { onNavigateToUser(u); onClose(); }}
                        className="w-full text-left p-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 truncate flex items-center justify-between transition-colors"
                      >
                        <span className="truncate">{u.display_name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{u.email.split('@')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent Conversations preview */}
                <div className="bg-white/[0.03] border border-white/5 rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-indigo-300 flex items-center gap-1.5 font-mono">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Recent Chats ({conversations.length})</span>
                  </div>
                  <div className="space-y-1">
                    {conversations.slice(0, 3).map(c => (
                      <button
                        key={c.id}
                        onClick={() => { onInspectConversation(c); onClose(); }}
                        className="w-full text-left p-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 truncate block transition-colors"
                      >
                        <span className="truncate block">{c.title}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent Audit Mutations preview */}
                <div className="bg-white/[0.03] border border-white/5 rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5 font-mono">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Audit Events ({auditLogs.length})</span>
                  </div>
                  <div className="space-y-1">
                    {auditLogs.slice(0, 3).map(l => (
                      <button
                        key={l.id}
                        onClick={() => { onNavigateToAuditLog(l); onClose(); }}
                        className="w-full text-left p-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 truncate flex items-center justify-between transition-colors font-mono"
                      >
                        <span className="text-[10px] text-emerald-400 truncate">{l.action}</span>
                        <span className="text-[9px] text-slate-500">{l.entity_table}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 text-center text-slate-500 text-[11px] font-mono">
                Type any keyword to query names, emails, conversation contents, and audit actions simultaneously.
              </div>
            </div>
          ) : activeItems.length === 0 ? (
            /* No Results */
            <div className="py-12 text-center text-slate-400 space-y-2">
              <Search className="w-8 h-8 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-200">No results found for "{query}"</div>
              <div className="text-xs text-slate-500 max-w-sm mx-auto">
                No matching user records, conversation titles, or audit logs matched your query. Try a different term or filter.
              </div>
            </div>
          ) : (
            /* Results List */
            <div className="space-y-1">
              {activeItems.map((item, index) => {
                const isSelected = index === selectedIndex;

                if (item.type === 'user') {
                  const u = item.data;
                  const tierName = tiers.find(t => t.id === u.tier_id)?.display_name || u.tier_id;
                  return (
                    <div
                      key={`user-${u.id}`}
                      onClick={() => { onNavigateToUser(u); onClose(); }}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`p-3 rounded-2xl flex items-center justify-between gap-3 transition-all cursor-pointer border ${
                        isSelected 
                          ? 'bg-blue-600/20 border-blue-400/50 shadow-[0_0_15px_rgba(59,130,246,0.25)] text-white' 
                          : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white text-xs shrink-0">
                          {u.display_name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex items-center gap-2">
                            <span>{highlightMatch(u.display_name, query)}</span>
                            <span className="text-[9px] font-mono bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2 py-0.2 rounded-full">
                              {tierName}
                            </span>
                            {u.is_banned && (
                              <span className="text-[9px] font-mono bg-red-500/20 text-red-300 border border-red-500/30 px-1.5 py-0.2 rounded-full">
                                BANNED
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate font-mono">
                            {highlightMatch(u.email, query)} · Clerk: {u.clerk_id}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-right shrink-0">
                        <span className="text-[10px] text-slate-400 font-mono hidden sm:inline-block">
                          Last active: {new Date(u.last_seen).toLocaleDateString()}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-400/20 flex items-center gap-1">
                          <span>User</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                }

                if (item.type === 'conversation') {
                  const c = item.data;
                  const convMsgs = messages[c.id] || [];
                  return (
                    <div
                      key={`conv-${c.id}`}
                      onClick={() => { onInspectConversation(c); onClose(); }}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`p-3 rounded-2xl flex items-center justify-between gap-3 transition-all cursor-pointer border ${
                        isSelected 
                          ? 'bg-indigo-600/20 border-indigo-400/50 shadow-[0_0_15px_rgba(99,102,241,0.25)] text-white' 
                          : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white shrink-0">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex items-center gap-2">
                            <span>{highlightMatch(c.title, query)}</span>
                            <span className="text-[9px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 px-1.5 py-0.2 rounded-full">
                              {convMsgs.length} messages
                            </span>
                          </div>
                          {item.snippet ? (
                            <div className="text-[11px] text-cyan-200 truncate mt-0.5 font-sans">
                              Match: "{highlightMatch(item.snippet, query)}"
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 truncate font-mono">
                              ID: {c.id} · User: {c.user_id}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-right shrink-0">
                        <span className="text-[10px] text-slate-400 font-mono hidden sm:inline-block">
                          {new Date(c.updated_at).toLocaleDateString()}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-300 border border-indigo-400/20 flex items-center gap-1">
                          <span>Inspect</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                }

                if (item.type === 'audit') {
                  const log = item.data;
                  return (
                    <div
                      key={`audit-${log.id}`}
                      onClick={() => { onNavigateToAuditLog(log); onClose(); }}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`p-3 rounded-2xl flex items-center justify-between gap-3 transition-all cursor-pointer border ${
                        isSelected 
                          ? 'bg-emerald-600/20 border-emerald-400/50 shadow-[0_0_15px_rgba(16,185,129,0.25)] text-white' 
                          : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white shrink-0 font-mono font-bold text-xs">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 font-mono">
                          <div className="text-xs font-bold text-emerald-400 flex items-center gap-2">
                            <span>{highlightMatch(log.action, query)}</span>
                            <span className="text-[9px] text-slate-400 bg-white/5 px-2 py-0.2 rounded-full border border-white/10">
                              table: {log.entity_table}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">
                            Admin: {highlightMatch(log.admin_email, query)}
                            {log.entity_id && ` · target: ${log.entity_id}`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-right shrink-0">
                        <span className="text-[10px] text-slate-400 font-mono hidden sm:inline-block">
                          {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-400/20 flex items-center gap-1">
                          <span>Audit</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                }

                return null;
              })}
            </div>
          )}
        </div>

        {/* Modal Footer Hotkey Guide */}
        <div className="p-3 bg-slate-950/70 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-slate-400 px-5">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-[10px]">↑</kbd>
              <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-[10px]">↓</kbd>
              <span>navigate</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-[10px]">↵</kbd>
              <span>select item</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-[10px]">esc</kbd>
              <span>close</span>
            </span>
          </div>

          <div className="text-blue-300 text-[10px]">
            Latshin Admin Global Query Engine
          </div>
        </div>
      </div>
    </div>
  );
};
