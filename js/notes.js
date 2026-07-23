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

function rgbToHex(rgb) {
    if (!rgb) return null;
    const result = rgb.match(/\d+/g);
    if (!result || result.length < 3) return null;
    return "#" + result.slice(0, 3).map(x => {
        const hex = parseInt(x).toString(16);
        return hex.length === 1 ? "0" + hex : hex;
    }).join("");
}


function ensureDialogElements() {
    if (document.getElementById('app-dialog')) return;
    const style = document.createElement('style');
    style.innerHTML = `
    /* dialog style */
    #app-dialog, #app-confirm {
        position: fixed;
        left: 0; top: 0; right:0; bottom:0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.25);
        z-index: 99999;
        font-family: Arial, "Noto Sans TC", sans-serif;
    }
    .app-dialog-box {
        width: 360px;
        max-width: calc(100% - 40px);
        background: #fff;
        border-radius: 10px;
        box-shadow: 0 12px 40px rgba(0,0,0,0.15);
        padding: 18px;
        text-align: left;
    }
    .app-dialog-title { font-weight:700; margin-bottom:8px; font-size:16px; }
    .app-dialog-msg { color:#333; margin-bottom:14px; white-space:pre-wrap; }
    .app-dialog-actions { display:flex; justify-content:flex-end; gap:8px; }
    .app-btn { padding:8px 12px; border-radius:8px; border:none; cursor:pointer; font-weight:600; }
    .app-btn.primary { background:#2e7d32; color:#fff; }
    .app-btn.ghost { background:#f1f1f1; color:#333; }
    `;
    document.head.appendChild(style);

    const dlg = document.createElement('div');
    dlg.id = 'app-dialog';
    dlg.style.display = 'none';
    dlg.innerHTML = `
        <div class="app-dialog-box" role="dialog" aria-modal="true">
            <div class="app-dialog-title" id="app-dialog-title">提示</div>
            <div class="app-dialog-msg" id="app-dialog-msg"></div>
            <div class="app-dialog-actions">
                <button class="app-btn ghost" id="app-dialog-ok">確認</button>
            </div>
        </div>
    `;
    document.body.appendChild(dlg);

    const cfm = document.createElement('div');
    cfm.id = 'app-confirm';
    cfm.style.display = 'none';
    cfm.innerHTML = `
        <div class="app-dialog-box" role="dialog" aria-modal="true">
            <div class="app-dialog-title" id="app-confirm-title">請確認</div>
            <div class="app-dialog-msg" id="app-confirm-msg"></div>
            <div class="app-dialog-actions">
                <button class="app-btn ghost" id="app-confirm-cancel">取消</button>
                <button class="app-btn primary" id="app-confirm-ok">確定</button>
            </div>
        </div>
    `;
    document.body.appendChild(cfm);

    // 關閉點擊外區不會自動關閉，必須按鈕
}

function showDialog(message, title = '提醒') {
    ensureDialogElements();
    const dlg = document.getElementById('app-dialog');
    document.getElementById('app-dialog-title').textContent = title;
    document.getElementById('app-dialog-msg').textContent = message || '';
    const ok = document.getElementById('app-dialog-ok');

    return new Promise(resolve => {
        dlg.style.display = 'flex';
        ok.focus();
        function cleanup() {
            ok.removeEventListener('click', onOk);
            dlg.style.display = 'none';
        }
        function onOk() {
            cleanup();
            resolve(true);
        }
        ok.addEventListener('click', onOk);
    });
}

function showConfirm(message, title = '請確認') {
    ensureDialogElements();
    const cfm = document.getElementById('app-confirm');
    document.getElementById('app-confirm-title').textContent = title;
    document.getElementById('app-confirm-msg').textContent = message || '';
    const ok = document.getElementById('app-confirm-ok');
    const cancel = document.getElementById('app-confirm-cancel');

    return new Promise(resolve => {
        cfm.style.display = 'flex';
        ok.focus();
        function cleanup() {
            ok.removeEventListener('click', onOk);
            cancel.removeEventListener('click', onCancel);
            cfm.style.display = 'none';
        }
        function onOk() { cleanup(); resolve(true); }
        function onCancel() { cleanup(); resolve(false); }
        ok.addEventListener('click', onOk);
        cancel.addEventListener('click', onCancel);
    });
}


