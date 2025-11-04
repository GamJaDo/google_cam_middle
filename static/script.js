function addTask() {
    const input = document.getElementById('taskInput');
    const task = input.value.trim();
    
    if (task) {
        fetch('/add_task', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ task: task })
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                const todoList = document.querySelector('#todo .task-list');
                // 서버에서 파싱된 문자열을 받아 새 요소 생성
                const taskElement = createTaskElement(data.task);
                todoList.appendChild(taskElement);
                input.value = '';
            }
        });
    }
}

function createTaskElement(task) {
    const div = document.createElement('div');
    div.className = 'task';
    div.draggable = true;
    div.ondragstart = drag;

    // task 내용을 파싱 (예: "시간: 오후 8시 | 장소: 공지천 | 활동: 운동")
    const fields = {};
    task.split(' | ').forEach(part => {
        const match = part.match(/(.*?): (.*)/); 
        if (match) {
            const field = match[1].trim();
            const value = match[2].trim();
            fields[field] = value;
        }
    });

    // 메인 컨텐츠 영역 생성
    const contentDiv = document.createElement('div');
    contentDiv.className = 'task-content';

    // 기본 필드 순서와 정보 정의
    const fieldOrder = ['시간', '장소', '활동'];
    const fieldInfo = {
        '시간': { className: 'time', emoji: '🕐' },
        '장소': { className: 'place', emoji: '📍' },
        '활동': { className: 'activity', emoji: '✔️' }
    };
    
    let currentFields = { ...fields }; // 수정 폼 생성을 위해 fields 복사

    // 기본 필드 생성
    fieldOrder.forEach(fieldName => {
        const info = fieldInfo[fieldName];
        
        const fieldDiv = document.createElement('div');
        fieldDiv.className = `task-field ${info.className}`;
        const value = fields[fieldName] || '미정';
        fieldDiv.innerHTML = `<span class="field-label">${info.emoji}</span> ${value}`;
        contentDiv.appendChild(fieldDiv);
        delete currentFields[fieldName];
    });

    // 추가 필드들 생성
    Object.entries(currentFields).forEach(([field, value]) => {
        if (value && !fieldOrder.includes(field)) {
            const extraDiv = document.createElement('div');
            extraDiv.className = 'task-field extra';
            extraDiv.innerHTML = `<span class="field-label">📝</span> ${field}: ${value}`;
            contentDiv.appendChild(extraDiv);
        }
    });

    // 버튼 영역 생성
    const buttonsDiv = document.createElement('div');
    buttonsDiv.className = 'task-buttons';

    const editBtn = document.createElement('button');
    editBtn.className = 'edit-btn';
    editBtn.textContent = '수정';
    // fields 객체를 toggleEdit에 넘겨줌
    editBtn.onclick = function() { toggleEdit(this, fields); }; 

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = '×';
    deleteBtn.onclick = () => {
        const taskElement = deleteBtn.closest('.task');
        deleteTask(taskElement); // deleteTask 함수 호출 시 taskElement를 인수로 전달
    };

    buttonsDiv.appendChild(editBtn);
    buttonsDiv.appendChild(deleteBtn);

    // 수정 폼 영역 생성
    const editForm = document.createElement('div');
    editForm.className = 'edit-form';
    editForm.style.display = 'none';

    // 수정 폼 생성 로직을 createTaskElement 함수 내부에 정의
    function createEditInputs(fieldsToDisplay) {
        editForm.innerHTML = ''; // 기존 폼 초기화
        
        // 기본 필드 입력 생성
        fieldOrder.forEach(field => {
            if(fieldsToDisplay[field] !== undefined) {
                const fieldDiv = document.createElement('div');
                fieldDiv.className = 'field-container';
                
                const input = document.createElement('input');
                input.type = 'text';
                input.placeholder = `${field} 입력`;
                input.className = 'field-input';
                input.value = fieldsToDisplay[field] === '미정' ? '' : fieldsToDisplay[field];
                
                const saveBtn = document.createElement('button');
                saveBtn.className = 'save-btn';
                saveBtn.textContent = '저장';
                saveBtn.onclick = () => {
                    const newValue = input.value.trim() || '미정';
                    saveField(field, newValue, contentDiv);
                    fieldsToDisplay[field] = newValue;
                };
                
                fieldDiv.appendChild(input);
                fieldDiv.appendChild(saveBtn);
                editForm.appendChild(fieldDiv);
            }
        });
        
        // 기타 필드 입력 생성
        Object.entries(fieldsToDisplay).forEach(([field, value]) => {
            if (!fieldOrder.includes(field)) {
                const fieldDiv = document.createElement('div');
                fieldDiv.className = 'field-container';
                fieldDiv.id = `edit-field-${field}`; // 삭제를 위한 ID
                
                const input = document.createElement('input');
                input.type = 'text';
                input.placeholder = `${field} 입력`;
                input.className = 'field-input';
                input.value = value;
                
                const deleteFieldBtn = document.createElement('button');
                deleteFieldBtn.className = 'delete-btn';
                deleteFieldBtn.textContent = '삭제';
                deleteFieldBtn.onclick = () => {
                    deleteField(field, contentDiv);
                    fieldDiv.remove();
                    delete fieldsToDisplay[field]; // 로컬에서 삭제
                };

                const saveBtn = document.createElement('button');
                saveBtn.className = 'save-btn';
                saveBtn.textContent = '저장';
                saveBtn.onclick = () => {
                    if (input.value.trim()) {
                        saveField(field, input.value, contentDiv);
                        fieldsToDisplay[field] = input.value.trim();
                    }
                };

                fieldDiv.appendChild(input);
                fieldDiv.appendChild(saveBtn);
                fieldDiv.appendChild(deleteFieldBtn);
                editForm.appendChild(fieldDiv);
            }
        });

        // 새 필드 추가 영역 생성
        const addFieldContainer = document.createElement('div');
        addFieldContainer.className = 'add-field-container';
        
        const fieldNameInput = document.createElement('input');
        fieldNameInput.type = 'text';
        fieldNameInput.placeholder = '새 항목 이름';
        fieldNameInput.className = 'field-name-input';

        const addFieldBtn = document.createElement('button');
        addFieldBtn.className = 'add-field-btn';
        addFieldBtn.textContent = '항목 추가';
        addFieldBtn.onclick = () => {
            const fieldName = fieldNameInput.value.trim();
            if (fieldName && !fieldOrder.includes(fieldName) && !(fieldName in fieldsToDisplay)) {
                fieldsToDisplay[fieldName] = ''; // 새 필드를 로컬에 추가
                createEditInputs(fieldsToDisplay); // 폼을 재생성하여 새 필드 추가
                fieldNameInput.value = '';
            }
        };

        addFieldContainer.appendChild(fieldNameInput);
        addFieldContainer.appendChild(addFieldBtn);
        editForm.appendChild(addFieldContainer);
    }
    
    // 전역 함수로 노출
    window.toggleEdit = function(button, taskFields) {
        const taskElement = button.closest('.task');
        const editForm = taskElement.querySelector('.edit-form');
        
        // 드래그앤드롭 후 호출 시 fields가 없을 수 있으므로 파싱
        if (!taskFields) {
            taskFields = parseTaskContent(taskElement.querySelector('.task-content'));
        }

        if (editForm.style.display === 'none' || editForm.style.display === '') {
            createEditInputs(taskFields);
            editForm.style.display = 'block';
            button.textContent = '수정 완료';
            button.className = 'edit-btn complete';
        } else {
            editForm.style.display = 'none';
            button.textContent = '수정';
            button.className = 'edit-btn';
        }
    };
    
    div.appendChild(contentDiv);
    div.appendChild(editForm);
    div.appendChild(buttonsDiv);

    return div;
}

