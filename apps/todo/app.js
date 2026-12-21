// タスク管理アプリ
// 方針: データ(tasks 配列)を唯一の正とし、変更したら save() と render() を呼ぶ。
//       画面から状態を読み取らないので、表示とデータがずれない。

const STORAGE_KEY = "portfolio-todo-v1";

// --- データ ---------------------------------------------------------------

let tasks = load();      // [{ id, title, done }]
let filter = "all";      // "all" | "active" | "done"

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    // 壊れたデータが入っていても起動できるようにする
    return [];
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function addTask(title) {
  // id は作成時刻。同じミリ秒に 2 件作られることは手入力ではないので十分
  tasks.push({ id: Date.now(), title: title, done: false });
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) task.done = !task.done;
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
}

function visibleTasks() {
  if (filter === "active") return tasks.filter(t => !t.done);
  if (filter === "done") return tasks.filter(t => t.done);
  return tasks;
}

// --- 画面 -----------------------------------------------------------------

const form = document.getElementById("add-form");
const input = document.getElementById("new-title");
const errorEl = document.getElementById("error");
const list = document.getElementById("list");
const countEl = document.getElementById("count");

function render() {
  list.innerHTML = "";

  const items = visibleTasks();
  if (items.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "タスクはありません";
    list.appendChild(li);
  }

  for (const task of items) {
    const li = document.createElement("li");
    if (task.done) li.classList.add("done");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.setAttribute("aria-label", "完了にする");
    checkbox.addEventListener("change", () => update(() => toggleTask(task.id)));

    // innerHTML ではなく textContent を使い、入力された HTML が実行されないようにする
    const span = document.createElement("span");
    span.textContent = task.title;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "削除";
    del.addEventListener("click", () => update(() => deleteTask(task.id)));

    li.append(checkbox, span, del);
    list.appendChild(li);
  }

  const remaining = tasks.filter(t => !t.done).length;
  countEl.textContent = `未完了 ${remaining} 件 / 全 ${tasks.length} 件`;
}

// データを変える処理を受け取り、保存と再描画までまとめて行う
function update(change) {
  change();
  save();
  render();
}

form.addEventListener("submit", event => {
  event.preventDefault();          // ページの再読み込みを止める
  const title = input.value.trim();
  if (title === "") {
    errorEl.textContent = "内容を入力してください";
    return;
  }
  errorEl.textContent = "";
  update(() => addTask(title));
  input.value = "";
  input.focus();
});

document.getElementById("filters").addEventListener("click", event => {
  const button = event.target.closest("button[data-filter]");
  if (!button) return;
  filter = button.dataset.filter;
  for (const b of document.querySelectorAll("#filters button")) {
    b.setAttribute("aria-pressed", String(b === button));
  }
  render();
});

document.getElementById("clear-done").addEventListener("click", () => {
  update(() => { tasks = tasks.filter(t => !t.done); });
});

render();
