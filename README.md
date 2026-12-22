# Rose — Advanced To-Do List
HTML, CSS and vanilla JavaScript task planner.

## Run in VS Code
1. Extract the ZIP file.
2. Open the rose-task folder in Visual Studio Code.
3. Install the Live Server extension if needed.
4. Right-click index.html and choose Open with Live Server.
5. Click Add task and enter a task name. Optionally add a description, choose a category, set priority and due date.

You can also open index.html directly; Live Server is recommended for reliable Local Storage behavior. No API key, database, backend, npm package or internet connection is required to use the app locally.

## Source files
- index.html — task dashboard, navigation, task form, confirmation and keyboard shortcut popups.
- style.css — responsive Blackberry (#2A0C1B), Carousel Pink (#FFE0EB), Perfect Rose (#BE2C55) theme.
- script.js — CRUD, validation, filtering, search, sorting, task status, progress, local storage, notifications and loading states.

## Features
- Create, read, update, delete and complete/reopen tasks.
- Persist tasks in browser Local Storage.
- Categories: Personal, Work and Study.
- Priority levels: Low, Medium and High.
- Optional due date and description.
- Today's, upcoming and overdue views show unfinished tasks; Completed shows finished tasks.
- Search by name, description, category or priority; filter by status; sort by creation, due date, priority or name.
- Completion statistics, progress ring and progress bar.
- Task creation/edit popups, deletion confirmation, clear completed, animated toasts and button loading states.
- Responsive navigation and keyboard shortcuts (N = new task, / = search, 1 = all, 2 = today, 3 = completed, Esc = close).
- Empty states and task input validation.

Tasks are stored only on the current browser and origin; they are not synced to a server or across devices. Clearing site data removes saved tasks. If storage is blocked, the UI indicates session-only operation.
