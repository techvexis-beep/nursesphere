'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  ChevronRight,
  Send,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
import { getAllAgents, getAgentConfig, AgentType } from '@/lib/ai-agents';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  agent?: AgentType;
}

interface AgentSuggestion {
  id: AgentType;
  name: string;
  description: string;
  icon: string;
  color: string;
  exampleQuestions: string[];
}

const AGENT_ICONS: Record<AgentType, string> = {
  'study-tutor': '🎓',
  'migration-advisor': '🌍',
  motivation: '🔥',
  'job-match': '🏥',
  'community-assistant': '👥',
};

const AGENT_COLORS: Record<AgentType, string> = {
  'study-tutor': '#6366F1',
  'migration-advisor': '#0891B2',
  motivation: '#EF4444',
  'job-match': '#059669',
  'community-assistant': '#7C3AED',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function AIChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<AgentType>('study-tutor');
  const [agentSuggestionsOpen, setAgentSuggestionsOpen] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const agentConfig = getAgentConfig(selectedAgent);
  const allAgents = getAllAgents();

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, selectedAgent]);

  const sendMessage = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
      agent: selectedAgent,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: inputValue,
          agentId: selectedAgent,
          context: 'NurseSphere AI Chat',
          conversationHistory: messages
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await response.json();

      if (data.success) {
        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.response,
          timestamp: new Date(),
          agent: data.agent as AgentType,
        };
        setMessages((prev) => [...prev, assistantMessage]);
        setIsFallback(!!data.fallback);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: data.error || 'I encountered an error. Please try again.',
            timestamp: new Date(),
            agent: selectedAgent,
          },
        ]);
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            "I'm having trouble connecting. Please check your connection and try again.",
          timestamp: new Date(),
          agent: selectedAgent,
        },
      ]);
    }
  }, [inputValue, selectedAgent, messages]);

  const clearChat = () => {
    setMessages([]);
    setIsFallback(false);
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const agentSuggestions: AgentSuggestion[] = allAgents.map((agent) => ({
    id: agent.id,
    name: agent.name,
    description: agent.description,
    icon: AGENT_ICONS[agent.id],
    color: AGENT_COLORS[agent.id],
    exampleQuestions: agent.exampleQuestions,
  }));

  const agentColorClass = (color: string) => {
    const map: Record<string, string> = {
      '#6366F1': 'indigo',
      '#0891B2': 'cyan',
      '#EF4444': 'red',
      '#059669': 'emerald',
      '#7C3AED': 'violet',
    };
    return map[color] || 'indigo';
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 backdrop-blur-xl py-4 px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-primary">
              <Bot className="w-5 h-5" />
              <span className="font-bold text-xl">NurseSphere AI</span>
            </Link>
          </div>
          <div className="hidden md:flex items-center gap-6">
            <Link href="/dashboard" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Dashboard
            </Link>
            <Link href="/exams" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Exams
            </Link>
            <Link href="/study-tutor" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              Study Tutor
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Agent Selection Bar */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-2xl font-bold text-foreground">
              AI Agents
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAgentSuggestionsOpen(!agentSuggestionsOpen)}
            >
              {agentSuggestionsOpen ? 'Hide' : 'Explore'} Agents
              <ChevronRight className="w-3 h-3 ml-1" />
            </Button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {allAgents.map((agent) => {
              const colorName = agentColorClass(AGENT_COLORS[agent.id]);
              const isActive = selectedAgent === agent.id;
              return (
                <button
                  key={agent.id}
                  onClick={() => {
                    setSelectedAgent(agent.id as AgentType);
                    clearChat();
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all ${
                    isActive
                      ? `border-${colorName}-500 bg-${colorName}-500/10 text-${colorName}-500`
                      : 'border-border bg-muted/50 text-muted-foreground hover:border-primary/50'
                  }`}
                >
                  <span>{AGENT_ICONS[agent.id]}</span>
                  <span>{agent.name}</span>
                </button>
              );
            })}
          </div>

          {/* Agent Info Card */}
          <Card className="mt-4 p-4 border-border/50">
            <CardContent>
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-lg ${AGENT_COLORS[selectedAgent] === '#6366F1' ? 'bg-indigo-500' : AGENT_COLORS[selectedAgent] === '#0891B2' ? 'bg-cyan-500' : AGENT_COLORS[selectedAgent] === '#EF4444' ? 'bg-red-500' : AGENT_COLORS[selectedAgent] === '#059669' ? 'bg-emerald-500' : 'bg-violet-500'} flex items-center justify-center flex-shrink-0`}>
                  {AGENT_ICONS[selectedAgent]}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-foreground">
                    {agentConfig.name}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {agentConfig.description}
                  </p>
                  <div className="mt-2 flex gap-2">
                    {agentConfig.capabilities.slice(0, 3).map((cap) => (
                      <Badge key={cap} variant="secondary" className="text-xs">
                        {cap}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Agent Suggestions Panel */}
        {agentSuggestionsOpen && (
          <div className="mb-6 grid grid-cols-2 md:grid-cols-3 gap-4">
            {agentSuggestions.map((agent) => {
              const colorName = agentColorClass(agent.color);
              return (
                <Card
                  key={agent.id}
                  className="p-4 cursor-pointer hover:border-primary/50 transition-colors border-border"
                  onClick={() => {
                    setSelectedAgent(agent.id);
                    setAgentSuggestionsOpen(false);
                    clearChat();
                  }}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`w-8 h-8 rounded-lg ${colorName}-500 flex items-center justify-center flex-shrink-0`}>
                      {agent.icon}
                    </div>
                    <span className="font-semibold text-foreground">
                      {agent.name}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mb-3">
                    {agent.description}
                  </p>
                  <div className="space-y-1">
                    {agent.exampleQuestions.map((q, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setInputValue(q);
                          setSelectedAgent(agent.id);
                          setAgentSuggestionsOpen(false);
                        }}
                        className="text-left text-xs text-primary hover:underline underline-offset-4"
                      >
                        &ldquo;{q}&rdquo;
                      </button>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Chat Container */}
        <div className="flex flex-col h-[600px] bg-card border border-border rounded-xl shadow-sm">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                  <Bot className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-foreground">
                  Start a conversation with {agentConfig.name}
                </h3>
                <p className="text-muted-foreground mt-2 max-w-xs mx-auto">
                  {selectedAgent === 'study-tutor'
                    ? "Ask me a nursing question and I'll respond with Socratic guiding questions - never direct answers."
                    : selectedAgent === 'migration-advisor'
                    ? 'Ask me about international nursing licensing pathways.'
                    : selectedAgent === 'motivation'
                    ? "I'm here to keep you motivated and well."
                    : selectedAgent === 'job-match'
                    ? 'Ask me about nursing careers and job opportunities.'
                    : 'Ask me about community engagement and peer support.'}
                </p>
              </div>
            )}
            <AnimatePresence>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[80%] p-3 rounded-2xl ${
                      msg.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-tr-none'
                        : 'bg-muted text-foreground rounded-tl-none'
                    }`}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[10px] text-muted-foreground/70">
                        {formatTime(msg.timestamp)}
                      </span>
                      {msg.agent && msg.role === 'assistant' && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-muted-foreground/50" />
                          <span className="text-[10px] font-medium text-primary">
                            {msg.agent}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </AnimatePresence>
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-border/50 bg-card p-4">
            <form onSubmit={sendMessage} className="flex items-end gap-2">
              <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={`Ask ${agentConfig.name}...`}
                className="flex-1"
              />
              <Button type="submit" disabled={!inputValue.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </form>
            <div className="flex justify-between items-center mt-2 text-xs text-muted-foreground">
              <span>
                Agent: {agentConfig.name}{' '}
                {isFallback ? (
                  <span className="text-orange-500"> (offline mode)</span>
                ) : null}
              </span>
              <Button variant="ghost" size="sm" onClick={clearChat}>
                <X className="w-3 h-3" /> Clear
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}