(() => {
  const STORAGE_KEY = "groupProjectHelper_v1";
  const DEFAULT_ROLES = [
    "자료조사",
    "PPT 제작",
    "발표",
    "보고서 작성",
    "일정 관리",
  ];

  function createInitialState() {
    return {
      projectName: "",
      dueDate: "",
      members: [],
      roles: [...DEFAULT_ROLES],
      assignments: {}, // { [memberName]: string[] }
      todos: [], // { id, member, title, dueDate, completed }
      meetings: [], // { id, date, attendees, decisions, nextTasks }
      activeTab: "setup",
    };
  }

  let state = loadState();
  let isDrawing = false;
  let toastTimer = null;

  // DOM 참조
  const el = {
    headerProjectName: document.getElementById("header-project-name"),
    headerDueText: document.getElementById("header-due-text"),
    ddayBox: document.getElementById("dday-box"),
    ddayValue: document.getElementById("dday-value"),
    btnCopyShare: document.getElementById("btn-copy-share"),
    btnResetAll: document.getElementById("btn-reset-all"),

    tabButtons: Array.from(document.querySelectorAll(".tab-btn")),
    panels: {
      setup: document.getElementById("panel-setup"),
      roles: document.getElementById("panel-roles"),
      todos: document.getElementById("panel-todos"),
      meetings: document.getElementById("panel-meetings"),
    },

    // 조 설정
    inputProjectName: document.getElementById("input-project-name"),
    inputDueDate: document.getElementById("input-due-date"),
    formAddMember: document.getElementById("form-add-member"),
    inputMemberName: document.getElementById("input-member-name"),
    memberList: document.getElementById("member-list"),
    memberEmpty: document.getElementById("member-empty"),
    memberCountPill: document.getElementById("member-count-pill"),

    // 역할 뽑기
    formAddRole: document.getElementById("form-add-role"),
    inputRoleName: document.getElementById("input-role-name"),
    roleList: document.getElementById("role-list"),
    roleCountPill: document.getElementById("role-count-pill"),
    btnDrawRoles: document.getElementById("btn-draw-roles"),
    btnRedrawRoles: document.getElementById("btn-redraw-roles"),
    rouletteStage: document.getElementById("roulette-stage"),
    rouletteMember: document.getElementById("roulette-member"),
    rouletteRole: document.getElementById("roulette-role"),
    assignmentResults: document.getElementById("assignment-results"),
    assignmentEmpty: document.getElementById("assignment-empty"),

    // 할 일
    formAddTodo: document.getElementById("form-add-todo"),
    selectTodoMember: document.getElementById("select-todo-member"),
    inputTodoTitle: document.getElementById("input-todo-title"),
    inputTodoDue: document.getElementById("input-todo-due"),
    overallProgressText: document.getElementById("overall-progress-text"),
    overallProgressBar: document.getElementById("overall-progress-bar"),
    memberProgressList: document.getElementById("member-progress-list"),
    todoList: document.getElementById("todo-list"),
    todoEmpty: document.getElementById("todo-empty"),
    todoCountPill: document.getElementById("todo-count-pill"),

    // 회의록
    formAddMeeting: document.getElementById("form-add-meeting"),
    inputMeetingDate: document.getElementById("input-meeting-date"),
    meetingAttendeesBox: document.getElementById("meeting-attendees-box"),
    inputMeetingDecisions: document.getElementById("input-meeting-decisions"),
    inputMeetingNext: document.getElementById("input-meeting-next"),
    meetingList: document.getElementById("meeting-list"),
    meetingEmpty: document.getElementById("meeting-empty"),
    meetingCountPill: document.getElementById("meeting-count-pill"),

    // 토스트 & 모달
    toast: document.getElementById("toast"),
    confirmModal: document.getElementById("confirm-modal"),
    btnConfirmCancel: document.getElementById("btn-confirm-cancel"),
    btnConfirmOk: document.getElementById("btn-confirm-ok"),
  };

  // 날짜 유틸 (로컬 기준 YYYY-MM-DD 비교)
  function getTodayLocal() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function getTodayString() {
    const t = getTodayLocal();
    const y = t.getFullYear();
    const m = String(t.getMonth() + 1).padStart(2, "0");
    const d = String(t.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseLocalDate(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function computeDday(dateStr) {
    const target = parseLocalDate(dateStr);
    if (!target) return null;
    const today = getTodayLocal();
    const diffDays = Math.round((target - today) / 86400000);
    if (diffDays > 0) return { label: `D-${diffDays}`, diffDays };
    if (diffDays === 0) return { label: "D-DAY", diffDays: 0 };
    return { label: `D+${Math.abs(diffDays)}`, diffDays };
  }

  function formatKoreanDate(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[0]}.${parts[1]}.${parts[2]}`;
  }

  // 저장소
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        members: Array.isArray(parsed.members) ? parsed.members : [],
        roles:
          Array.isArray(parsed.roles) && parsed.roles.length > 0
            ? parsed.roles
            : [...DEFAULT_ROLES],
        assignments:
          parsed.assignments && typeof parsed.assignments === "object"
            ? parsed.assignments
            : {},
        todos: Array.isArray(parsed.todos) ? parsed.todos : [],
        meetings: Array.isArray(parsed.meetings) ? parsed.meetings : [],
      };
    } catch {
      return createInitialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("브라우저 저장 공간에 저장하지 못했습니다.");
    }
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2400);
  }

  function createId() {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function shuffleArray(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 탭 전환
  function switchTab(tabName) {
    if (!el.panels[tabName]) return;
    state.activeTab = tabName;
    saveState();

    el.tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    Object.entries(el.panels).forEach(([key, panel]) => {
      const active = key === tabName;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  }

  // 렌더링: 상단 헤더 & D-day
  function renderHeader() {
    const name = state.projectName.trim();
    el.headerProjectName.textContent = name || "과제 이름을 설정해 주세요";

    const dday = computeDday(state.dueDate);
    el.ddayBox.classList.remove("dday-urgent", "dday-overdue");

    if (!dday) {
      el.ddayValue.textContent = "D-?";
      el.headerDueText.textContent = "마감일을 입력하면 D-day가 표시됩니다";
      return;
    }

    el.ddayValue.textContent = dday.label;
    el.headerDueText.textContent = `마감일: ${formatKoreanDate(state.dueDate)}`;

    if (dday.diffDays < 0) {
      el.ddayBox.classList.add("dday-overdue");
    } else if (dday.diffDays <= 3) {
      el.ddayBox.classList.add("dday-urgent");
    }
  }

  // 렌더링: 조 설정
  function renderSetup() {
    el.inputProjectName.value = state.projectName;
    el.inputDueDate.value = state.dueDate;
    el.memberCountPill.textContent = `${state.members.length}명`;
    el.memberEmpty.hidden = state.members.length > 0;

    el.memberList.innerHTML = "";
    state.members.forEach((member) => {
      const li = document.createElement("li");
      li.className = "chip";

      const span = document.createElement("span");
      span.textContent = member;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chip-delete";
      delBtn.title = `${member} 삭제`;
      delBtn.setAttribute("aria-label", `${member} 삭제`);
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => removeMember(member));

      li.append(span, delBtn);
      el.memberList.appendChild(li);
    });
  }

  // 렌더링: 역할 목록 & 배정 결과
  function renderRoles() {
    el.roleCountPill.textContent = `${state.roles.length}개`;
    el.roleList.innerHTML = "";

    state.roles.forEach((role) => {
      const li = document.createElement("li");
      li.className = "chip";

      const span = document.createElement("span");
      span.textContent = role;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "chip-delete";
      delBtn.title = `${role} 삭제`;
      delBtn.setAttribute("aria-label", `${role} 삭제`);
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => removeRole(role));

      li.append(span, delBtn);
      el.roleList.appendChild(li);
    });

    const assignedEntries = state.members
      .filter((m) => Array.isArray(state.assignments[m]) && state.assignments[m].length > 0)
      .map((m) => [m, state.assignments[m]]);

    const hasResult = assignedEntries.length > 0;
    el.btnRedrawRoles.hidden = !hasResult;
    el.assignmentEmpty.hidden = hasResult || isDrawing;
    el.assignmentResults.innerHTML = "";

    assignedEntries.forEach(([member, roles]) => {
      const card = document.createElement("div");
      card.className = "assignment-card";

      const title = document.createElement("div");
      title.className = "assignment-member";
      title.textContent = member;

      const tags = document.createElement("div");
      tags.className = "assignment-tags";
      roles.forEach((r) => {
        const tag = document.createElement("span");
        tag.className = "role-tag";
        tag.textContent = r;
        tags.appendChild(tag);
      });

      card.append(title, tags);
      el.assignmentResults.appendChild(card);
    });
  }

  // 렌더링: 할 일 & 진행률
  function isTodoOverdue(todo) {
    if (todo.completed || !todo.dueDate) return false;
    const due = parseLocalDate(todo.dueDate);
    if (!due) return false;
    return due < getTodayLocal();
  }

  function renderTodos() {
    // 담당 조원 드롭다운 동기화
    const prevSelected = el.selectTodoMember.value;
    el.selectTodoMember.innerHTML = "";

    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent =
      state.members.length > 0 ? "조원 선택" : "조 설정에서 조원을 먼저 추가하세요";
    el.selectTodoMember.appendChild(defaultOpt);

    state.members.forEach((member) => {
      const opt = document.createElement("option");
      opt.value = member;
      opt.textContent = member;
      el.selectTodoMember.appendChild(opt);
    });

    if (state.members.includes(prevSelected)) {
      el.selectTodoMember.value = prevSelected;
    }

    // 전체 진행률
    const total = state.todos.length;
    const done = state.todos.filter((t) => t.completed).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    el.overallProgressText.textContent = `${done} / ${total} (${pct}%)`;
    el.overallProgressBar.style.width = `${pct}%`;
    el.overallProgressBar.classList.toggle("done", total > 0 && done === total);

    // 조원별 진행률
    const memberNames = [...state.members];
    state.todos.forEach((t) => {
      if (t.member && !memberNames.includes(t.member)) {
        memberNames.push(t.member);
      }
    });

    el.memberProgressList.innerHTML = "";
    memberNames.forEach((member) => {
      const mine = state.todos.filter((t) => t.member === member);
      const myDone = mine.filter((t) => t.completed).length;
      const myTotal = mine.length;
      const myPct = myTotal > 0 ? Math.round((myDone / myTotal) * 100) : 0;

      const box = document.createElement("div");
      box.className = "member-progress-item";

      const row = document.createElement("div");
      row.className = "progress-label-row";

      const nameSpan = document.createElement("span");
      nameSpan.style.fontWeight = "700";
      nameSpan.textContent = member;

      const statSpan = document.createElement("span");
      statSpan.textContent = `${myDone}/${myTotal} (${myPct}%)`;

      row.append(nameSpan, statSpan);

      const track = document.createElement("div");
      track.className = "progress-track";

      const fill = document.createElement("div");
      fill.className = "progress-fill" + (myTotal > 0 && myDone === myTotal ? " done" : "");
      fill.style.width = `${myPct}%`;

      track.appendChild(fill);
      box.append(row, track);
      el.memberProgressList.appendChild(box);
    });

    // 할 일 목록
    el.todoCountPill.textContent = `${total}건`;
    el.todoEmpty.hidden = total > 0;
    el.todoList.innerHTML = "";

    state.todos.forEach((todo) => {
      const overdue = isTodoOverdue(todo);
      const li = document.createElement("li");
      li.className =
        "todo-item" +
        (todo.completed ? " completed" : "") +
        (overdue ? " overdue" : "");

      const left = document.createElement("div");
      left.className = "todo-left";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "todo-checkbox";
      checkbox.checked = Boolean(todo.completed);
      checkbox.setAttribute("aria-label", `${todo.title} 완료 여부`);
      checkbox.addEventListener("change", () => toggleTodo(todo.id));

      const content = document.createElement("div");
      content.className = "todo-content";

      const title = document.createElement("div");
      title.className = "todo-title";
      title.textContent = todo.title;

      const meta = document.createElement("div");
      meta.className = "todo-meta";

      const memberBadge = document.createElement("span");
      memberBadge.className = "todo-member-badge";
      memberBadge.textContent = todo.member;
      meta.appendChild(memberBadge);

      if (todo.dueDate) {
        const dueSpan = document.createElement("span");
        dueSpan.className = "todo-due";
        dueSpan.textContent = `마감: ${formatKoreanDate(todo.dueDate)}`;
        meta.appendChild(dueSpan);
      }

      if (overdue) {
        const overdueBadge = document.createElement("span");
        overdueBadge.className = "overdue-badge";
        overdueBadge.textContent = "마감 지남";
        meta.appendChild(overdueBadge);
      }

      content.append(title, meta);
      left.append(checkbox, content);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-outline btn-sm";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", () => deleteTodo(todo.id));

      li.append(left, delBtn);
      el.todoList.appendChild(li);
    });
  }

  // 렌더링: 회의록
  function renderMeetings() {
    if (!el.inputMeetingDate.value) {
      el.inputMeetingDate.value = getTodayString();
    }

    // 참석자 체크박스
    const prevChecked = new Set(
      Array.from(el.meetingAttendeesBox.querySelectorAll("input:checked")).map(
        (cb) => cb.value
      )
    );
    el.meetingAttendeesBox.innerHTML = "";

    if (state.members.length === 0) {
      const hint = document.createElement("span");
      hint.className = "empty-hint";
      hint.textContent = "조 설정 탭에서 조원을 추가하면 참석자를 선택할 수 있습니다.";
      el.meetingAttendeesBox.appendChild(hint);
    } else {
      state.members.forEach((member) => {
        const label = document.createElement("label");
        label.className = "attendee-option";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = member;
        cb.checked = prevChecked.has(member);

        const text = document.createElement("span");
        text.textContent = member;

        label.append(cb, text);
        el.meetingAttendeesBox.appendChild(label);
      });
    }

    // 회의록 목록 (최신순)
    el.meetingCountPill.textContent = `${state.meetings.length}건`;
    el.meetingEmpty.hidden = state.meetings.length > 0;
    el.meetingList.innerHTML = "";

    state.meetings.forEach((meeting) => {
      const card = document.createElement("article");
      card.className = "meeting-card";

      const head = document.createElement("div");
      head.className = "meeting-card-head";

      const dateEl = document.createElement("span");
      dateEl.className = "meeting-date";
      dateEl.textContent = formatKoreanDate(meeting.date);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-outline btn-sm";
      delBtn.textContent = "삭제";
      delBtn.addEventListener("click", () => deleteMeeting(meeting.id));

      head.append(dateEl, delBtn);

      const attendeesEl = document.createElement("div");
      attendeesEl.className = "meeting-attendees";
      attendeesEl.textContent =
        meeting.attendees && meeting.attendees.length > 0
          ? `참석자: ${meeting.attendees.join(", ")}`
          : "참석자: 선택 없음";

      const decEl = document.createElement("div");
      decEl.className = "meeting-section";
      const decLabel = document.createElement("strong");
      decLabel.textContent = "결정 사항";
      const decBody = document.createElement("span");
      decBody.textContent = meeting.decisions;
      decEl.append(decLabel, decBody);

      card.append(head, attendeesEl, decEl);

      if (meeting.nextTasks && meeting.nextTasks.trim()) {
        const nextEl = document.createElement("div");
        nextEl.className = "meeting-section";
        const nextLabel = document.createElement("strong");
        nextLabel.textContent = "다음까지 할 일";
        const nextBody = document.createElement("span");
        nextBody.textContent = meeting.nextTasks;
        nextEl.append(nextLabel, nextBody);
        card.appendChild(nextEl);
      }

      el.meetingList.appendChild(card);
    });
  }

  function renderAll() {
    renderHeader();
    renderSetup();
    renderRoles();
    renderTodos();
    renderMeetings();
  }

  // 액션: 조 설정
  function addMember(name) {
    const trimmed = name.trim();
    if (!trimmed) {
      showToast("조원 이름을 입력해 주세요.");
      return;
    }
    if (state.members.includes(trimmed)) {
      showToast("이미 등록된 조원입니다.");
      return;
    }
    state.members.push(trimmed);
    saveState();
    renderSetup();
    renderRoles();
    renderTodos();
    renderMeetings();
  }

  function removeMember(name) {
    state.members = state.members.filter((m) => m !== name);
    delete state.assignments[name];
    saveState();
    renderSetup();
    renderRoles();
    renderTodos();
    renderMeetings();
  }

  // 액션: 역할 관리 & 랜덤 뽑기
  function addRole(roleName) {
    const trimmed = roleName.trim();
    if (!trimmed) {
      showToast("역할 이름을 입력해 주세요.");
      return;
    }
    if (state.roles.includes(trimmed)) {
      showToast("이미 있는 역할입니다.");
      return;
    }
    state.roles.push(trimmed);
    saveState();
    renderRoles();
  }

  function removeRole(roleName) {
    if (state.roles.length <= 1) {
      showToast("역할은 최소 1개 이상 있어야 합니다.");
      return;
    }
    state.roles = state.roles.filter((r) => r !== roleName);
    // 기존 배정 결과에서도 삭제된 역할 정리
    Object.keys(state.assignments).forEach((member) => {
      state.assignments[member] = state.assignments[member].filter(
        (r) => r !== roleName
      );
    });
    saveState();
    renderRoles();
  }

  function computeFairAssignments(members, roles) {
    const shuffledMembers = shuffleArray(members);
    const shuffledRoles = shuffleArray(roles);
    const result = {};
    members.forEach((m) => {
      result[m] = [];
    });

    if (shuffledRoles.length >= shuffledMembers.length) {
      // 역할이 조원 이상이면 모든 역할을 라운드 로빈으로 고르게 배정 (모두 최소 1개)
      shuffledRoles.forEach((role, idx) => {
        const target = shuffledMembers[idx % shuffledMembers.length];
        result[target].push(role);
      });
    } else {
      // 역할보다 조원이 많으면 모든 역할을 먼저 배정하고 남은 조원에게도 최소 1개 배정
      shuffledMembers.forEach((member, idx) => {
        result[member].push(shuffledRoles[idx % shuffledRoles.length]);
      });
    }

    return result;
  }

  function drawRolesWithRoulette() {
    if (isDrawing) return;
    if (state.members.length === 0) {
      showToast("먼저 '조 설정' 탭에서 조원을 추가해 주세요.");
      return;
    }
    if (state.roles.length === 0) {
      showToast("배정할 역할을 1개 이상 추가해 주세요.");
      return;
    }

    isDrawing = true;
    el.btnDrawRoles.disabled = true;
    el.btnRedrawRoles.disabled = true;
    el.assignmentEmpty.hidden = true;
    el.assignmentResults.innerHTML = "";
    el.rouletteStage.hidden = false;

    const totalTicks = 16;
    let tick = 0;

    function step() {
      const randMember =
        state.members[Math.floor(Math.random() * state.members.length)];
      const randRole =
        state.roles[Math.floor(Math.random() * state.roles.length)];
      el.rouletteMember.textContent = randMember;
      el.rouletteRole.textContent = randRole;

      tick += 1;
      if (tick < totalTicks) {
        const delay = 55 + tick * 6;
        setTimeout(step, delay);
      } else {
        state.assignments = computeFairAssignments(state.members, state.roles);
        isDrawing = false;
        el.rouletteStage.hidden = true;
        el.btnDrawRoles.disabled = false;
        el.btnRedrawRoles.disabled = false;
        saveState();
        renderRoles();
        showToast("역할 배정이 완료되었습니다!");
      }
    }

    step();
  }

  // 액션: 할 일
  function addTodo(member, title, dueDate) {
    if (!member) {
      showToast("담당 조원을 선택해 주세요.");
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast("할 일 내용을 입력해 주세요.");
      return;
    }

    state.todos.unshift({
      id: createId(),
      member,
      title: cleanTitle,
      dueDate: dueDate || "",
      completed: false,
    });
    saveState();
    renderTodos();
  }

  function toggleTodo(id) {
    const target = state.todos.find((t) => t.id === id);
    if (!target) return;
    target.completed = !target.completed;
    saveState();
    renderTodos();
  }

  function deleteTodo(id) {
    state.todos = state.todos.filter((t) => t.id !== id);
    saveState();
    renderTodos();
  }

  // 액션: 회의록
  function addMeeting(date, attendees, decisions, nextTasks) {
    const cleanDecisions = decisions.trim();
    if (!cleanDecisions) {
      showToast("결정 사항을 입력해 주세요.");
      return;
    }

    state.meetings.unshift({
      id: createId(),
      date: date || getTodayString(),
      attendees,
      decisions: cleanDecisions,
      nextTasks: nextTasks.trim(),
    });
    saveState();
    renderMeetings();
    showToast("회의록이 저장되었습니다.");
  }

  function deleteMeeting(id) {
    state.meetings = state.meetings.filter((m) => m.id !== id);
    saveState();
    renderMeetings();
  }

  // 액션: 카톡 공유용 텍스트 생성 & 복사
  function buildShareText() {
    const project = state.projectName.trim() || "조별 과제";
    const dday = computeDday(state.dueDate);
    const ddayText = dday ? `${dday.label} (${formatKoreanDate(state.dueDate)})` : "마감일 미정";

    const lines = [`[${project}] 현황 공유`, `마감: ${ddayText}`, ""];

    // 역할 배정
    const assignedMembers = state.members.filter(
      (m) => Array.isArray(state.assignments[m]) && state.assignments[m].length > 0
    );
    lines.push("● 역할 배정");
    if (assignedMembers.length > 0) {
      assignedMembers.forEach((m) => {
        lines.push(`- ${m}: ${state.assignments[m].join(", ")}`);
      });
    } else if (state.members.length > 0) {
      lines.push(`- 아직 역할 뽑기 전 (조원: ${state.members.join(", ")})`);
    } else {
      lines.push("- 미정");
    }

    lines.push("");

    // 할 일 진행 상황
    const total = state.todos.length;
    const done = state.todos.filter((t) => t.completed).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    lines.push(`● 할 일 진행률: ${done}/${total} (${pct}%)`);

    if (total > 0) {
      const memberList = [...state.members];
      state.todos.forEach((t) => {
        if (t.member && !memberList.includes(t.member)) memberList.push(t.member);
      });
      memberList.forEach((m) => {
        const mine = state.todos.filter((t) => t.member === m);
        if (mine.length > 0) {
          const myDone = mine.filter((t) => t.completed).length;
          lines.push(`- ${m}: ${myDone}/${mine.length} 완료`);
        }
      });

      const remaining = state.todos.filter((t) => !t.completed).slice(0, 5);
      if (remaining.length > 0) {
        lines.push("");
        lines.push("● 남은 할 일");
        remaining.forEach((t) => {
          const due = t.dueDate ? ` (~${t.dueDate.slice(5)})` : "";
          const overdueTag = isTodoOverdue(t) ? " [마감지남]" : "";
          lines.push(`- [${t.member}] ${t.title}${due}${overdueTag}`);
        });
      }
    }

    return lines.join("\n");
  }

  async function copyShareText() {
    const text = buildShareText();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast("카톡 공유용 텍스트를 복사했습니다!");
        return;
      }
    } catch {
      // fallback 사용
    }

    const temp = document.createElement("textarea");
    temp.value = text;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.left = "-9999px";
    document.body.appendChild(temp);
    temp.select();
    try {
      document.execCommand("copy");
      showToast("카톡 공유용 텍스트를 복사했습니다!");
    } catch {
      showToast("복사에 실패했습니다. 브라우저 권한을 확인해 주세요.");
    } finally {
      document.body.removeChild(temp);
    }
  }

  // 액션: 전체 초기화 확인 창
  function openResetModal() {
    el.confirmModal.hidden = false;
    el.btnConfirmCancel.focus();
  }

  function closeResetModal() {
    el.confirmModal.hidden = true;
  }

  function resetAllData() {
    localStorage.removeItem(STORAGE_KEY);
    state = createInitialState();
    saveState();
    closeResetModal();
    switchTab("setup");
    el.inputMeetingDate.value = getTodayString();
    renderAll();
    showToast("모든 데이터가 초기화되었습니다.");
  }

  // 이벤트 바인딩
  el.tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.inputProjectName.addEventListener("input", (e) => {
    state.projectName = e.target.value;
    saveState();
    renderHeader();
  });

  el.inputDueDate.addEventListener("change", (e) => {
    state.dueDate = e.target.value;
    saveState();
    renderHeader();
  });

  el.formAddMember.addEventListener("submit", (e) => {
    e.preventDefault();
    addMember(el.inputMemberName.value);
    el.inputMemberName.value = "";
    el.inputMemberName.focus();
  });

  el.formAddRole.addEventListener("submit", (e) => {
    e.preventDefault();
    addRole(el.inputRoleName.value);
    el.inputRoleName.value = "";
    el.inputRoleName.focus();
  });

  el.btnDrawRoles.addEventListener("click", drawRolesWithRoulette);
  el.btnRedrawRoles.addEventListener("click", drawRolesWithRoulette);

  el.formAddTodo.addEventListener("submit", (e) => {
    e.preventDefault();
    addTodo(
      el.selectTodoMember.value,
      el.inputTodoTitle.value,
      el.inputTodoDue.value
    );
    el.inputTodoTitle.value = "";
    el.inputTodoTitle.focus();
  });

  el.formAddMeeting.addEventListener("submit", (e) => {
    e.preventDefault();
    const attendees = Array.from(
      el.meetingAttendeesBox.querySelectorAll("input:checked")
    ).map((cb) => cb.value);

    addMeeting(
      el.inputMeetingDate.value,
      attendees,
      el.inputMeetingDecisions.value,
      el.inputMeetingNext.value
    );

    el.inputMeetingDecisions.value = "";
    el.inputMeetingNext.value = "";
    el.meetingAttendeesBox
      .querySelectorAll("input:checked")
      .forEach((cb) => {
        cb.checked = false;
      });
  });

  el.btnCopyShare.addEventListener("click", copyShareText);
  el.btnResetAll.addEventListener("click", openResetModal);
  el.btnConfirmCancel.addEventListener("click", closeResetModal);
  el.btnConfirmOk.addEventListener("click", resetAllData);

  el.confirmModal.addEventListener("click", (e) => {
    if (e.target === el.confirmModal) closeResetModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.confirmModal.hidden) {
      closeResetModal();
    }
  });

  // 초기 렌더링
  switchTab(state.activeTab || "setup");
  renderAll();
})();