async function loadNotesFromAPI() {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser || !currentUser.u_mail) {
        console.warn("無法取得使用者信箱，無法載入筆記資料");
        return;
    }

    if (!setTypes || setTypes.length === 0) {
        const res = await fetch('api/get-set-types.php');
        setTypes = await res.json();
    }

    try {
        const response = await fetch("api/get-notes.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ u_mail: currentUser.u_mail })
        });

        const result = await response.json();
        console.log("從後端取得資料：", result);

        if (result.status === "success") {
            const notebookGrid = document.querySelector('.notebook-grid');
            notebookGrid.innerHTML = '';

            // 過濾掉 isdelete == 1 的筆記本
            let notebooks = (result.notebooks || []).filter(nb => nb.isdelete != 1);

            // 如果有筆記本下的 notes，也要過濾掉 isdelete == 1 的筆記
            notebooks.forEach(nb => {
                if (Array.isArray(nb.notes)) {
                    nb.notes = nb.notes.filter(note => note.isdelete != 1);
                }
            });

            const notes = result.unclassified_notes || [];
            unclassifiedNotes = notes;
            const noteGrid = document.querySelector('.notes-section .note-grid');
            noteGrid.innerHTML = '';

            const noteLastGrid = document.getElementById('note-last');
            noteLastGrid.innerHTML = ''; // 清空舊的

            // 找出最後更新時間最近的筆記（假設已按時間排序）
            if (notes.length > 0) {
                // 將 notes 根據 last_update_time 排序
                const sortedNotes = [...notes].sort((a, b) => new Date(b.last_update_time) - new Date(a.last_update_time));
                const lastUpdatedNotes = sortedNotes.slice(0, 8); // 最多顯示 8 筆

                lastUpdatedNotes.forEach(note => {
                    const noteElement = document.createElement('div');
                    noteElement.className = 'note';
                    noteElement.innerHTML = `
                        <div><strong>${note.note_name || "無標題"}</strong></div>
                        <div style="font-size: 12px; color: gray;">更新於 ${new Date(note.last_update_time.replace(" ", "T")).toLocaleString()}</div>
                    `;
                    // 新增：綁定 note id
                    noteElement.dataset.noteId = note.note_id;
                    noteElement.addEventListener('click', () => {
                        window.location.href = `edit-note.html?note=${encodeURIComponent(note.note_id)}`;
                    });
                    noteLastGrid.appendChild(noteElement);
                });
            }


            // 取得 set_type 資料
            async function fetchSetTypes() {
                const res = await fetch('api/get-set-types.php');
                setTypes = await res.json();
            }


            // 取得排序方式
            let notebookSortType = localStorage.getItem('notebookSortType') || 'type-asc';
            const sortSelect = document.getElementById('notebookSortSelect');
            if (sortSelect) {
                sortSelect.value = notebookSortType;
                sortSelect.onchange = () => {
                    notebookSortType = sortSelect.value;
                    localStorage.setItem('notebookSortType', notebookSortType);
                    loadNotesFromAPI();
                };
            }

            // 排序
            if (notebookSortType === 'type-asc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aType = a.set_type_id === 'none' ? 99 : Number(a.set_type_id);
                    const bType = b.set_type_id === 'none' ? 99 : Number(b.set_type_id);
                    return aType - bType;
                });
            } else if (notebookSortType === 'type-desc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aType = a.set_type_id === 'none' ? 99 : Number(a.set_type_id);
                    const bType = b.set_type_id === 'none' ? 99 : Number(b.set_type_id);
                    return bType - aType;
                });
            } else if (notebookSortType === 'created-asc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aTime = a.create_time ? new Date(a.create_time.replace(' ', 'T')) : new Date(0);
                    const bTime = b.create_time ? new Date(b.create_time.replace(' ', 'T')) : new Date(0);
                    return aTime - bTime;
                });
            } else if (notebookSortType === 'created-desc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aTime = a.create_time ? new Date(a.create_time.replace(' ', 'T')) : new Date(0);
                    const bTime = b.create_time ? new Date(b.create_time.replace(' ', 'T')) : new Date(0);
                    return bTime - aTime;
                });
            } else if (notebookSortType === 'name-asc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aName = a.nb_name.toLowerCase();
                    const bName = b.nb_name.toLowerCase();
                    return aName.localeCompare(bName);
                });
            } else if (notebookSortType === 'name-desc') {
                notebooks = result.notebooks.slice().sort((a, b) => {
                    const aName = a.nb_name.toLowerCase();
                    const bName = b.nb_name.toLowerCase();
                    return bName.localeCompare(aName);
                });
            }


            const maxShow = 16;
            const showNotes = notes.slice(0, maxShow);

            showNotes.forEach(note => {
                const noteElement = document.createElement('div');
                noteElement.className = 'note';
                noteElement.textContent = note.note_name || "無標題";
                // 新增：綁定 note id
                noteElement.dataset.noteId = note.note_id;
                noteElement.addEventListener('click', () => {
                    window.location.href = `edit-note.html?note=${encodeURIComponent(note.note_id)}`;
                });
                noteGrid.appendChild(noteElement);
            });

            // 展開更多按鈕
            let moreBtn = document.getElementById('expandNotesBtn');
            if (notes.length > maxShow) {
                if (!moreBtn) {
                    moreBtn = document.createElement('button');
                    moreBtn.id = 'expandNotesBtn';
                    moreBtn.textContent = '展開查看更多筆記';
                    moreBtn.className = 'expand-notes-btn';
                    noteGrid.parentElement.appendChild(moreBtn);
                }
                moreBtn.style.display = 'block';
                moreBtn.style.border = '0';
                moreBtn.style.paddingTop = '10px';

                moreBtn.style.backgroundColor = '#fff';

                moreBtn.onclick = () => {
                    noteGrid.innerHTML = '';
                    notes.forEach(note => {
                        const noteElement = document.createElement('div');
                        noteElement.className = 'note';
                        noteElement.textContent = note.note_name || "無標題";
                        noteElement.dataset.noteId = note.note_id;
                        noteElement.addEventListener('click', () => {
                            window.location.href = `edit-note.html?note=${encodeURIComponent(note.note_id)}`;
                        });
                        noteGrid.appendChild(noteElement);
                    });
                    moreBtn.style.display = 'none';
                };
            } else if (moreBtn) {
                moreBtn.style.display = 'none';
            }


            // 顯示 notebooks（最多顯示12個，超過顯示展開按鈕）
            const maxNotebooksShow = 12;
            const showNotebooks = notebooks.slice(0, maxNotebooksShow);

            function renderNotebooks(list) {
                notebookGrid.innerHTML = '';
                list.forEach(notebook => {
                    const notebookElement = document.createElement('div');
                    notebookElement.className = 'notebook';

                    // 背景色
                    let baseColor;
                    if (String(notebook.set_type_id) === 'none' || notebook.set_type_id === 0 || notebook.set_type_id === '0') {
                        baseColor = notebook.color || typeColorMap[0];
                    } else {
                        baseColor = typeColorMap[Number(notebook.set_type_id)] || typeColorMap[0];
                    }
                    notebookElement.style.background = baseColor;

                    // 類型名稱
                    let typeName = '';
                    if (String(notebook.set_type_id) === 'none') {
                        typeName = notebook.auto_type_name ? `# ${notebook.auto_type_name}` : '# 自訂';
                    } else {
                        const typeObj = setTypes.find(t => String(t.set_type_id) === String(notebook.set_type_id));
                        typeName = typeObj ? `# ${typeObj.set_type_name}` : '# 原始';
                    }

                    // 內容
                    notebookElement.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;">
                <span class="notebook-name" style="font-weight:700">${notebook.nb_name}</span>
                <button class="notebook-settings-btn" title="設定" style="width: 15%;background: none;border: none;cursor: pointer;padding: 5px;margin: 0;">
                    <i class="fas fa-edit"></i>
                </button>
            </div>
            <hr class="notebook-divider">
            <ul>
                ${(notebook.notes || []).map(n => `<li data-note-id="${n.note_id}">${n.note_name || '未命名筆記'}</li>`).join('')}
            </ul>
            <span class="notebook-type" style="color:${String(notebook.set_type_id) === 'none' ? (shadeColor(notebook.color, -40)) : shadeColor(baseColor, -40)}; padding: 2px 0; font-weight: bold;font-size: 14px;">
                ${typeName}
            </span>
        `;

                    // dataset 供右鍵/複製使用
                    notebookElement.dataset.nbId = notebook.nb_id;
                    notebookElement.dataset.nbNotes = JSON.stringify((notebook.notes || []).map(n => n.note_id));

                    // 讓 li 可以點進去編輯
                    notebookElement.querySelectorAll('li[data-note-id]').forEach(li => {
                        li.addEventListener('click', (e) => {
                            e.stopPropagation();
                            const noteId = li.getAttribute('data-note-id');
                            if (noteId) window.location.href = `edit-note.html?note=${encodeURIComponent(noteId)}`;
                        });
                        li.addEventListener('mouseenter', () => li.style.background = shadeColor(baseColor, -10));
                        li.addEventListener('mouseleave', () => li.style.background = '');
                    });

                    // 設定按鈕行為
                    const settingsBtn = notebookElement.querySelector('.notebook-settings-btn');
                    if (settingsBtn) {
                        settingsBtn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            isEditNotebook = true;
                            window.editingNotebookId = notebook.nb_id;
                            selectedTypeId = notebook.set_type_id;
                            document.getElementById('addNotebookModal').style.display = 'flex';
                            document.getElementById('notebookNameInput').value = notebook.nb_name;
                            if (String(notebook.set_type_id) === 'none') {
                                document.querySelector('.modal-content').style.background = notebook.color || typeColorMap[0];
                                document.getElementById('type_name').textContent = `# ${notebook.auto_type_name || '自訂'}`;
                                document.getElementById('type_name').style.color = shadeColor(notebook.color, -40);
                                window.editingNotebookColor = notebook.color || typeColorMap[0];
                                window.editingNotebookTypeName = notebook.auto_type_name || '';
                            } else {
                                document.querySelector('.modal-content').style.background = typeColorMap[Number(notebook.set_type_id)] || typeColorMap[0];
                                const typeObj = setTypes.find(t => String(t.set_type_id) === String(notebook.set_type_id));
                                document.getElementById('type_name').textContent = typeObj ? `# ${typeObj.set_type_name}` : '# 原始';
                                document.getElementById('type_name').style.color = shadeColor(typeColorMap[Number(notebook.set_type_id)], -40);
                                window.editingNotebookColor = '';
                                window.editingNotebookTypeName = '';
                            }
                            selectedNoteIds = (notebook.notes || []).map(n => n.note_id);
                            renderSelectedNotes();
                        });
                    }

                    // notebook title 點擊（開第一筆或新增）
                    const notebookNameSpan = notebookElement.querySelector('.notebook-name');
                    if (notebookNameSpan) {
                        notebookNameSpan.style.cursor = 'pointer';
                        notebookNameSpan.addEventListener('click', async () => {
                            if (notebook.notes && notebook.notes.length > 0) {
                                const firstNoteId = notebook.notes[0].note_id;
                                window.location.href = `edit-note.html?note=${encodeURIComponent(firstNoteId)}`;
                            } else {
                                const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
                                if (!currentUser.u_mail) { await showDialog('請先登入！'); return; }
                                try {
                                    const res = await fetch('api/create-note.php', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ u_mail: currentUser.u_mail, nb_id: notebook.nb_id })
                                    });
                                    const data = await res.json();
                                    if (data.status === 'success') window.location.href = `edit-note.html?note=${data.note_id}`;
                                    else await showDialog('建立筆記失敗：' + (data.message || ''));
                                } catch (err) {
                                    await showDialog('建立筆記失敗：' + (err.message || ''));
                                }
                            }
                        });
                    }

                    // 分隔線顏色
                    const hr = notebookElement.querySelector('.notebook-divider');
                    if (hr) hr.style.borderColor = shadeColor(baseColor, -30);

                    notebookGrid.appendChild(notebookElement);
                });
            }


            // 先顯示前12個
            renderNotebooks(showNotebooks);


            if (!document.getElementById('rc-menu')) {
                const rc = document.createElement('div');
                rc.id = 'rc-menu';
                rc.style.position = 'absolute';
                rc.style.zIndex = 9999;
                rc.style.display = 'none';
                rc.style.background = '#fff';
                rc.style.border = '1px solid rgba(0,0,0,0.08)';
                rc.style.boxShadow = '0 6px 18px rgba(0,0,0,0.08)';
                rc.style.borderRadius = '8px';
                rc.style.padding = '6px 6px';
                rc.innerHTML = `
                       <div class="rc-item" data-action="duplicate" style="padding:8px 14px;cursor:pointer;">建立副本</div>
                       <div class="rc-item" data-action="trash" style="padding:8px 14px;cursor:pointer;">移至垃圾桶</div>
                   `;
                document.body.appendChild(rc);

                // 點擊選單項目
                rc.addEventListener('click', async (e) => {
                    const item = e.target.closest('.rc-item');
                    if (!item || !rc._target) return;
                    const action = item.dataset.action;
                    const target = rc._target; // element (.note 或 .notebook)
                    const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');

                    // 關閉選單
                    rc.style.display = 'none';

                    if (action === 'trash') {
                        const id = target.dataset.noteId || target.dataset.nbId;
                        const type = target.classList.contains('notebook') ? 'notebook' : 'note';
                        if (!id) return;

                        // 改用漂亮的確認視窗
                        const ok = await showConfirm('確定要移至垃圾桶？');
                        if (!ok) return;

                        try {
                            const res = await fetch('api/is-delete.php', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                                body: new URLSearchParams({ item_id: id, item_type: type, u_mail: currentUser.u_mail })
                            });
                            const d = await res.json();
                            if (d.success) {
                                showToast('已移至垃圾桶');
                                if (typeof loadNotesFromAPI === 'function') loadNotesFromAPI();
                            } else {
                                await showDialog('移至垃圾桶失敗：' + (d.message || ''));
                            }
                        } catch (err) {
                            await showDialog('移至垃圾桶失敗');
                        }
                    } else if (action === 'duplicate') {
                        // 建立副本：note -> call copy-note.php
                        // notebook -> 建新筆記本 + 複製每個 note (copy-note.php) 並移到新筆記本 (move-notes.php)
                        if (target.classList.contains('note')) {
                            const noteId = target.dataset.noteId;
                            if (!noteId) return;
                            try {
                                const res = await fetch('api/copy-note.php', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ note_id: noteId, u_mail: currentUser.u_mail })
                                });
                                const data = await res.json();
                                if (data.status === 'success') {
                                    showToast('已建立筆記副本');
                                    if (typeof loadNotesFromAPI === 'function') loadNotesFromAPI();
                                } else await showDialog('建立副本失敗');
                            } catch (err) { await showDialog('建立副本失敗'); }
                        } else if (target.classList.contains('notebook')) {
                            const nbId = target.dataset.nbId;
                            const nbName = target.querySelector('.notebook-name')?.textContent || '筆記本副本';
                            const notesList = JSON.parse(target.dataset.nbNotes || '[]');
                            if (!nbId) return;
                            try {
                                // 1) 取得該筆記本的 set_type 與 color - 嘗試從 DOM 上或用簡化處理
                                // 先用簡單名稱 + 呼叫 create-notebook.php
                                const createRes = await fetch('api/create-notebook.php', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ notebook_name: nbName + ' - 副本', u_mail: currentUser.u_mail, set_type_id: 0 })
                                });
                                const createData = await createRes.json();
                                if (createData.status !== 'success' || !createData.nb_id) {
                                    await showDialog('建立副本失敗：無法建立新筆記本');
                                    return;
                                }
                                const newNbId = createData.nb_id;

                                // 2) 對原本每個 note 呼叫 copy-note.php 並把複本移到新筆記本
                                for (const origNoteId of notesList) {
                                    try {
                                        const copyRes = await fetch('api/copy-note.php', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ note_id: origNoteId, u_mail: currentUser.u_mail })
                                        });
                                        const copyData = await copyRes.json();
                                        if (copyData.status === 'success' && copyData.note_id) {
                                            // move the copied note to new notebook
                                            await fetch('api/update-note-book.php', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ note_id: copyData.note_id, new_book_id: newNbId })
                                            });
                                        }
                                    } catch (e) { console.warn('複製單一筆記失敗', origNoteId); }
                                }
                                showToast('已建立筆記本副本');
                                if (typeof loadNotesFromAPI === 'function') loadNotesFromAPI();
                            } catch (err) {
                                console.error(err);
                                await showDialog('建立副本失敗');
                            }
                        }
                    }
                });
            }

            // 監聽全域右鍵（委派），顯示自定義選單
            document.addEventListener('contextmenu', (e) => {
                const noteEl = e.target.closest('.note');
                const nbEl = e.target.closest('.notebook');
                const rc = document.getElementById('rc-menu');
                if (noteEl || nbEl) {
                    e.preventDefault();
                    const target = noteEl || nbEl;
                    rc._target = target;
                    // 位置調整，避免超出視窗
                    const x = e.pageX;
                    const y = e.pageY;
                    rc.style.left = x + 'px';
                    rc.style.top = y + 'px';
                    rc.style.display = 'block';
                    // small delay to allow click to register
                    setTimeout(() => {
                        const rect = rc.getBoundingClientRect();
                        if (rect.right > window.innerWidth) rc.style.left = (x - rect.width) + 'px';
                        if (rect.bottom > window.innerHeight) rc.style.top = (y - rect.height) + 'px';
                    }, 0);
                } else {
                    // 點在其他地方時隱藏
                    const rc = document.getElementById('rc-menu');
                    if (rc) rc.style.display = 'none';
                }
            });

            // 點擊空白處關閉右鍵選單
            document.addEventListener('click', () => {
                const rc = document.getElementById('rc-menu');
                if (rc) rc.style.display = 'none';
            });


            // 展開更多按鈕
            let moreNotebookBtn = document.getElementById('expandNotebooksBtn');
            if (notebooks.length > maxNotebooksShow) {
                if (!moreNotebookBtn) {
                    moreNotebookBtn = document.createElement('button');
                    moreNotebookBtn.id = 'expandNotebooksBtn';
                    moreNotebookBtn.textContent = '展開查看更多筆記本';
                    moreNotebookBtn.className = 'expand-notes-btn';
                    notebookGrid.parentElement.appendChild(moreNotebookBtn);
                }
                moreNotebookBtn.style.display = 'block';
                moreNotebookBtn.style.backgroundColor = '#fff';
                moreNotebookBtn.onclick = () => {
                    renderNotebooks(notebooks);
                    moreNotebookBtn.style.display = 'none';
                };
            } else if (moreNotebookBtn) {
                moreNotebookBtn.style.display = 'none';
            }

            const allNotes = [
                ...notes, // unclassified_notes
                ...notebooks.flatMap(n => n.notes || [])
            ];
            window.allNotebookNotes = notebooks.flatMap(n => n.notes || []);
            initFavorites(allNotes);

        } else {
            console.error("載入失敗：", result.message);
        }
    } catch (error) {
        console.error("連線錯誤：", error);
    }
}


