const typeColorMap = {
    0: "#f0f0f0", // 原始 灰
    1: "#c6bbe4ff", // 紀錄 紫
    2: "#c1dce7ff", // 學習 藍
    3: "#f3f3b6ff", // 生活 黃
    4: "#f3cfb8ff", // 飲食 橙
    5: "#ccf5ccff", // 大自然 綠
    6: "#fac2ceff"  // 愛情 粉
};

function shadeColor(color, percent) {
    let c = color.replace('#', '');
    if (c.length === 8) c = c.slice(0, 6);
    let num = parseInt(c, 16);
    let amt = Math.round(2.55 * percent);
    let R = (num >> 16) + amt;
    let G = (num >> 8 & 0x00FF) + amt;
    let B = (num & 0x0000FF) + amt;
    return "#" + (
        0x1000000 +
        (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
        (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
        (B < 255 ? B < 1 ? 0 : B : 255)
    ).toString(16).slice(1);
}

document.addEventListener('DOMContentLoaded', () => {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser || !currentUser.u_mail) {
        alert("請先登入！");
        window.location.href = 'login.html';
        return;
    }

    const trashNotes = document.querySelector('.trash-notes');
    const trashNotebooks = document.querySelector('.trash-notebooks');

    function renderNote(note) {
        const noteDiv = document.createElement('div');
        noteDiv.className = 'note';
        noteDiv.style.background = typeColorMap[note.set_type_id] || typeColorMap[0];
        noteDiv.innerHTML = `
            <div><strong>${note.item_name}</strong></div>
            <div style="font-size: 12px; color: gray;">刪除於 ${new Date(note.deleted_time).toLocaleString()}</div>
        `;
        const actions = document.createElement('div');
        actions.className = 'note-actions';
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'restore-btn';
        restoreBtn.textContent = '恢復';
        restoreBtn.onclick = () => restoreItem(note.item_id, 'note');
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = '永久刪除';
        deleteBtn.onclick = () => deletePermanently(note.item_id, 'note');
        actions.appendChild(restoreBtn);
        actions.appendChild(deleteBtn);
        noteDiv.appendChild(actions);
        return noteDiv;
    }

    function renderNotebook(nb) {
        const baseColor = typeColorMap[nb.set_type_id] || typeColorMap[0];
        const notebookDiv = document.createElement('div');
        notebookDiv.className = 'notebook';
        notebookDiv.style.background = baseColor;

        // 標題
        const header = document.createElement('div');
        header.style.display = 'flex';
        header.style.justifyContent = 'space-between';
        header.style.alignItems = 'flex-start';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'notebook-name';
        nameSpan.textContent = nb.item_name;
        header.appendChild(nameSpan);
        notebookDiv.appendChild(header);

        // 分隔線
        const hr = document.createElement('hr');
        hr.className = 'notebook-divider';
        hr.style.borderColor = shadeColor(baseColor, -30);
        notebookDiv.appendChild(hr);

        // 筆記列表
        const ul = document.createElement('ul');
        (nb.notes || []).forEach(n => {
            const li = document.createElement('li');
            li.textContent = n.item_name;
            const btnGroup = document.createElement('span');
            const noteRestoreBtn = document.createElement('button');
            noteRestoreBtn.className = 'restore-btn';
            noteRestoreBtn.textContent = '恢復';
            noteRestoreBtn.onclick = () => restoreItem(n.item_id, 'note');
            const noteDeleteBtn = document.createElement('button');
            noteDeleteBtn.className = 'delete-btn';
            noteDeleteBtn.textContent = '永久刪除';
            noteDeleteBtn.onclick = () => deletePermanently(n.item_id, 'note');
            btnGroup.appendChild(noteRestoreBtn);
            btnGroup.appendChild(noteDeleteBtn);
            li.appendChild(btnGroup);
            ul.appendChild(li);
        });
        notebookDiv.appendChild(ul);

        // 底部按鈕
        const bottombtn = document.createElement('div');
        bottombtn.className = 'notebook-actions';
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'restore-btn';
        restoreBtn.textContent = '恢復';
        restoreBtn.onclick = () => restoreItem(nb.item_id, 'notebook');
        bottombtn.appendChild(restoreBtn);
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = '永久刪除';
        deleteBtn.onclick = () => deletePermanently(nb.item_id, 'notebook');
        bottombtn.appendChild(deleteBtn);
        notebookDiv.appendChild(bottombtn);

        return notebookDiv;
    }

    function loadTrashItems() {
        fetch('api/get-trash-items.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ u_mail: currentUser.u_mail })
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                const trashItems = data.trash_items || [];
                trashNotes.innerHTML = '';
                trashNotebooks.innerHTML = '';

                // 分類
                const notebooks = trashItems.filter(item => item.item_type === 'notebook');
                const notes = trashItems.filter(item => item.item_type === 'note');

                // 建 notebookMap
                const notebookMap = {};
                notebooks.forEach(nb => {
                    notebookMap[String(nb.item_id)] = { ...nb, notes: [] };
                });

                // 筆記歸類到 notebook
                notes.forEach(note => {
                    if (note.book_id && notebookMap[String(note.book_id)]) {
                        notebookMap[String(note.book_id)].notes.push(note);
                    }
                });

                // 筆記本區塊
                Object.values(notebookMap).forEach(nb => {
                    trashNotebooks.appendChild(renderNotebook(nb));
                });

                // 單獨筆記區塊
                notes.filter(note => {
                    return !note.book_id || !notebookMap.hasOwnProperty(String(note.book_id));
                }).forEach(note => {
                    trashNotes.appendChild(renderNote(note));
                });

                // 若都為空
                if (trashNotes.children.length === 0 && trashNotebooks.children.length === 0) {
                    trashNotes.innerHTML = '<p>垃圾桶是空的。</p>';
                }
            } else {
                trashNotes.innerHTML = '<p>垃圾桶載入失敗。</p>';
            }
        })
        .catch(err => {
            trashNotes.innerHTML = '<p>垃圾桶載入失敗。</p>';
            console.error('連線錯誤', err);
        });
    }

    window.restoreItem = function (itemId, itemType) {
        fetch('api/restore_item.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_id: itemId, item_type: itemType })
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) loadTrashItems();
            else alert('恢復失敗');
        });
    };

    window.deletePermanently = function (itemId, itemType) {
        Swal.fire({
            title: '確定要永久刪除？',
            text: '此操作不可撤銷。',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: '永久刪除',
            cancelButtonText: '取消'
        }).then(result => {
            if (result.isConfirmed) {
                fetch('api/delete_permanently.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ item_id: itemId, item_type: itemType })
                })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        Swal.fire('已刪除', '項目已永久刪除。', 'success').then(() => {
                            loadTrashItems();
                        });
                    } else {
                        Swal.fire('刪除失敗', data.message, 'error');
                    }
                });
            }
        });
    };

    loadTrashItems();



    // 用戶信息下拉菜單
    const userInfo = document.querySelector('.user-info');
    const userDropdown = document.querySelector('.user-dropdown');

    userInfo.addEventListener('click', () => {
        userDropdown.classList.toggle('show');
    });

    // 點擊其他地方關閉下拉菜單
    document.addEventListener('click', (event) => {
        if (!userInfo.contains(event.target)) {
            userDropdown.classList.remove('show');
        }
    });

    // 登出功能
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            if (confirm('確定要登出嗎？')) {
                localStorage.removeItem('currentUser');
                window.location.href = 'index.html'; // 跳轉到歡迎頁面
            }
        });
    }

    // 恢復所有筆記
    const restoreAllBtn = document.getElementById('restoreAllBtn');
    if (restoreAllBtn) {
        restoreAllBtn.addEventListener('click', restoreAllNotes);
    }


    // 永久刪除所有筆記
    const deleteAllBtn = document.getElementById('deleteAllBtn');
    if (deleteAllBtn) {
        deleteAllBtn.addEventListener('click', deleteAllNotes);
    }


    // 恢復所有筆記
    function restoreAllNotes() {
        if (confirm('確定要恢復所有筆記嗎？')) {
            let deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');
            let notes = JSON.parse(localStorage.getItem('notes') || '[]');

            notes = notes.concat(deletedNotes);
            localStorage.setItem('notes', JSON.stringify(notes));
            localStorage.setItem('deletedNotes', JSON.stringify([]));

            location.reload(); // 重新加載頁面以更新顯示
        }
    }

    // 永久刪除所有筆記
    function deleteAllNotes() {
        if (confirm('確定要永久刪除所有筆記嗎？此操作不可撤銷。')) {
            localStorage.setItem('deletedNotes', JSON.stringify([]));
            location.reload(); // 重新加載頁面以更新顯示
        }
    }

    // 側邊欄收縮功能
    const sidebar = document.querySelector('.sidebar');
    const menuToggle = document.getElementById('menuToggle');
    const container = document.querySelector('.notes-container');



    // 初始化側邊欄功能
    if (menuToggle && sidebar && container) {
        // 預設隱藏側邊欄
        sidebar.classList.add('collapsed');
        container.classList.add('sidebar-collapsed');

        // 側邊欄切換功能
        menuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            container.classList.toggle('sidebar-collapsed');
        });
    }


    // ... 其他垃圾桶頁面特定的功能 ...

    const sidebarLinks = document.querySelectorAll('.sidebar a');

    // 從 localStorage 獲取當前活動的鏈接
    const currentActive = localStorage.getItem('activeLink');
    if (currentActive) {
        document.querySelector(`[href="${currentActive}"]`)?.classList.add('active');
    } else {
        // 如果沒有活動鏈接，默認設置第一個鏈接為活動
        if (sidebarLinks.length > 0) {
            sidebarLinks[0].classList.add('active');
            localStorage.setItem('activeLink', sidebarLinks[0].getAttribute('href'));
        }
    }

    sidebarLinks.forEach(link => {
        link.addEventListener('click', () => {
            // 添加 active 類到被點擊的鏈接
            link.classList.add('active');
            // 保存當前活動的鏈接到 localStorage
            localStorage.setItem('activeLink', link.getAttribute('href'));
        });
    });


    document.getElementById("newNoteBtn").addEventListener("click", async () => {
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));

        const res = await fetch("api/create-note.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ u_mail: currentUser.u_mail })
        });

        const data = await res.json();
        if (data.status === "success" && data.note_id) {
            window.location.href = `edit-note.html?note=${data.note_id}`;
        } else {
            console.error("建立筆記失敗：", data);
            alert("建立筆記失敗：" + (data.message || "未知錯誤"));
        }
    });
});


