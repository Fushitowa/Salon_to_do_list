const SUPABASE_URL = "https://ohhmkcyuzoqvprkksfuv.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Gv0sPhtnFR4rhw5YfjinMQ_JBR9qSCj";

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const emptyState = document.querySelector("#empty-state");
const emptyMessage = document.querySelector("#empty-message");
const clearCompletedButton = document.querySelector("#clear-completed");
const progressLabel = document.querySelector("#progress-label");
const progressPercent = document.querySelector("#progress-percent");
const progressFill = document.query.querySelector("#progress-fill");
const datePill = document.querySelector("#date-pill");
const filterButtons = [...document.querySelectorAll(".filter")];
const statusBanner = document.querySelector("#status-banner");

const supabase = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

let tasks = [];
let currentFilter = "all";

function showStatus(message, isError = false) {
  statusBanner.textContent = message;
  statusBanner.classList.toggle("is-error", isError);
  statusBanner.classList.toggle("is-hidden", !message);
}

function reportError(message, error) {
  console.error(message, error);
  showStatus(`${message} ${error.message || "Please try again."}`, true);
}

async function loadTasks() {
  showStatus("Loading tasks...");

  const { data, error } = await supabase
    .from("tasks")
    .select("id,text,completed")
    .order("created_at", { ascending: false });

  if (error) {
    reportError("Could not load tasks.", error);
    return;
  }

  tasks = data;
  showStatus("");
  render();
}

function visibleTasks() {
  if (currentFilter === "active") {
    return tasks.filter((task) => !task.completed);
  }

  if (currentFilter === "completed") {
    return tasks.filter((task) => task.completed);
  }

  return tasks;
}

function render() {
  const visible = visibleTasks();
  taskList.replaceChildren(...visible.map(createTaskElement));

  const completedCount = tasks.filter((task) => task.completed).length;
  const totalCount = tasks.length;
  const percentage = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  progressLabel.textContent = `${completedCount} of ${totalCount} ${
    totalCount === 1 ? "task" : "tasks"
  } complete`;
  progressPercent.textContent = `${percentage}%`;
  progressFill.style.width = `${percentage}%`;
  clearCompletedButton.disabled = completedCount === 0;

  const isEmpty = visible.length === 0;
  emptyState.classList.toggle("is-hidden", !isEmpty);

  if (isEmpty) {
    emptyMessage.textContent =
      currentFilter === "all"
        ? "Add a task above to get started."
        : `No ${currentFilter} tasks right now.`;
  }
}

function createTaskElement(task) {
  const item = document.createElement("article");
  item.className = `task${task.completed ? " is-completed" : ""}`;
  item.dataset.id = task.id;

  const checkButton = document.createElement("button");
  checkButton.className = "task-check";
  checkButton.type = "button";
  checkButton.setAttribute(
    "aria-label",
    task.completed ? `Mark "${task.text}" active` : `Mark "${task.text}" complete`
  );
  checkButton.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8.2 2.8 2.7 6.2-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const text = document.createElement("span");
  text.className = "task-text";
  text.textContent = task.text;

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-task";
  deleteButton.type = "button";
  deleteButton.setAttribute("aria-label", `Delete "${task.text}"`);
  deleteButton.textContent = "×";

  item.append(checkButton, text, deleteButton);
  return item;
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();

  if (!text) {
    taskInput.focus();
    return;
  }

  const { data, error } = await supabase
    .from("tasks")
    .insert({ text })
    .select("id,text,completed")
    .single();

  if (error) {
    reportError("Could not add task.", error);
    return;
  }

  tasks.unshift(data);
  taskInput.value = "";
  taskInput.focus();
  render();
});

taskList.addEventListener("click", async (event) => {
  const item = event.target.closest(".task");
  if (!item) return;

  const task = tasks.find((candidate) => candidate.id === item.dataset.id);
  if (!task) return;

  const isCheck = event.target.closest(".task-check");
  const isDelete = event.target.closest(".delete-task");
  if (!isCheck && !isDelete) {
    return;
  }

  let error;

  if (isCheck) {
    const completed = !task.completed;
    const result = await supabase
      .from("tasks")
      .update({ completed })
      .eq("id", task.id);
    error = result.error;
    if (!error) task.completed = completed;
  } else {
    const result = await supabase.from("tasks").delete().eq("id", task.id);
    error = result.error;
    if (!error) tasks = tasks.filter((candidate) => candidate.id !== task.id);
  }

  if (error) {
    reportError(isCheck ? "Could not update task." : "Could not delete task.", error);
    return;
  }

  render();
});

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    filterButtons.forEach((filterButton) => {
      filterButton.classList.toggle("is-active", filterButton === button);
    });
    render();
  });
});

clearCompletedButton.addEventListener("click", async () => {
  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("completed", true);

  if (error) {
    reportError("Could not clear completed tasks.", error);
    return;
  }

  tasks = tasks.filter((task) => !task.completed);
  render();
});

datePill.textContent = new Intl.DateTimeFormat("en", {
  weekday: "short",
  month: "short",
  day: "numeric",
}).format(new Date());

loadTasks();