function parseTaskContent(contentDiv) {
    const fields = {};
    contentDiv.querySelectorAll('.task-field').forEach(fieldDiv => {
        const labelSpan = fieldDiv.querySelector('.field-label');
        const textContent = fieldDiv.textContent.replace(labelSpan.textContent, '').trim();

        if (fieldDiv.classList.contains('time')) {
            fields['시간'] = textContent;
        } else if (fieldDiv.classList.contains('place')) {
            fields['장소'] = textContent;
        } else if (fieldDiv.classList.contains('activity')) {
            fields['활동'] = textContent;
        } else if (fieldDiv.classList.contains('extra')) {
            // extra 필드는 '이름: 값' 형태로 파싱
            const [fieldName, fieldValue] = textContent.split(':').map(s => s.trim());
            fields[fieldName] = fieldValue;
        }
    });
    return fields;
}

function saveField(field, value, contentDiv) {
    const taskElement = contentDiv.closest('.task');
    const column = taskElement.closest('.column').id;
    const taskList = taskElement.closest('.task-list');
    const index = Array.from(taskList.children).indexOf(taskElement);

    fetch('/update_task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index: index, column: column, field: field, value: value })
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            const taskFields = contentDiv.querySelectorAll('.task-field');
            const fieldOrder = ['시간', '장소', '활동'];
            const fieldInfo = {
                '시간': { className: 'time', emoji: '🕐' },
                '장소': { className: 'place', emoji: '📍' },
                '활동': { className: 'activity', emoji: '✔️' }
            };

            // 필드 엘리먼트 찾기
            let targetField = Array.from(taskFields).find(fieldDiv => {
                if (field in fieldInfo) return fieldDiv.classList.contains(fieldInfo[field].className);
                return fieldDiv.textContent.startsWith(`📝 ${field}:`);
            });

            if (targetField) {
                // 기존 필드 업데이트
                const emoji = targetField.querySelector('.field-label').textContent;
                if (targetField.classList.contains('extra')) {
                    targetField.innerHTML = `<span class="field-label">📝</span> ${field}: ${value}`;
                } else {
                    targetField.innerHTML = `<span class="field-label">${emoji}</span> ${value}`;
                }
            } else if (!fieldOrder.includes(field)) {
                // 새로운 extra 필드 추가
                const extraDiv = document.createElement('div');
                extraDiv.className = 'task-field extra';
                extraDiv.innerHTML = `<span class="field-label">📝</span> ${field}: ${value}`;
                contentDiv.appendChild(extraDiv);
            }
            updateServerState(); 
        }
    });
}