// function loadTrashNotes() {
//     const trashGrid = document.querySelector('.trash-grid');
//     if (!trashGrid) return;

//     // 清空當前顯示的垃圾桶內容
//     trashGrid.innerHTML = '';

//     const deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');

//     deletedNotes.forEach(noteName => {
//         const trashItem = document.createElement('div');
//         trashItem.className = 'trash-item';
//         trashItem.textContent = noteName;

//         // 添加恢復按鈕
//         const restoreBtn = document.createElement('button');
//         restoreBtn.textContent = '恢復';
//         restoreBtn.addEventListener('click', () => restoreNote(noteName));

//         // 添加永久刪除按鈕
//         const deleteBtn = document.createElement('button');
//         deleteBtn.textContent = '刪除';
//         deleteBtn.addEventListener('click', () => permanentlyDeleteNote(noteName));

//         trashItem.appendChild(restoreBtn);
//         trashItem.appendChild(deleteBtn);
//         trashGrid.appendChild(trashItem);
//     });
// }



// document.addEventListener('DOMContentLoaded', () => {
//     const trashGrid = document.querySelector('.trash-grid');
//     if (!trashGrid) return;

//     const deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');

//     trashGrid.innerHTML = ''; // 清空垃圾桶列表

//     deletedNotes.forEach(noteName => {
//         const trashItem = document.createElement('div');
//         trashItem.className = 'trash-item';
//         trashItem.textContent = noteName;

