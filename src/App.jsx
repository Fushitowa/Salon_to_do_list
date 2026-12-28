import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";

const DEFAULT_LISTS = [
  { name: "Personal", color: "#b7a6d8" },
  { name: "Work", color: "#f2c96c" },
  { name: "Appointments", color: "#72a9bd" },
];
const DETAIL_FIELDS = [
  "description",
  "list_name",
  "due_date",
  "tags",
  "subtasks",
];

function isMissingColumnError(error) {
  return (
    error?.code === "PGRST204" ||
    error?.message?.toLowerCase().includes("does not exist")
  );
}

function loadLocalDetails() {
  try {
    const details = JSON.parse(localStorage.getItem("salon-todo-details"));
    return details && typeof details === "object" ? details : {};
  } catch (error) {
    console.warn("Could not load local task details.", error);
    return {};
  }
}

function saveLocalDetails(details) {
  localStorage.setItem("salon-todo-details", JSON.stringify(details));
}

function mergeLocalDetails(tasks) {
  const localDetails = loadLocalDetails();
  return tasks.map((task) => ({
    description: "",
    list_name: "Personal",
    due_date: null,
    tags: [],
    subtasks: [],
    ...task,
    ...localDetails[task.id],
  }));
}

function App() {
  const [tasks, setTasks] = useState([]);
  const [taskText, setTaskText] = useState("");
  const [filter, setFilter] = useState("all");
  const [listFilter, setListFilter] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [status, setStatus] = useState({ message: "Loading tasks..." });
  const [tagText, setTagText] = useState("");
  const [subtaskText, setSubtaskText] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [compactRows, setCompactRows] = useState(false);
  const [isAddingList, setIsAddingList] = useState(false);
  const [newListText, setNewListText] = useState("");
  const [customLists, setCustomLists] = useState(() => {
    try {
      const savedLists = JSON.parse(localStorage.getItem("salon-todo-lists"));
      return Array.isArray(savedLists) ? savedLists : [];
    } catch {
      return [];
    }
  });
  const [schemaReady, setSchemaReady] = useState(true);

  function reportError(message, error) {
    console.error(message, error);
    setStatus({
      message: `${message} ${error.message || "Please try again."}`,
      isError: true,
    });
  }

  useEffect(() => {
    async function loadTasks() {
      let result = await supabase
        .from("tasks")
        .select(
          "id,text,completed,description,list_name,due_date,tags,subtasks"
        )
        .order("created_at", { ascending: false });

      if (isMissingColumnError(result.error)) {
        setSchemaReady(false);
        result = await supabase
          .from("tasks")
          .select("id,text,completed")
          .order("created_at", { ascending: false });
      }

      if (result.error) {
        reportError("Could not load tasks.", result.error);
        return;
      }

      const loadedTasks = mergeLocalDetails(result.data);
      setTasks(loadedTasks);
      setSelectedTaskId(loadedTasks[0]?.id ?? null);
      setStatus({ message: "" });
    }

    loadTasks();
  }, []);

  const visibleTasks = useMemo(() => {
    let result = tasks;
    if (listFilter) {
      result = result.filter((task) => task.list_name === listFilter);
    }
    if (filter === "active") {
      result = result.filter((task) => !task.completed);
    }
    if (filter === "completed") {
      result = result.filter((task) => task.completed);
    }
    return result;
  }, [filter, listFilter, tasks]);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId);
  const lists = [...DEFAULT_LISTS, ...customLists];
  const listCounts = Object.fromEntries(
    lists.map((list) => [
      list.name,
      tasks.filter((task) => task.list_name === list.name).length,
    ])
  );
  const completedCount = tasks.filter((task) => task.completed).length;
  const progress =
    tasks.length === 0
      ? 0
      : Math.round((completedCount / tasks.length) * 100);

  async function addTask(event) {
    event.preventDefault();
    const text = taskText.trim();
    if (!text) return;

    let result = await supabase
      .from("tasks")
      .insert({ text })
      .select(
        "id,text,completed,description,list_name,due_date,tags,subtasks"
      )
      .single();

    if (isMissingColumnError(result.error)) {
      setSchemaReady(false);
      result = await supabase
        .from("tasks")
        .insert({ text })
        .select("id,text,completed")
        .single();
    }

    if (result.error) {
      reportError("Could not add task.", result.error);
      return;
    }

    const [newTask] = mergeLocalDetails([result.data]);
    setTasks((currentTasks) => [newTask, ...currentTasks]);
    setSelectedTaskId(newTask.id);
    setTaskText("");
  }

  async function updateTask(taskId, updates) {
    const previousTasks = tasks;
    const hasDetailUpdate = Object.keys(updates).some((key) =>
      DETAIL_FIELDS.includes(key)
    );

    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId ? { ...task, ...updates } : task
      )
    );

    if (!schemaReady && hasDetailUpdate) {
      const localDetails = loadLocalDetails();
      saveLocalDetails({
        ...localDetails,
        [taskId]: {
          ...localDetails[taskId],
          ...updates,
        },
      });
      return;
    }

    const { error } = await supabase
      .from("tasks")
      .update(updates)
      .eq("id", taskId);

    if (error) {
      if (isMissingColumnError(error) && hasDetailUpdate) {
        setSchemaReady(false);
        const localDetails = loadLocalDetails();
        saveLocalDetails({
          ...localDetails,
          [taskId]: {
            ...localDetails[taskId],
            ...updates,
          },
        });
        return;
      }
      reportError("Could not update task.", error);
      setTasks(previousTasks);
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

  function selectView(nextFilter) {
    setFilter(nextFilter);
    setListFilter(null);
  }

  function selectList(listName) {
    setListFilter(listName);
    setFilter("all");
  }

  function addList(event) {
    event.preventDefault();
    const name = newListText.trim();
    if (!name || lists.some((list) => list.name === name)) return;

    const updatedLists = [...customLists, { name, color: "#91b998" }];
    setCustomLists(updatedLists);
    localStorage.setItem("salon-todo-lists", JSON.stringify(updatedLists));
    setNewListText("");
    setIsAddingList(false);
    selectList(name);
  }

  const date = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <div
      className={`dashboard${sidebarCollapsed ? " sidebar-collapsed" : ""}${compactRows ? " compact-rows" : ""}`}
    >
      <aside className="sidebar">
        <div className="sidebar-heading">
          <h2>Menu</h2>
          <button
            type="button"
            aria-label={sidebarCollapsed ? "Open menu" : "Close menu"}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? "›" : "☰"}
          </button>
        </div>

        <nav aria-label="Task views">
          <button
            className={`nav-item${filter === "all" && !listFilter ? " is-active" : ""}`}
            type="button"
            onClick={() => selectView("all")}
          >
            <span>☀</span>
            <span>Today</span>
            <b>{tasks.length}</b>
          </button>
          <button
            className={`nav-item${filter === "active" ? " is-active" : ""}`}
            type="button"
            onClick={() => selectView("active")}
          >
            <span>▱</span>
            <span>Active</span>
            <b>{tasks.length - completedCount}</b>
          </button>
          <button
            className={`nav-item${filter === "completed" ? " is-active" : ""}`}
            type="button"
            onClick={() => selectView("completed")}
          >
            <span>✓</span>
            <span>Completed</span>
            <b>{completedCount}</b>
          </button>
        </nav>

        <div className="sidebar-section">
          <p>Lists</p>
          {lists.map((project) => (
            <button
              className={`nav-item${listFilter === project.name ? " is-active" : ""}`}
              type="button"
              key={project.name}
              onClick={() => selectList(project.name)}
            >
              <i style={{ background: project.color }} />
              <span>{project.name}</span>
              <b>{listCounts[project.name] || 0}</b>
            </button>
          ))}
          <button
            className="nav-item"
            type="button"
            onClick={() => setIsAddingList(true)}
          >
            <span>＋</span>
            <span>Add list</span>
          </button>
          {isAddingList && (
            <form className="new-list-form" onSubmit={addList}>
              <input
                autoFocus
                aria-label="New list name"
                placeholder="List name"
                value={newListText}
                onChange={(event) => setNewListText(event.target.value)}
              />
            </form>
          )}
        </div>

        <div className="sidebar-footer">
          <button type="button" onClick={() => setShowSettings((show) => !show)}>
            ⚙ <span>Settings</span>
          </button>
          {showSettings && (
            <label className="setting-row">
              <input
                type="checkbox"
                checked={compactRows}
                onChange={(event) => setCompactRows(event.target.checked)}
              />
              <span>Compact task rows</span>
            </label>
          )}
        </div>
      </aside>

      <main className="task-panel">
        <header className="panel-header">
          <div>
            <p>{date}</p>
            <h1>{listFilter || "Today"}</h1>
          </div>
          <span className="task-count">{visibleTasks.length}</span>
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
              <button
                type="button"
                aria-label="Close task details"
                onClick={() => setSelectedTaskId(null)}
              >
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
                {lists.map((project) => (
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
