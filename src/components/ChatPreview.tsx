import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCheck, Clock, Lock, ShieldCheck } from 'lucide-react';
import { CONVERSATION_PREVIEWS } from '../data/landingData';
import { MOTION_EASE } from '../styles/theme';

export function ChatPreview() {
  const [activeId, setActiveId] = useState<string>(CONVERSATION_PREVIEWS[0].id);
  const [showSafetyKey, setShowSafetyKey] = useState(false);

  const activeThread =
    CONVERSATION_PREVIEWS.find((item) => item.id === activeId) ?? CONVERSATION_PREVIEWS[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.12, ease: MOTION_EASE }}
      className="relative w-full"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-violet/15 via-transparent to-emerald/10 blur-2xl opacity-80"
      />

      <div className="glass-panel overflow-hidden rounded-2xl shadow-[0_24px_60px_-20px_rgba(16,20,38,0.45)] dark:shadow-[0_28px_70px_-20px_rgba(0,0,0,0.65)]">
        {/* Conversation switcher bar */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1 rounded-lg bg-surface p-1" role="tablist" aria-label="Preview conversations">
            {CONVERSATION_PREVIEWS.map((thread) => {
              const selected = thread.id === activeThread.id;
              return (
                <button
                  key={thread.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveId(thread.id);
                    setShowSafetyKey(false);
                  }}
                  className={`relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {thread.name.split(' ')[0]}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowSafetyKey((prev) => !prev)}
            aria-expanded={showSafetyKey}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald hover:bg-emerald/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
            <span>{showSafetyKey ? 'Hide key' : 'Verify key'}</span>
          </button>
        </div>

        {/* Active thread header */}
        <div className="flex items-center justify-between gap-4 border-b border-line/70 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-elevated">
              <img
                src={activeThread.avatar}
                alt={activeThread.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-ink">
                {activeThread.name}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted truncate">
                <span>{activeThread.handle}</span>
                <span aria-hidden="true">·</span>
                <span>{activeThread.retentionLabel}</span>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted whitespace-nowrap shrink-0">
            <Lock className="h-3.5 w-3.5 text-gold" strokeWidth={1.8} />
            <span>Encrypted</span>
          </div>
        </div>

        {/* Safety number drawer */}
        <AnimatePresence initial={false}>
          {showSafetyKey && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="border-b border-line bg-surface/90 px-4 py-3 sm:px-5"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-medium text-muted">
                  Safety number fingerprint
                </span>
                <span className="font-mono text-xs font-medium tracking-wider text-gold tabular-nums">
                  {activeThread.safetyNumber}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Message feed */}
        <div className="min-h-[296px] space-y-4 px-4 py-5 sm:px-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeThread.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: MOTION_EASE }}
              className="space-y-4"
            >
              <div className="flex items-center justify-center">
                <span className="text-[11px] text-muted">
                  Today · End-to-end encrypted preview
                </span>
              </div>

              {activeThread.messages.map((message, idx) => {
                const isSelf = message.sender === 'self';
                return (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: idx * 0.07,
                      ease: MOTION_EASE,
                    }}
                    className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isSelf
                          ? 'rounded-br-sm bg-violet text-white'
                          : 'rounded-bl-sm bg-elevated text-ink border border-line/70'
                      }`}
                    >
                      {message.content}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 px-1 text-[11px] text-muted tabular-nums">
                      <span>{message.timestamp}</span>
                      {message.status === 'verified' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald">
                            <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
                            <span>Verified</span>
                          </span>
                        </>
                      )}
                      {message.ttl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-gold">
                            <Clock className="h-3 w-3" strokeWidth={1.8} />
                            <span>{message.ttl}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Passive preview composer bar */}
        <div className="border-t border-line bg-surface/60 px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card/80 px-3.5 py-2.5 text-xs text-muted">
            <span className="truncate">Interactive preview · Sign in to access your workspace</span>
            <Lock className="h-3.5 w-3.5 shrink-0 text-violet dark:text-electric" strokeWidth={1.8} />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