//         // 恢復按鈕
//         const restoreBtn = document.createElement('button');
//         restoreBtn.textContent = '恢復';
//         restoreBtn.addEventListener('click', () => restoreNote(noteName));

//         // 永久刪除按鈕
//         const deleteBtn = document.createElement('button');
//         deleteBtn.textContent = '刪除';
//         deleteBtn.addEventListener('click', () => permanentlyDeleteNote(noteName));

//         trashItem.appendChild(restoreBtn);
//         trashItem.appendChild(deleteBtn);
//         trashGrid.appendChild(trashItem);
//     });
// });


// 恢復筆記
function restoreNote(noteName) {
    let deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');
    let notes = JSON.parse(localStorage.getItem('notes') || '[]');

    deletedNotes = deletedNotes.filter(note => note !== noteName);
    notes.push(noteName);

    localStorage.setItem('deletedNotes', JSON.stringify(deletedNotes));
    localStorage.setItem('notes', JSON.stringify(notes));

    location.reload(); // 重新加載頁面
}


// 永久刪除筆記
function permanentlyDeleteNote(noteName) {
    Swal.fire({
        title: `確定要永久刪除 "${noteName}"？`,
        text: "此操作不可撤銷。",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: '永久刪除',
        cancelButtonText: '取消'
    }).then((result) => {
        if (result.isConfirmed) {
            let deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');
            deletedNotes = deletedNotes.filter(note => note !== noteName);
            localStorage.setItem('deletedNotes', JSON.stringify(deletedNotes));

            Swal.fire('已刪除', '筆記已永久刪除。', 'success').then(() => {
                location.reload(); // 重新加載頁面
            });
        }
    });
}