function deleteField(fieldToDelete, contentDiv) {
    const taskElement = contentDiv.closest('.task');
    const column = taskElement.closest('.column').id;
    const taskList = taskElement.closest('.task-list');
    const index = Array.from(taskList.children).indexOf(taskElement);

    // 필드 엘리먼트 DOM에서 제거
    const targetField = Array.from(contentDiv.querySelectorAll('.task-field')).find(fieldDiv => {
        return fieldDiv.textContent.startsWith(`📝 ${fieldToDelete}:`);
    });

    if (targetField) {
        targetField.remove();
    }
    
    // 서버에 해당 필드 값을 빈 문자열로 보내서 백엔드에서 제거하도록 요청
    fetch('/update_task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            index: index,
            column: column,
            field: fieldToDelete,
            value: '' 
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            updateServerState();
        }
    });
}


function deleteTask(taskElement) {
    if (confirm('이 할 일을 삭제하시겠습니까?')) {
        taskElement.remove();
        updateServerState();
    }
}

function allowDrop(ev) {
    ev.preventDefault();
}

function drag(ev) {
    // 드래그 중인 요소를 식별하기 위해 outerHTML과 컬럼 ID를 저장
    ev.dataTransfer.setData("text/html", ev.target.outerHTML);
    ev.dataTransfer.setData("text/plain", ev.target.closest('.column').id); // Plain text로 컬럼 ID 저장
    ev.target.style.opacity = '0.5';
}

function drop(ev) {
    ev.preventDefault();
    const taskHTML = ev.dataTransfer.getData("text/html");
    
    // 드롭 대상이 task-list가 아닌 경우, 가장 가까운 .column을 찾고 그 안의 .task-list를 사용
    const column = ev.target.closest('.column');
    if (column) {
        const taskList = column.querySelector('.task-list');
        
        // 드래그 중인 기존 task 제거 (opacity 0.5인 것)
        document.querySelectorAll('.task').forEach(el => {
            if (el.style.opacity === '0.5') {
                el.remove();
            }
        });

        // task의 내용을 가져와서 새로운 엘리먼트 생성
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = taskHTML;
        const oldTask = tempDiv.firstChild;
        
        // 기존 task의 데이터 수집
        const fields = parseTaskContent(oldTask.querySelector('.task-content'));
        
        // 구조화된 데이터를 문자열로 변환 (app.py의 format_fields_to_string 로직과 일치하도록)
        const orderedKeys = ['시간', '장소', '활동'];
        let taskDataParts = [];
        let otherFields = { ...fields }; // 복사본을 만들어 기본 필드 제거에 사용

        // 기본 필드 추가
        orderedKeys.forEach(key => {
            const value = fields[key] || '미정';
            taskDataParts.push(`${key}: ${value}`);
            delete otherFields[key]; // 복사본에서 제거
        });
        
        // 기타 필드 추가
        Object.entries(otherFields).forEach(([key, value]) => {
            if (value && value !== '미정') {
                taskDataParts.push(`${key}: ${value}`);
            }
        });

        const taskData = taskDataParts.join(' | ');
            
        // 새로운 task 엘리먼트 생성 및 추가
        const newTask = createTaskElement(taskData);
        taskList.appendChild(newTask);
        
        updateServerState();
    }
}

function updateServerState() {
    const state = {
        todo: [],
        in_progress: [],
        done: []
    };

    // 각 컬럼의 task들을 구조화된 형태로 저장
    ['todo', 'in_progress', 'done'].forEach(columnId => {
        state[columnId] = Array.from(document.querySelector(`#${columnId} .task-list`).children).map(taskElement => {
            const fields = parseTaskContent(taskElement.querySelector('.task-content'));
            
            const orderedKeys = ['시간', '장소', '활동'];
            let taskDataParts = [];
            let otherFields = { ...fields };

            // 기본 필드 추가
            orderedKeys.forEach(key => {
                const value = fields[key] || '미정';
                taskDataParts.push(`${key}: ${value}`);
                delete otherFields[key];
            });
            
            // 기타 필드 추가
            Object.entries(otherFields).forEach(([key, value]) => {
                if (value && value !== '미정') {
                    taskDataParts.push(`${key}: ${value}`);
                }
            });
            
            return taskDataParts.join(' | ');
        });
    });
    
    fetch('/update_tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
    });
}

// 엔터 키 입력 시 addTask 호출
document.getElementById('taskInput').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        addTask();
    }
});

// 서버 렌더링된 task에 대해 수정 버튼이 작동하도록 이벤트 재정의
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.task').forEach(taskElement => {
        const contentDiv = taskElement.querySelector('.task-content');
        const fields = parseTaskContent(contentDiv);
        const editBtn = taskElement.querySelector('.edit-btn');
        editBtn.onclick = function() { toggleEdit(this, fields); };
        
        const deleteBtn = taskElement.querySelector('.delete-btn');
        deleteBtn.onclick = function() { deleteTask(taskElement); };
    });
});