function createNoteElement(noteName) {
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = noteName;

    note.addEventListener('dblclick', () => {
        window.location.href = `edit-note.html?note=${encodeURIComponent(noteName)}`;
    });

    return note;
}
function createFavoriteElement(noteName) {
    const favorite = document.createElement('div');
    favorite.className = 'favorite-note';
    favorite.innerHTML = `
        <i class="fas fa-heart"></i>
        <span>${noteName}</span>
    `;
    favorite.addEventListener('click', () => {
        window.location.href = `edit-note.html?note=${encodeURIComponent(noteName)}`;
    });
    return favorite;
}

function createNotebookElement(notebookName) {
    const notebook = document.createElement('div');
    notebook.className = 'notebook';
    notebook.innerHTML = `
        <span class="notebook-name">${notebookName}</span>
        <hr class="notebook-divider">
        <ul>
            <li>筆記01</li>
            <li>筆記02</li>
            <li>筆記03</li>
        </ul>
    `;
    return notebook;
}

//


function createNoteElement(noteName) {
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = noteName;

    // 允許點擊進入編輯
    note.addEventListener('click', () => {
        window.location.href = `edit-note.html?note=${encodeURIComponent(noteName)}`;
    });

    return note;
}
//


async function initFavorites(allNotes = []) {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser?.u_mail) return;

    try {
        const res = await fetch('api/get-favorites.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                u_mail: currentUser.u_mail,
                item_type: 'note'
            })
        });
        const data = await res.json();
        const favoriteNoteIds = data.favorite_ids || [];

        const favoriteGrid = document.getElementById('myfavorite-grid');
        favoriteGrid.innerHTML = '';

        const matchedNotes = allNotes.filter(note => favoriteNoteIds.includes(note.note_id));

        if (matchedNotes.length === 0) {
            const emptyMessage = document.createElement('p');
            emptyMessage.textContent = '目前沒有最愛筆記';
            favoriteGrid.appendChild(emptyMessage);
        } else {
            matchedNotes.forEach(note => {
                const favoriteElement = document.createElement('div');
                favoriteElement.className = 'favorite-note';
                favoriteElement.innerHTML = `
                    <i class="fas fa-heart" style="color: #e25555; font-size: 16px;"></i>
                    <span>${note.note_name}</span>
                `;
                favoriteElement.addEventListener('click', () => {
                    window.location.href = `edit-note.html?note=${encodeURIComponent(note.note_id)}`;
                });
                favoriteGrid.appendChild(favoriteElement);
            });
        }
    } catch (err) {
        console.error('載入最愛失敗', err);
    }
}

