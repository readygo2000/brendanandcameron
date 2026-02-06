import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HelpCircle, Send, Loader2, MessageCircle, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import ReactMarkdown from "react-markdown";
import { format, isToday, isYesterday } from "date-fns";

interface Message {
  id?: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
}

export default function Help() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const { toast } = useToast();
  const { user } = useAuth();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Load chat history on mount
  useEffect(() => {
    if (user) {
      loadChatHistory();
    } else {
      setIsLoadingHistory(false);
    }
  }, [user]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadChatHistory = async () => {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data, error } = await supabase
        .from("help_chat_messages")
        .select("id, role, content, created_at")
        .gte("created_at", sevenDaysAgo.toISOString())
        .order("created_at", { ascending: true });

      if (error) throw error;

      if (data) {
        setMessages(data.map(msg => ({
          id: msg.id,
          role: msg.role as "user" | "assistant",
          content: msg.content,
          created_at: msg.created_at,
        })));
      }
    } catch (error) {
      console.error("Error loading chat history:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const saveMessage = async (role: "user" | "assistant", content: string) => {
    if (!user) return null;
    
    try {
      const { data, error } = await supabase
        .from("help_chat_messages")
        .insert({ user_id: user.id, role, content })
        .select("id, created_at")
        .single();
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error saving message:", error);
      return null;
    }
  };

  const formatMessageDate = (dateStr?: string) => {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    if (isToday(date)) return format(date, "h:mm a");
    if (isYesterday(date)) return `Yesterday ${format(date, "h:mm a")}`;
    return format(date, "MMM d, h:mm a");
  };

  const sendMessage = async (messageToSend?: string) => {
    const userMessage = (messageToSend || input).trim();
    if (!userMessage || isLoading) return;

    if (!messageToSend) setInput("");
    
    // Add message to UI immediately
    const tempUserMessage: Message = { role: "user", content: userMessage };
    setMessages(prev => [...prev, tempUserMessage]);
    setIsLoading(true);

    // Save user message to DB
    const savedUserMsg = await saveMessage("user", userMessage);
    if (savedUserMsg) {
      setMessages(prev => prev.map((msg, idx) => 
        idx === prev.length - 1 && msg.role === "user" 
          ? { ...msg, id: savedUserMsg.id, created_at: savedUserMsg.created_at }
          : msg
      ));
    }

    try {
      // Get current session for auth token
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/help-chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ message: userMessage }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        toast({
          title: "Error",
          description: data.error || "Failed to get response",
          variant: "destructive",
        });
        return;
      }

      // Add assistant message and save to DB
      const assistantMessage: Message = { role: "assistant", content: data.reply };
      setMessages(prev => [...prev, assistantMessage]);
      
      const savedAssistantMsg = await saveMessage("assistant", data.reply);
      if (savedAssistantMsg) {
        setMessages(prev => prev.map((msg, idx) => 
          idx === prev.length - 1 && msg.role === "assistant"
            ? { ...msg, id: savedAssistantMsg.id, created_at: savedAssistantMsg.created_at }
            : msg
        ));
      }
    } catch (error) {
      console.error("Help chat error:", error);
      toast({
        title: "Error",
        description: "Failed to get a response. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = (content: string) => {
    sendMessage(content);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const suggestedQuestions = [
    "How do I add a device to my favorites?",
    "How do automations work?",
    "How do I check transit times?",
  ];

  return (
    <AppLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)] sm:h-[calc(100vh-6rem)]">
        {/* Header */}
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-foreground bg-accent">
            <HelpCircle className="h-4 w-4" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight">Help</h1>
        </div>

        {/* Chat Area */}
        <Card className="flex-1 flex flex-col min-h-0 border-3 border-foreground">
          <CardContent className="flex-1 flex flex-col p-3 min-h-0">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto space-y-3 min-h-0">
              {isLoadingHistory ? (
                <div className="h-full flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-4">
                  <MessageCircle className="h-10 w-10 text-muted-foreground mb-3" />
                  <h3 className="font-bold text-sm mb-1">Ask me anything!</h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    I can help you understand how to use CottageControl
                  </p>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {suggestedQuestions.map((q, i) => (
                      <Button
                        key={i}
                        variant="outline"
                        size="sm"
                        className="text-xs h-7 px-2"
                        onClick={() => {
                          setInput(q);
                        }}
                      >
                        {q}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, i) => (
                  <div key={msg.id || i} className="space-y-1">
                    <div
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted border border-border"
                        }`}
                      >
                        {msg.role === "assistant" ? (
                          <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:m-0 [&>ul]:my-1 [&>ol]:my-1">
                            <ReactMarkdown
                              components={{
                                a: ({ href, children }) => {
                                  // Handle internal app links
                                  if (href?.startsWith('/')) {
                                    return (
                                      <button
                                        onClick={() => navigate(href)}
                                        className="text-primary underline decoration-2 underline-offset-2 font-medium hover:text-primary/80"
                                      >
                                        {children}
                                      </button>
                                    );
                                  }
                                  // External links
                                  return (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary underline decoration-2 underline-offset-2 font-medium hover:text-primary/80"
                                    >
                                      {children}
                                    </a>
                                  );
                                },
                              }}
                            >
                              {msg.content}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                    {/* Timestamp and resend button for user messages */}
                    <div className={`flex items-center gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                      {msg.created_at && (
                        <span className="text-[10px] text-muted-foreground">
                          {formatMessageDate(msg.created_at)}
                        </span>
                      )}
                      {msg.role === "user" && !isLoading && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() => handleResend(msg.content)}
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Ask again
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted border border-border rounded-lg px-3 py-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="flex gap-2 pt-3 border-t mt-3">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question..."
                className="min-h-[40px] max-h-[100px] resize-none text-sm"
                rows={1}
              />
              <Button
                onClick={() => sendMessage()}
                disabled={!input.trim() || isLoading}
                size="icon"
                className="h-10 w-10 shrink-0"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
