"use client";

import { useState } from "react";
import {
  ListTodo,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  ChevronRight,
} from "lucide-react";

type TodoItem = {
  id: string;
  text: string;
  done: boolean;
};

export default function Home() {
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [input, setInput] = useState("");

  const addTodo = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setTodos((prev) => [
      ...prev,
      { id: crypto.randomUUID(), text: trimmed, done: false },
    ]);
    setInput("");
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const removeTodo = (id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") addTodo();
  };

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
            className="p-3 rounded-lg bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors flex items-center justify-center"
            aria-label="추가"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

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

        {todos.length > 0 && (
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