let unclassifiedNotes = [];
let selectedNoteIds = [];
let setTypes = [];
let selectedTypeId = null;
let isEditNotebook = false;

document.addEventListener('DOMContentLoaded', () => {
    // 獲取當前登入的使用者
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    const userEmailElement = document.getElementById('userEmail');
    if (userEmailElement) {
        if (currentUser && currentUser.u_mail) {
            userEmailElement.textContent = currentUser.u_mail;
        } else {
            userEmailElement.textContent = "未登入";
        }
    } else {
        // 如果沒有登入的使用者，重定向到登入頁面
        window.location.href = 'login.html';
    }

    loadNotesFromAPI(); // 呼叫它載入筆記

    window.addEventListener('storage', (event) => {
        if (event.key === 'favorite-updated') {
            console.log("偵測到收藏更新，重新載入 myfavorite 區塊");
            loadNotesFromAPI();
        }
    });



    // 使用者訊息下拉菜單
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
    logoutBtn.addEventListener('click', async () => {
        const ok = await showConfirm('確定要登出嗎？');
        if (ok) {
            localStorage.removeItem('currentUser');
            localStorage.removeItem('activeLink'); // Clear active link on logout
            window.location.href = 'index.html'; // 跳轉到歡迎頁面
        }
    });

    const sidebar = document.querySelector('.sidebar');
    const menuToggle = document.getElementById('menuToggle');
    const viewToggles = document.querySelectorAll('.view-toggle');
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

    // 顯示刪除筆記本的 toast
    const deletedNotebookName = localStorage.getItem('deletedNotebookName');
    if (deletedNotebookName) {
        showToast(`已刪除「${deletedNotebookName}」`);
        localStorage.removeItem('deletedNotebookName');
    }


    document.getElementById("addNoteBtn").addEventListener("click", async () => {
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        try {
            const res = await fetch("api/create-note.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ u_mail: currentUser.u_mail })
            });
            const data = await res.json();
            if (res.ok && data.status === "success") {
                window.location.href = `edit-note.html?note=${encodeURIComponent(data.note_id)}`;
            } else {
                await showDialog("新增筆記失敗：" + (data.message || '請稍後再試'));
            }
        } catch (error) {
            console.error('建立筆記失敗', error);
            await showDialog("新增筆記失敗，請檢查網路後再試");
        }
    });

    document.getElementById("newNoteBtn").addEventListener("click", async (event) => {
        event.preventDefault();
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        try {
            const res = await fetch("api/create-note.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ u_mail: currentUser.u_mail })
            });
            const data = await res.json();
            if (res.ok && data.status === "success") {
                window.location.href = `edit-note.html?note=${encodeURIComponent(data.note_id)}`;
            } else {
                await showDialog("建立筆記失敗：" + (data.message || '請稍後再試'));
            }
        } catch (error) {
            console.error('建立筆記失敗', error);
            await showDialog("建立筆記失敗，請檢查網路後再試");
        }
    });


    document.getElementById('addnotbook').addEventListener('click', () => {
        isEditNotebook = false; // 新增模式
        selectedTypeId = 0;
        window.editingNotebookColor = '';
        window.editingNotebookTypeName = '';
        document.getElementById('addNotebookModal').style.display = 'flex';
        document.getElementById('notebookNameInput').value = '';
        document.querySelector('.modal-content').style.background = typeColorMap[0];
        document.getElementById('type_name').textContent = '# 原始';
        document.getElementById('type_name').style.color = shadeColor(typeColorMap[0], -40);

        // 新增模式時清空已選筆記
        selectedNoteIds = [];
        renderSelectedNotes();
    });


    // 取得 set_type 資料
    async function fetchSetTypes() {
        const res = await fetch('api/get-set-types.php');
        setTypes = await res.json();
    }

    // 顯示選單
    document.getElementById('set_TypeBtn').onclick = async (e) => {
        if (setTypes.length === 0) await fetchSetTypes();
        const menu = document.getElementById('typeSelectMenu');
        menu.innerHTML = `
            <div class="type-select-item" id="customTypeItem">
                <input id="auto_type_color" type="color" value="${window.editingNotebookColor || '#e66465'}">
                <input id="auto_type_input" placeholder="輸入筆記本類型" value="${window.editingNotebookTypeName || ''}">
            </div>
        `;
        setTypes.forEach(type => {
            const item = document.createElement('div');
            item.className = 'type-select-item';
            item.innerHTML = `
            <span class="type-color-dot" style="background:${typeColorMap[type.set_type_id] || '#ccc'}"></span>
            <span>${type.set_type_name}</span>
        `;
            item.onclick = () => {
                selectedTypeId = type.set_type_id;
                document.querySelector('.modal-content').style.background = typeColorMap[selectedTypeId] || '#f0f0f0';
                document.querySelector('#set_TypeBtn img').style.filter = `drop-shadow(0 0 8px ${typeColorMap[selectedTypeId] || '#ccc'})`;
                // 變更 type_name 文字與顏色
                document.getElementById('type_name').textContent = `# ${type.set_type_name}`;
                document.getElementById('type_name').style.color = shadeColor(typeColorMap[selectedTypeId], -40) || '#007be7';
                menu.style.display = 'none';
            };
            menu.appendChild(item);
        });


        // 定位選單
        const btnRect = e.target.getBoundingClientRect();
        menu.style.left = btnRect.left + 'px';
        menu.style.top = (btnRect.bottom + window.scrollY) + 'px';
        menu.style.display = 'block';


        const customTypeColor = document.getElementById('auto_type_color');
        const customTypeInput = document.getElementById('auto_type_input');

        function updateCustomTypeNameColor() {
            selectedTypeId = 'none';
            const customTypeName = customTypeInput.value || '自訂';
            const customColor = customTypeColor.value || '#e66465';
            document.getElementById('type_name').textContent = `# ${customTypeName}`;
            document.getElementById('type_name').style.color = shadeColor(customColor, -40);
            // 你也可以即時改 modal-content 背景
            document.querySelector('.modal-content').style.background = customColor;
            document.querySelector('#set_TypeBtn img').style.filter = `drop-shadow(0 0 8px ${customColor})`;
        }

        // 只在 input 變動時才觸發
        customTypeColor.addEventListener('input', updateCustomTypeNameColor);
        customTypeInput.addEventListener('input', updateCustomTypeNameColor);

    };

    // 點擊外面關閉
    document.addEventListener('click', (e) => {
        const menu = document.getElementById('typeSelectMenu');
        if (!e.target.closest('#set_TypeBtn') && !e.target.closest('#typeSelectMenu')) {
            menu.style.display = 'none';
        }
    });

    document.getElementById('confirmAddNotebook').onclick = async () => {
        const notebookName = document.getElementById('notebookNameInput').value.trim();
        const customColorElem = document.getElementById('auto_type_color');
        const customTypeNameElem = document.getElementById('auto_type_input');
        const customColor = customColorElem ? customColorElem.value : '';
        const customTypeName = customTypeNameElem ? customTypeNameElem.value.trim() : '';

        if (!notebookName) {
            showToast('請輸入筆記本名稱');
            return;
        }
        const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
        if (!currentUser.u_mail) {
            showToast('請先登入！');
            return;
        }

        // 新增/編輯時
        let payload = {
            notebook_name: notebookName,
            u_mail: currentUser.u_mail,
            set_type_id: selectedTypeId, // 這裡 selectedTypeId 必須是 'none' 字串
            color: null,
            auto_type_name: null
        };
        if (selectedTypeId === 'none') {
            payload.color = customColor;
            payload.auto_type_name = customTypeName;
        }

        if (isEditNotebook) {
            // 更新模式
            payload.nb_id = window.editingNotebookId;

            const res = await fetch('api/update-notebook.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            if (data.status === 'success') {
                await fetch('api/move-notes.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        note_ids: selectedNoteIds,
                        nb_id: isEditNotebook ? window.editingNotebookId : newNotebookId,
                        u_mail: currentUser.u_mail
                    })
                });
                showToast('更新成功！');
                document.getElementById('addNotebookModal').style.display = 'none';
                if (typeof loadNotesFromAPI === 'function') loadNotesFromAPI();
            } else {
                showToast('更新失敗 QuQ');
            }
        } else {
            // 新增模式
            const res = await fetch('api/create-notebook.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            if (data.status === 'success') {
                const newNotebookId = data.nb_id;
                await fetch('api/move-notes.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        note_ids: selectedNoteIds,
                        nb_id: newNotebookId,
                        u_mail: currentUser.u_mail
                    })
                });
                showToast('新增成功！');
                document.getElementById('addNotebookModal').style.display = 'none';
                if (typeof loadNotesFromAPI === 'function') loadNotesFromAPI();
            } else {
                showToast('新增失敗 QuQ' + (data.message || ''));
            }
        }
    };

    // 取消
    document.getElementById('cancelAddNotebook').onclick = () => {
        selectedNoteIds = [];
        renderSelectedNotes();
        document.getElementById('addNotebookModal').style.display = 'none';
        document.querySelector('.modal-content').style.background = typeColorMap[0];
    };



    viewToggles.forEach(toggle => {
        toggle.addEventListener('click', (e) => {
            const section = e.target.closest('.section');
            const noteGrid = section.querySelector('.note-grid, .favorite-grid');
            const listIcon = toggle.querySelector('.fa-list');
            const gridIcon = toggle.querySelector('.fa-th-large');

            noteGrid.classList.toggle('list-view');
            listIcon.classList.toggle('active');
            gridIcon.classList.toggle('active');

            if (noteGrid.classList.contains('list-view')) {
                listIcon.style.color = '#7768FF';
                gridIcon.style.color = '#000';
            } else {
                listIcon.style.color = '#000';
                gridIcon.style.color = '#7768FF';
            }
        });
    });


    const trashLink = document.querySelector('.sidebar a[href="trash.html"]');
    trashLink.addEventListener('click', (e) => {
        console.log('跳轉到垃圾桶頁面');
    });

    

    function renameNote(noteElement) {
        const currentName = noteElement.textContent;
        const newName = prompt('請輸入新的筆記名稱：', currentName);
        if (newName && newName.trim() !== '' && newName !== currentName) {
            noteElement.textContent = newName.trim();
            // 顯示 toast 提示
            showToast('已重新命名');
            console.log(`筆記名稱已從 "${currentName}" 更改為 "${newName.trim()}"`);
        }
    }

    async function deleteNote(noteElement) {
        const noteId = noteElement?.dataset?.noteId;
        if (!noteId) {
            await showDialog('找不到筆記 ID，無法刪除');
            return;
        }
        const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');

        const ok = await showConfirm('確定要移至垃圾桶？');
        if (!ok) return;

        try {
            const res = await fetch('api/is-delete.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    item_id: noteId,
                    item_type: 'note',
                    u_mail: currentUser.u_mail || ''
                })
            });
            const data = await res.json();
            if (data.success) {
                showToast('已移至垃圾桶');
                // 重新載入列表或移除 DOM
                if (typeof loadNotesFromAPI === 'function') {
                    loadNotesFromAPI();
                } else {
                    noteElement.remove();
                }
            } else {
                await showDialog('移至垃圾桶失敗：' + (data.message || ''));
            }
        } catch (err) {
            console.error(err);
            await showDialog('移至垃圾桶失敗，請稍後再試');
        }
    }

    if (isLocalStorageAvailable()) {
    } else {
        console.error('localStorage 不可用');
    }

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


    document.getElementById('insert-NoteBtn').onclick = () => {
        const listDiv = document.querySelector('.note-select-list');
        listDiv.innerHTML = '';
        unclassifiedNotes.forEach(note => {
            const item = document.createElement('div');
            item.className = 'note-select-item';
            item.innerHTML = `
                <input type="checkbox" value="${note.note_id}" id="notechk_${note.note_id}" ${selectedNoteIds.includes(note.note_id) ? 'checked' : ''}>
                <label for="notechk_${note.note_id}">${note.note_name || '未命名筆記'}</label>
            `;
            listDiv.appendChild(item);
        });
        document.getElementById('noteSelectModal').style.display = 'flex';
    };

    document.getElementById('noteSelectConfirmBtn').onclick = () => {
        const checkedIds = Array.from(document.querySelectorAll('.note-select-list input[type=checkbox]:checked'))
            .map(chk => chk.value);

        // 累加且去除重複
        selectedNoteIds = Array.from(new Set([...selectedNoteIds, ...checkedIds]));

        renderSelectedNotes();
        document.getElementById('noteSelectModal').style.display = 'none';
    };

    document.getElementById('noteSelectCancelBtn').onclick = () => {
        document.getElementById('noteSelectModal').style.display = 'none';
    };

});

