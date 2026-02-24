"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ListTodo,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  ChevronRight,
  Loader2,
  Paperclip,
} from "lucide-react";
import { supabase, type TodoRow } from "@/lib/supabase";

type TodoItem = {
  id: string;
  text: string;
  done: boolean;
  font?: string | null;
  fontSize?: string | null;
  attachment?: string | null;
  isPriority?: boolean;
};

function mapRowToItem(row: TodoRow): TodoItem {
  return {
    id: row.id,
    text: row.text,
    done: row.done,
    font: row.font,
    fontSize: row.font_size,
    attachment: row.attachment,
    isPriority: row.is_priority,
  };
}

export default function Home() {
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorFont, setEditorFont] = useState<"default" | "sans" | "serif" | "mono">("default");
  const [editorFontSize, setEditorFontSize] = useState<"sm" | "md" | "lg">("md");
  const [editorAttachment, setEditorAttachment] = useState("");
  const [editorPriority, setEditorPriority] = useState(false);

  const fetchTodos = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const { data, error: e } = await supabase
      .from("todos")
      .select("id, text, done, created_at, updated_at, font, font_size, attachment, is_priority")
      .order("created_at", { ascending: true });
    if (e) {
      setError(e.message);
      setTodos([]);
      return;
    }
    setTodos((data ?? []).map(mapRowToItem));
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      await fetchTodos();
      setLoading(false);
    })();
  }, [fetchTodos]);

  const addTodo = async () => {
    if (!supabase) return;
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput("");
    setEditorAttachment("");
    setEditorPriority(false);
    setError(null);
    const { error: e } = await supabase
      .from("todos")
      .insert({
        text: trimmed,
        done: false,
        font: editorFont === "default" ? null : editorFont,
        font_size: editorFontSize,
        attachment: editorAttachment.trim() || null,
        is_priority: editorPriority,
      });
    if (e) {
      setError(e.message);
      return;
    }
    await fetchTodos();
    setIsEditorOpen(false);
  };

  const toggleTodo = async (id: string) => {
    if (!supabase) return;
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;
    setError(null);
    const { error: e } = await supabase
      .from("todos")
      .update({ done: !todo.done })
      .eq("id", id);
    if (e) {
      setError(e.message);
      return;
    }
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const removeTodo = async (id: string) => {
    if (!supabase) return;
    setError(null);
    const { error: e } = await supabase.from("todos").delete().eq("id", id);
    if (e) {
      setError(e.message);
      return;
    }
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  if (!supabase) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center py-12 px-4">
        <div className="w-full max-w-md rounded-lg bg-[var(--card)] border border-[var(--card-border)] p-6 space-y-3">
          <h2 className="text-lg font-semibold text-[var(--foreground)]">
            Supabase 설정이 필요합니다
          </h2>
          <p className="text-sm text-[var(--muted)]">
            프로젝트 루트에 <code className="bg-[var(--card-border)] px-1 rounded">.env.local</code> 파일을 만들고 아래 변수를 설정한 뒤 개발 서버를 다시 실행하세요.
          </p>
          <pre className="text-xs text-[var(--muted)] bg-[var(--background)] p-3 rounded overflow-x-auto">
            {`NEXT_PUBLIC_SUPABASE_URL=https://프로젝트ID.supabase.co\nNEXT_PUBLIC_SUPABASE_ANON_KEY=anon키`}
          </pre>
          <p className="text-sm text-[var(--muted)]">
            값은 Supabase 대시보드 → Settings → API에서 확인할 수 있습니다.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center py-12 px-4">
      <div className="w-full max-w-md flex flex-col gap-8">
        <header className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[var(--card)] border border-[var(--card-border)]">
            <ListTodo className="w-6 h-6 text-[var(--accent)]" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">my-todo</h1>
            <p className="text-sm text-[var(--muted)]">
              할 일을 추가하고 완료해 보세요
            </p>
          </div>
        </header>

        {error && (
          <p className="text-sm text-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}

        {!isEditorOpen ? (
          <button
            type="button"
            onClick={() => setIsEditorOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[var(--card-border)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
          >
            <Plus className="w-5 h-5" />
            <span>새 할 일 추가</span>
          </button>
        ) : (
          <div className="rounded-lg bg-[var(--card)] border border-[var(--card-border)] p-4 space-y-3">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="할 일 내용을 입력하세요..."
              rows={3}
              className="w-full resize-none px-3 py-2 rounded-md bg-transparent border border-[var(--card-border)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-transparent text-sm"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div className="space-y-1">
                <p className="text-[var(--muted)]">폰트</p>
                <select
                  value={editorFont}
                  onChange={(e) =>
                    setEditorFont(e.target.value as "default" | "sans" | "serif" | "mono")
                  }
                  className="w-full px-2 py-1.5 rounded-md bg-[var(--background)] border border-[var(--card-border)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  <option value="default">기본</option>
                  <option value="sans">Sans</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Mono</option>
                </select>
              </div>
              <div className="space-y-1">
                <p className="text-[var(--muted)]">글자 크기</p>
                <select
                  value={editorFontSize}
                  onChange={(e) =>
                    setEditorFontSize(e.target.value as "sm" | "md" | "lg")
                  }
                  className="w-full px-2 py-1.5 rounded-md bg-[var(--background)] border border-[var(--card-border)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                >
                  <option value="sm">작게</option>
                  <option value="md">보통</option>
                  <option value="lg">크게</option>
                </select>
              </div>
              <label className="flex items-center gap-2 mt-1 sm:mt-6 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editorPriority}
                  onChange={(e) => setEditorPriority(e.target.checked)}
                  className="h-3 w-3 rounded border-[var(--card-border)] bg-[var(--background)] text-[var(--accent)] focus:ring-[var(--accent)]"
                />
                <span className="text-[var(--muted)]">우선순위</span>
              </label>
            </div>

            <div className="space-y-1 text-xs sm:text-sm">
              <p className="text-[var(--muted)]">첨부 (URL 또는 설명)</p>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center rounded-md bg-[var(--card-border)]/80 p-1">
                  <Paperclip className="w-3 h-3 text-[var(--muted)]" />
                </span>
                <input
                  type="text"
                  value={editorAttachment}
                  onChange={(e) => setEditorAttachment(e.target.value)}
                  placeholder="예: https://..., Figma 링크 등"
                  className="flex-1 px-3 py-1.5 rounded-md bg-[var(--background)] border border-[var(--card-border)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditorOpen(false);
                  setInput("");
                  setEditorAttachment("");
                  setEditorPriority(false);
                  setEditorFont("default");
                  setEditorFontSize("md");
                }}
                className="px-3 py-2 rounded-md text-xs sm:text-sm text-[var(--muted)] hover:bg-[var(--card-border)] transition-colors"
              >
                취소
              </button>
              <button
                type="button"
                onClick={addTodo}
                disabled={loading || !input.trim()}
                className="px-3 py-2 rounded-md bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 text-xs sm:text-sm transition-colors"
              >
                추가
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex justify-center text-[var(--muted)]">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {todos.length === 0 ? (
              <li className="py-12 text-center text-[var(--muted)] flex flex-col items-center gap-2">
                <Square className="w-10 h-10 opacity-50" />
                <span>아직 할 일이 없어요. 위에서 추가해 보세요.</span>
              </li>
            ) : (
              todos.map((todo) => (
                <li
                  key={todo.id}
                  className="group flex items-center gap-3 px-4 py-3 rounded-lg bg-[var(--card)] border border-[var(--card-border)] hover:border-[var(--muted)]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleTodo(todo.id)}
                    className="flex-shrink-0 text-[var(--muted)] hover:text-[var(--success)] transition-colors"
                    aria-label={todo.done ? "완료 취소" : "완료"}
                  >
                    {todo.done ? (
                      <CheckSquare className="w-5 h-5 text-[var(--success)]" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {todo.isPriority && (
                        <span className="inline-flex items-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-[10px] px-2 py-0.5 font-medium">
                          우선
                        </span>
                      )}
                    </div>
                    <span
                      className={`block text-left break-words ${
                        todo.done
                          ? "line-through text-[var(--muted)]"
                          : "text-[var(--foreground)]"
                      } ${
                        todo.font === "serif"
                          ? "font-serif"
                          : todo.font === "mono"
                          ? "font-mono"
                          : "font-sans"
                      } ${
                        todo.fontSize === "sm"
                          ? "text-xs"
                          : todo.fontSize === "lg"
                          ? "text-base"
                          : "text-sm"
                      }`}
                    >
                      {todo.text}
                    </span>
                    {todo.attachment && (
                      <div className="flex items-center gap-2 text-[10px] text-[var(--muted)]">
                        <Paperclip className="w-3 h-3" />
                        <span className="truncate">
                          {todo.attachment}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTodo(todo.id)}
                    className="flex-shrink-0 p-1.5 rounded text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 transition-colors opacity-0 group-hover:opacity-100"
                    aria-label="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))
            )}
          </ul>
        )}

        {todos.length > 0 && !loading && (
          <footer className="flex items-center gap-2 text-sm text-[var(--muted)]">
            <ChevronRight className="w-4 h-4" />
            <span>
              완료: {todos.filter((t) => t.done).length} / {todos.length}
            </span>
          </footer>
        )}
      </div>
    </div>
  );
}
