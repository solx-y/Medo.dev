/**
 * ChatPanel
 *
 * Full chat interface for requesting AI video modifications.
 * - Loads full history on mount via GET /api/projects/:id/chat
 * - Polls for new assistant replies every 2s while a response is pending
 * - Sends messages via POST /api/projects/:id/chat
 * - Shows credit cost badge, thinking indicator, error states
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Loader2, Coins, Bot, User, AlertCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: {
    requiresConfirmation?: boolean;
    patchApplied?: boolean;
    creditsCost?: number;
    creditBalance?: number;
    error?: boolean;
    status?: string;
  } | null;
  createdAt: string;
}

interface ChatPanelProps {
  projectId: string;
  projectStatus: string;
  onCompositionUpdated?: () => void; // called when patch is applied so parent re-fetches
}

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';
const POLL_INTERVAL_MS = 2000;
const MODIFY_CREDIT_COST = 15;

// ─── Component ────────────────────────────────────────────────────────────────

export function ChatPanel({ projectId, projectStatus, onCompositionUpdated }: ChatPanelProps) {
  const { user } = useUser();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifiedPatchRef = useRef<Set<string>>(new Set());

  // ── Load history ────────────────────────────────────────────────────────────
  const fetchHistory = useCallback(async (silent = false) => {
    if (!silent) setLoadingHistory(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}/chat`);
      if (!res.ok) return;
      const data = (await res.json()) as { messages: ChatMessage[] };
      setMessages(data.messages);

      // Check if an assistant reply with patchApplied just arrived
      data.messages.forEach((msg) => {
        if (
          msg.role === 'assistant' &&
          msg.metadata?.patchApplied &&
          !notifiedPatchRef.current.has(msg.id)
        ) {
          notifiedPatchRef.current.add(msg.id);
          onCompositionUpdated?.();
        }
      });

      // Stop polling once last message is from assistant (not pending)
      const last = data.messages[data.messages.length - 1];
      if (last?.role === 'assistant' || data.messages.length === 0) {
        setWaiting(false);
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      }
    } finally {
      if (!silent) setLoadingHistory(false);
    }
  }, [projectId, onCompositionUpdated]);

  useEffect(() => {
    void fetchHistory();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchHistory]);

  // Scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, waiting]);

  // ── Send message ────────────────────────────────────────────────────────────
  const handleSend = async () => {
    const text = message.trim();
    if (!text || sending || !user) return;

    setSending(true);
    setSendError(null);

    // Optimistic user message
    const optimistic: ChatMessage = {
      id: `opt-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setMessage('');

    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clerkId: user.id, message: text }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      // Start polling for assistant reply
      setWaiting(true);
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(() => void fetchHistory(true), POLL_INTERVAL_MS);

      // Refresh history to replace optimistic message with real one
      await fetchHistory(true);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to send message');
      // Remove optimistic message on error
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const isCompleted = projectStatus === 'completed';

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Message list */}
      <ScrollArea className="flex-1 px-4 py-4">
        <div className="space-y-3">
          {loadingHistory ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : messages.length === 0 ? (
            <div className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Bot className="h-4 w-4 text-primary" />
                AI Assistant
              </div>
              <p className="mt-1.5">
                {isCompleted
                  ? `Describe changes you want — adjust colors, scene text, animation speed, transitions, and more. Each modification costs ${MODIFY_CREDIT_COST} credits.`
                  : 'Scene breakdown will appear here after generation.'}
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  {/* Avatar */}
                  <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : msg.metadata?.error
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-muted text-muted-foreground'
                  }`}>
                    {msg.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                  </div>

                  {/* Bubble */}
                  <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground rounded-tr-sm'
                      : msg.metadata?.error
                        ? 'border border-destructive/20 bg-destructive/5 text-destructive rounded-tl-sm'
                        : 'border border-border bg-card text-foreground rounded-tl-sm'
                  }`}>
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>

                    {/* Patch applied badge */}
                    {msg.metadata?.patchApplied && (
                      <div className="mt-2 flex items-center gap-1.5">
                        <Sparkles className="h-3 w-3 text-success" />
                        <span className="text-xs text-success font-medium">Video updated</span>
                        {msg.metadata.creditsCost != null && (
                          <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                            -{msg.metadata.creditsCost} credits
                          </Badge>
                        )}
                      </div>
                    )}

                    {/* Clarification badge */}
                    {msg.metadata?.requiresConfirmation && (
                      <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <AlertCircle className="h-3 w-3" />
                        <span>Clarification needed — no credits charged</span>
                      </div>
                    )}

                    {/* Timestamp */}
                    <p className={`mt-1 text-[10px] ${
                      msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'
                    }`}>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}

          {/* Thinking indicator */}
          {waiting && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2.5"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
                <Bot className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">AI is modifying your video…</span>
              </div>
            </motion.div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Input area */}
      <div className="border-t bg-background p-4">
        {sendError && (
          <div className="mb-3 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {sendError}
          </div>
        )}

        {/* Credit cost hint */}
        {isCompleted && (
          <div className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Coins className="h-3 w-3" />
            <span>{MODIFY_CREDIT_COST} credits per modification</span>
          </div>
        )}

        <div className="space-y-2">
          <Textarea
            placeholder={
              isCompleted
                ? 'Describe a change (e.g. "Make the accent color blue", "Speed up the transitions")'
                : 'Video must finish generating before you can request changes…'
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isCompleted || sending || waiting}
            className="min-h-[80px] resize-none bg-background text-sm"
          />
          <Button
            className="w-full gap-2"
            disabled={!message.trim() || !isCompleted || sending || waiting}
            onClick={() => void handleSend()}
          >
            {sending || waiting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {sending ? 'Sending…' : waiting ? 'AI is thinking…' : `Modify Video · ${MODIFY_CREDIT_COST} credits`}
          </Button>
        </div>
      </div>
    </div>
  );
}
