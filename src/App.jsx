import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";

const FILTERS = ["all", "active", "completed"];
const PROJECTS = [
  { name: "Personal", color: "#b7a6d8", count: 3 },
  { name: "Work", color: "#f2c96c", count: 2 },
  { name: "Appointments", color: "#72a9bd", count: 4 },
];

function App() {
  const [tasks, setTasks] = useState([]);
  const [taskText, setTaskText] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [status, setStatus] = useState({ message: "Loading tasks..." });
  const [tagText, setTagText] = useState("");
  const [subtaskText, setSubtaskText] = useState("");

  function reportError(message, error) {
    console.error(message, error);
    setStatus({
      message: `${message} ${error.message || "Please try again."}`,
      isError: true,
    });
  }

  useEffect(() => {
    async function loadTasks() {
      const { data, error } = await supabase
        .from("tasks")
        .select(
          "id,text,completed,description,list_name,due_date,tags,subtasks"
        )
        .order("created_at", { ascending: false });

      if (error) {
        reportError("Could not load tasks.", error);
        return;
      }

      setTasks(data);
      setSelectedTaskId(data[0]?.id ?? null);
      setStatus({ message: "" });
    }

    loadTasks();
  }, []);

  const visibleTasks = useMemo(() => {
    if (filter === "active") return tasks.filter((task) => !task.completed);
    if (filter === "completed") return tasks.filter((task) => task.completed);
    return tasks;
  }, [filter, tasks]);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId);
  const completedCount = tasks.filter((task) => task.completed).length;
  const progress =
    tasks.length === 0
      ? 0
      : Math.round((completedCount / tasks.length) * 100);

  async function addTask(event) {
    event.preventDefault();
    const text = taskText.trim();
    if (!text) return;

    const { data, error } = await supabase
      .from("tasks")
      .insert({ text })
      .select(
        "id,text,completed,description,list_name,due_date,tags,subtasks"
      )
      .single();

    if (error) {
      reportError("Could not add task.", error);
      return;
    }

    setTasks((currentTasks) => [data, ...currentTasks]);
    setSelectedTaskId(data.id);
    setTaskText("");
  }

  async function updateTask(taskId, updates) {
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId ? { ...task, ...updates } : task
      )
    );

    const { error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", taskId);

    if (error) {
      reportError("Could not update task.", error);
    }
  }

  async function toggleTask(task) {
    await updateTask(task.id, { completed: !task.completed });
  }

  async function deleteTask(task) {
    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", task.id);

    if (error) {
      reportError("Could not delete task.", error);
      return;
    }

    const remainingTasks = tasks.filter(
      (currentTask) => currentTask.id !== task.id
    );
    setTasks(remainingTasks);
    if (selectedTaskId === task.id) {
      setSelectedTaskId(remainingTasks[0]?.id ?? null);
    }
  }

  async function clearCompleted() {
    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("completed", true);

    if (error) {
      reportError("Could not clear completed tasks.", error);
      return;
    }

    const remainingTasks = tasks.filter((task) => !task.completed);
    setTasks(remainingTasks);
    if (selectedTask?.completed) {
      setSelectedTaskId(remainingTasks[0]?.id ?? null);
    }
  }

  function addTag(event) {
    event.preventDefault();
    const tag = tagText.trim();
    if (!tag || !selectedTask) return;

    updateTask(selectedTask.id, {
      tags: [...(selectedTask.tags || []), tag],
    });
    setTagText("");
  }

  function addSubtask(event) {
    event.preventDefault();
    const text = subtaskText.trim();
    if (!text || !selectedTask) return;

    updateTask(selectedTask.id, {
      subtasks: [
        ...(selectedTask.subtasks || []),
        { text, completed: false },
      ],
    });
    setSubtaskText("");
  }

  function toggleSubtask(index) {
    if (!selectedTask) return;
    const subtasks = selectedTask.subtasks || [];
    updateTask(selectedTask.id, {
      subtasks: subtasks.map((subtask, subtaskIndex) =>
        subtaskIndex === index
          ? { ...subtask, completed: !subtask.completed }
          : subtask
      ),
    });
  }

  const date = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-heading">
          <h2>Menu</h2>
          <button type="button" aria-label="Close menu">
            ☰
          </button>
        </div>

        <nav aria-label="Task views">
          <button
            className={`nav-item${filter === "all" ? " is-active" : ""}`}
            type="button"
            onClick={() => setFilter("all")}
          >
            <span>☀</span>
            <span>Today</span>
            <b>{tasks.length}</b>
          </button>
          <button
            className={`nav-item${filter === "active" ? " is-active" : ""}`}
            type="button"
            onClick={() => setFilter("active")}
          >
            <span>▱</span>
            <span>Active</span>
            <b>{tasks.length - completedCount}</b>
          </button>
          <button
            className={`nav-item${filter === "completed" ? " is-active" : ""}`}
            type="button"
            onClick={() => setFilter("completed")}
          >
            <span>✓</span>
            <span>Completed</span>
            <b>{completedCount}</b>
          </button>
        </nav>

        <div className="sidebar-section">
          <p>Lists</p>
          {PROJECTS.map((project) => (
            <button className="nav-item" type="button" key={project.name}>
              <i style={{ background: project.color }} />
              <span>{project.name}</span>
              <b>{project.count}</b>
            </button>
          ))}
          <button className="nav-item" type="button">
            <span>＋</span>
            <span>Add list</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <button type="button">⚙ Settings</button>
          <button type="button">↗ Sign out</button>
        </div>
      </aside>

      <main className="task-panel">
        <header className="panel-header">
          <div>
            <p>{date}</p>
            <h1>Today</h1>
          </div>
          <span className="task-count">{tasks.length}</span>
        </header>

        {status.message && (
          <div
            className={`status-banner${status.isError ? " is-error" : ""}`}
            role="status"
          >
            {status.message}
          </div>
        )}

        <form className="quick-add" onSubmit={addTask}>
          <span aria-hidden="true">＋</span>
          <input
            aria-label="Add a task"
            placeholder="Add New Task"
            maxLength="120"
            value={taskText}
            onChange={(event) => setTaskText(event.target.value)}
          />
        </form>

        <div className="progress-row">
          <span>{progress}% complete</span>
          <div>
            <i style={{ width: `${progress}%` }} />
          </div>
        </div>

        <section className="task-list" aria-live="polite">
          {visibleTasks.map((task) => (
            <article
              key={task.id}
              className={`task-row${task.completed ? " is-completed" : ""}${selectedTaskId === task.id ? " is-selected" : ""}`}
              onClick={() => setSelectedTaskId(task.id)}
            >
              <button
                className="task-check"
                type="button"
                aria-label={
                  task.completed
                    ? `Mark "${task.text}" active`
                    : `Mark "${task.text}" complete`
                }
                onClick={(event) => {
                  event.stopPropagation();
                  toggleTask(task);
                }}
              >
                <span>✓</span>
              </button>
              <div className="task-main">
                <strong>{task.text}</strong>
                <small>
                  {task.list_name || "Personal"} ·{" "}
                  {task.due_date
                    ? new Date(`${task.due_date}T00:00:00`).toLocaleDateString(
                        "en",
                        { month: "short", day: "numeric" }
                      )
                    : "Today"}
                </small>
              </div>
              <button
                className="delete-task"
                type="button"
                aria-label={`Delete "${task.text}"`}
                onClick={(event) => {
                  event.stopPropagation();
                  deleteTask(task);
                }}
              >
                ×
              </button>
            </article>
          ))}
        </section>

        {visibleTasks.length === 0 && (
          <div className="empty-state">
            <span>✓</span>
            <h2>No tasks here</h2>
            <p>Add a task above to get started.</p>
          </div>
        )}

        <button
          className="clear-button"
          type="button"
          disabled={completedCount === 0}
          onClick={clearCompleted}
        >
          Clear completed
        </button>
      </main>

      <aside className="details-panel">
        {selectedTask ? (
          <>
            <div className="details-heading">
              <p>Task</p>
              <button type="button" aria-label="Close task details">
                ×
              </button>
            </div>

            <input
              className="title-input"
              aria-label="Task title"
              value={selectedTask.text}
              onChange={(event) =>
                updateTask(selectedTask.id, { text: event.target.value })
              }
            />

            <textarea
              aria-label="Task description"
              placeholder="Add a description..."
              value={selectedTask.description || ""}
              onChange={(event) =>
                updateTask(selectedTask.id, {
                  description: event.target.value,
                })
              }
            />

            <div className="detail-field">
              <label htmlFor="task-list">List</label>
              <select
                id="task-list"
                value={selectedTask.list_name || "Personal"}
                onChange={(event) =>
                  updateTask(selectedTask.id, {
                    list_name: event.target.value,
                  })
                }
              >
                {PROJECTS.map((project) => (
                  <option key={project.name}>{project.name}</option>
                ))}
              </select>
            </div>

            <div className="detail-field">
              <label htmlFor="due-date">Due date</label>
              <input
                id="due-date"
                type="date"
                value={selectedTask.due_date || ""}
                onChange={(event) =>
                  updateTask(selectedTask.id, {
                    due_date: event.target.value || null,
                  })
                }
              />
            </div>

            <div className="detail-field">
              <label>Tags</label>
              <div className="tag-list">
                {(selectedTask.tags || []).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <form className="inline-add" onSubmit={addTag}>
                <input
                  aria-label="Add tag"
                  placeholder="+ Add Tag"
                  value={tagText}
                  onChange={(event) => setTagText(event.target.value)}
                />
              </form>
            </div>

            <div className="subtasks">
              <h3>Subtasks</h3>
              {(selectedTask.subtasks || []).map((subtask, index) => (
                <label key={`${subtask.text}-${index}`}>
                  <input
                    type="checkbox"
                    checked={subtask.completed}
                    onChange={() => toggleSubtask(index)}
                  />
                  <span className={subtask.completed ? "is-completed" : ""}>
                    {subtask.text}
                  </span>
                </label>
              ))}
              <form className="inline-add" onSubmit={addSubtask}>
                <input
                  aria-label="Add subtask"
                  placeholder="+ Add subtask"
                  value={subtaskText}
                  onChange={(event) => setSubtaskText(event.target.value)}
                />
              </form>
            </div>

            <button
              className="save-button"
              type="button"
              onClick={() => setStatus({ message: "Task saved." })}
            >
              Save changes
            </button>
          </>
        ) : (
          <div className="no-selection">
            <span>☷</span>
            <p>Select a task to view details.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

export default App;
