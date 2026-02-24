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
} from "lucide-react";
import { supabase, type TodoRow } from "@/lib/supabase";

type TodoItem = {
  id: string;
  text: string;
  done: boolean;
};

function mapRowToItem(row: TodoRow): TodoItem {
  return { id: row.id, text: row.text, done: row.done };
}

export default function Home() {
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTodos = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const { data, error: e } = await supabase
      .from("todos")
      .select("id, text, done, created_at, updated_at")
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
    setError(null);
    const { error: e } = await supabase
      .from("todos")
      .insert({ text: trimmed, done: false });
    if (e) {
      setError(e.message);
      return;
    }
    await fetchTodos();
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") addTodo();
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

        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="새 할 일 입력..."
            className="flex-1 px-4 py-3 rounded-lg bg-[var(--card)] border border-[var(--card-border)] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-transparent transition-shadow"
          />
          <button
            type="button"
            onClick={addTodo}
            disabled={loading}
            className="p-3 rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors flex items-center justify-center disabled:opacity-50"
            aria-label="추가"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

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
                  <span
                    className={`flex-1 text-left ${
                      todo.done
                        ? "line-through text-[var(--muted)]"
                        : "text-[var(--foreground)]"
                    }`}
                  >
                    {todo.text}
                  </span>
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