function renderSelectedNotes() {
    const container = document.getElementById('selectedNotesContainer');
    container.innerHTML = '';
    const allNotes = [
        ...unclassifiedNotes,
        ...(window.allNotebookNotes || [])
    ];

    // 這裡改成從 typeColorMap 取預設顏色（你本來是用 modal-content 的 style）
    const modalColor = getComputedStyle(document.querySelector('.modal-content')).backgroundColor;
    const baseColor = rgbToHex(modalColor) || "#f0f0f0";
    const darkColor = shadeColor(baseColor, -20);  // 深一點

    selectedNoteIds.forEach(noteId => {
        const note = allNotes.find(n => n.note_id == noteId);
        if (note) {
            const chip = document.createElement('div');
            chip.className = 'selected-note-chip';
            chip.style.background = darkColor;
            chip.textContent = note.note_name || '未命名筆記';
            container.appendChild(chip);
        }
    });
}

// 將這些函數移到 DOMContentLoaded 外
function isLocalStorageAvailable() {
    try {
        localStorage.setItem('test', 'test');
        localStorage.removeItem('test');
        return true;
    } catch (e) {
        return false;
    }
}

function showToast(msg) {
    const toast = document.getElementById('toastMessage');
    toast.textContent = msg;
    toast.style.display = 'block';
    // 可選：動畫
    toast.style.opacity = '1';
    setTimeout(() => {
        toast.style.transition = 'opacity 0.5s';
        toast.style.opacity = '0';
        setTimeout(() => {
            toast.style.display = 'none';
            toast.style.transition = '';
            toast.style.opacity = '1';
        }, 500);
    }, 2000);
}
