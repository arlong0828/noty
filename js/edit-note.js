var note_object = new Object;
var sub_note_object = new Object;
var now_notebookName = null;
const currentUser = JSON.parse(localStorage.getItem("currentUser") || "{}");

let note = null;

// edit-note.js 中是否有從 URL 解析 note id，例如:
const urlParams = new URLSearchParams(window.location.search);
const noteId = urlParams.get("note");

// 然後使用 fetch/ajax 載入內容，例如
// fetch(`api/get-note.php?note_id=${noteId}`)


if (!currentUser.u_mail) {
    alert("請先登入，找不到使用者資料！");
    window.location.href = "login.html";
    throw new Error("缺少 currentUser.u_mail");
}

function getNoteIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('note');
}

(async function handleShareOnLoad() {
    const params = new URLSearchParams(window.location.search);
    const share = params.get('share');
    const currentUser = JSON.parse(localStorage.getItem('currentUser') || '{}');
    if (share && currentUser?.u_mail) {
        try {
            const form = new URLSearchParams();
            form.append('share', share);
            form.append('u_mail', currentUser.u_mail);
            const res = await fetch('api/accept-share.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: form.toString()
            });
            const data = await res.json();
            if (data.success) {
                showToast('已加入共同編輯');
                // 你可以在這裡啟用協作 UI 標記（例如顯示協作者清單）
                window.isCollaborator = true;
            } else {
                console.warn('accept-share:', data.message);
            }
        } catch (err) { console.error(err); }
    }
})();

function restoreChartsFromEditor() {
    const hiddenInputs = document.querySelectorAll('input[id^="chartData-"]');

    hiddenInputs.forEach(input => {
        const chartData = JSON.parse(input.value);
        const canvasId = input.id.replace('chartData', 'myChart');
        const canvas = document.getElementById(canvasId);
        if (canvas) {
            const ctx = canvas.getContext('2d');
            new Chart(ctx, {
                type: chartData.type || 'bar',
                data: {
                    labels: chartData.labels,
                    datasets: chartData.datasets
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: { display: true },
                        title: { display: true, text: chartData.title || '' }
                    },
                    scales: {
                        x: { title: { display: true, text: chartData.xAxisTitle || '' } },
                        y: { title: { display: true, text: chartData.yAxisTitle || '' } }
                    }
                }
            });
        }
    });
}

// 儲存所有圖表設定進 chartSaveList
function refreshChartSaveList() {
    window.chartSaveList = [];
    document.querySelectorAll('.chart-container canvas').forEach(canvas => {
        const chartInstance = Chart.getChart(canvas.id);
        if (!chartInstance) return;
        window.chartSaveList.push({
            canvasId: canvas.id,
            chartInstance,
            chartData: {
                type: chartInstance.config.type,
                data: chartInstance.config.data,
                options: chartInstance.config.options
            }
        });
    });
}


// 預設樣式
function getDefaultChartOptions(type) {
    if (type === "bar" || type === "line") {
        return {
            responsive: true,
            plugins: {
                legend: { display: true },
                title: { display: true, text: type === 'line' ? "折線圖" : "數量圖" }
            },
            scales: {
                x: { title: { display: true, text: "項目" } },
                y: { beginAtZero: true, title: { display: true, text: "數值" } }
            }
        };
    } else if (type === "pie") {
        return {
            responsive: true,
            plugins: {
                legend: { display: true },
                title: { display: true, text: "圓餅圖" }
            }
        };
    }
    return {};
}

function getSelectedBlocks(editor) {
    const selection = window.getSelection();
    if (!selection.rangeCount) return [];
    const range = selection.getRangeAt(0);

    // 找出所有被選到的 div 或 p
    const blocks = [];
    editor.childNodes.forEach(node => {
        if (node.nodeType === 1 && /^(DIV|P)$/i.test(node.nodeName)) {
            // 檢查 node 是否與 range 有交集
            const nodeRange = document.createRange();
            nodeRange.selectNodeContents(node);
            if (
                range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0 ||
                range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0
            ) {
                return;
            }
            blocks.push(node);
        }
    });
    return blocks;
}

document.addEventListener('DOMContentLoaded', () => {
    // 獲取 URL 參數
    const urlParams = new URLSearchParams(window.location.search);
    const noteId = new URLSearchParams(window.location.search).get("note");
    restoreChartsFromEditor();
    bindChartDropdownEvents();

    if (!currentUser.u_mail) {
        alert("請先登入，找不到使用者資料！");
        window.location.href = "login.html";
        return;
    }

    if (!noteId) {
        alert("無法載入筆記，請檢查 URL 是否正確！");
        window.location.href = "index.html";
        return;
    }

    window.noteDataPromise = fetch("api/get-note.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note_id: noteId, u_mail: currentUser.u_mail })
    })
        .then(res => res.json());

    window.noteDataPromise
        .then(data => {
            if (data.status === 'success') {
                const note = data.note;
                const nameInput = document.getElementById('note_name');
                const bookId = note.book_id;
                loadNotebookList(bookId);
                if (nameInput) nameInput.value = note.note_name;

                const notebookSpan = document.getElementById("notebook_");

                const notebookName = data.notebook_name || "未歸類筆記本";
                notebookSpan.innerHTML = `<i class="fas fa-book"></i> ${notebookName}`;
                loadNotesInThisNotebook(note.book_id, note.note_id);
                const editor = document.getElementById('editor');
                if (!editor) {
                    console.error("找不到 #editor，無法插入筆記內容！");
                    return;
                }

                editor.innerHTML = note.content;

                // 延遲等 DOM 完成後載入圖表
                requestAnimationFrame(() => {
                    const chartsDataDiv = document.getElementById("chartsData");
                    if (!chartsDataDiv) return;

                    try {
                        const charts = JSON.parse(chartsDataDiv.textContent);
                        loadChartsFromData(JSON.stringify(charts));
                    } catch (err) {
                        console.error("chartsData 載入失敗：", err);
                    }
                });


            } else {
                alert('載入失敗：' + data.message);
            }
        })
        .catch(err => console.error('載入錯誤', err));

    const noteTitle = urlParams.get('title');

    // 初始化收藏狀態
    initFavoriteStatus();


    // (function setupRealtime() {
    //     // 請先在頁面載入 socket.io 客戶端：<script src="/socket.io/socket.io.js"></script> 或 CDN
    //     const noteId = new URLSearchParams(window.location.search).get('note');
    //     if (!noteId) return;

    //     // 連到你的 socket server
    //     const socket = io('http://localhost:3000');

    //     socket.emit('join', { noteId, u_mail: currentUser.u_mail });

    //     let lastRemoteTs = 0;
    //     let localIgnore = false;
    //     // debounce helper
    //     function debounce(fn, wait) {
    //         let t = null;
    //         return (...args) => {
    //             clearTimeout(t);
    //             t = setTimeout(() => fn(...args), wait);
    //         };
    //     }

    //     const sendChange = debounce(() => {
    //         if (localIgnore) return;
    //         const content = document.getElementById('editor').innerHTML;
    //         socket.emit('local-change', { noteId, content, ts: Date.now() });
    //     }, 400);

    //     // 監聽 DOM 變更（你也可以 hook existing save/refresh 機制）
    //     const editorEl = document.getElementById('editor');
    //     if (editorEl) {
    //         editorEl.addEventListener('input', () => {
    //             sendChange();
    //         });
    //     }

    //     socket.on('remote-change', ({ content, ts }) => {
    //         // 簡單 LWW：只接受較新的變更
    //         if (!ts || ts <= lastRemoteTs) return;
    //         lastRemoteTs = ts;

    //         // 套用時避免觸發本地再次廣播
    //         localIgnore = true;
    //         const sel = window.getSelection();
    //         // 可先儲存選取範圍（更完整要 map cursor positions）
    //         // 簡單策略：替換內容並嘗試 restore selection
    //         editorEl.innerHTML = content;
    //         // 嘗試恢復 focus
    //         editorEl.focus();
    //         setTimeout(() => { localIgnore = false; }, 100);
    //     });

    //     // optional: on saved notification
    //     socket.on('remote-saved', ({ savedBy }) => {
    //         // showToast(`${savedBy} 已儲存`);
    //     });

    //     // 在成功儲存時也通知 socket server（save handler 中觸發）
    //     window.notifySaved = (noteId) => {
    //         socket.emit('saved', { noteId, savedBy: currentUser.u_mail });
    //     };
    // })();


    //notebook選單
    document.getElementById('select_nb').addEventListener('click', () => {
        const panel = document.getElementById('notebookSelectorPanel');
        panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
        const list = document.getElementById("notebookList");
        if (panel.style.display === "none") {
            list.style.display = "none";
        }
        else {
            list.style.display = "block";
            const currentBookId = new URLSearchParams(window.location.search).get("book_id");
            loadNotebookList(currentBookId);
        }
    });

    let isCreatingNote = false;
    let notebooks = [];
    function loadNotebookList(currentBookId) {
        const currentUser = JSON.parse(localStorage.getItem("currentUser"));
        const userMail = currentUser?.u_mail || "";
        console.log("current_mail", userMail);

        fetch("api/get-all-notebooks.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ u_mail: userMail })
        })
            .then(res => res.json())
            .then(data => {
                const list = document.getElementById("notebookList");

                // ✅ 只有當資料正確才清空與重新渲染
                if (data.status === "success" && Array.isArray(data.notebooks)) {
                    list.innerHTML = ""; // ← 放這裡
                    if (panel.style.display === "none") {
                        list.style.display = "none";
                    } else {
                        list.style.display = "block";
                    }
                    notebooks = data.notebooks;


                    // 插入未歸類筆記本
                    const unclassifiedDiv = document.createElement("div");
                    unclassifiedDiv.className = "pick_allnb_list";
                    unclassifiedDiv.textContent = "未歸類筆記本";
                    unclassifiedDiv.style.cursor = "pointer";
                    if (!currentBookId || currentBookId === "null") {
                        unclassifiedDiv.style.fontWeight = "bold";
                    }
                    unclassifiedDiv.addEventListener("click", () => {
                        if (unclassifiedNotes.length > 0) {
                            window.location.href = `edit-note.html?note=${unclassifiedNotes[0].note_id}`;
                        } else {
                            createNoteInNotebook(null);
                        }
                        updateNotebookName("未歸類筆記本");
                    });
                    list.appendChild(unclassifiedDiv);

                    // 插入 notebook
                    notebooks.forEach(notebook => {
                        const div = document.createElement("div");
                        div.className = "pick_allnb_list";
                        div.textContent = notebook.nb_name;
                        if (notebook.nb_id === currentBookId) {
                            div.style.fontWeight = "bold";
                        }
                        div.style.cursor = "pointer";
                        div.addEventListener("click", async () => {
                            if (isCreatingNote) return;

                            const targetNotebook = notebooks.find(nb => nb.nb_id === notebook.nb_id);
                            if (targetNotebook && Array.isArray(targetNotebook.notes) && targetNotebook.notes.length > 0) {
                                const newUrl = `edit-note.html?note=${targetNotebook.notes[0].note_id}`;
                                if (window.location.href === new URL(newUrl, window.location.origin).href) {
                                    window.location.reload();
                                } else {
                                    window.location.href = newUrl;
                                }
                            } else {
                                isCreatingNote = true;
                                await createNoteInNotebookWithRedirect(notebook.nb_id);
                                isCreatingNote = false;
                            }

                            updateNotebookName(notebook.nb_name);
                        });

                        list.appendChild(div);
                    });


                } else {
                    console.error("⚠️ 筆記本載入失敗，保留原畫面", data);
                }
            });

    }

    async function createNoteInNotebookWithRedirect(newBookId) {
        const currentUser = JSON.parse(localStorage.getItem("currentUser"));
        const userMail = currentUser?.u_mail || "";
        const res = await fetch("api/create-note.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                note_name: "未命名筆記",
                nb_id: newBookId,
                u_mail: userMail
            })
        });
        const data = await res.json();
        if (data.status === "success") {
            window.location.href = `edit-note.html?note=${data.note_id}`;
        } else {
            alert("新增筆記失敗：" + data.message);
        }
    }

    const addBarChartBtn = document.getElementById('addBarChartBtn');
    if (addBarChartBtn) {
        addBarChartBtn.addEventListener('click', () => {
            window.createNewChart({ type: 'bar' });
        });
    }

    const addLineChartBtn = document.getElementById('addLineChartBtn');
    if (addLineChartBtn) {
        addLineChartBtn.addEventListener('click', () => {
            window.createNewChart({ type: 'line' });
        });
    }

    const addPieChartBtn = document.getElementById('addPieChartBtn');
    if (addPieChartBtn) {
        addPieChartBtn.addEventListener('click', () => {
            window.createNewChart({ type: 'pie' });
        });
    }


    //選單-新增筆記本
    document.getElementById('createNotebookBtn').addEventListener('click', async () => {
        const name = document.getElementById("newNotebookInput").value.trim();
        const currentUser = JSON.parse(localStorage.getItem("currentUser"));
        const userMail = currentUser?.u_mail || "";
        const set_type_id = 0; // 預設類型為 0
        if (!name) {
            alert("請輸入筆記本名稱");
            return;
        }

        try {
            const res = await fetch("api/create-notebook.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    notebook_name: name,
                    u_mail: userMail,
                    set_type_id: set_type_id
                })
            });

            const data = await res.json();

            if (data.status === "success" && data.nb_id) {
                document.getElementById("newNotebookInput").value = "";

                // 重新取得 notebooks
                const notebooksRes = await fetch("api/get-all-notebooks.php", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ u_mail: userMail })
                });

                const notebooksData = await notebooksRes.json();

                if (notebooksData.status === "success" && Array.isArray(notebooksData.notebooks)) {
                    const createdNotebook = notebooksData.notebooks.find(nb => nb.nb_id === data.nb_id);
                    console.log("createdNotebook", createdNotebook);
                    console.log("createdNotebook.notes", createdNotebook.notes);

                    if (createdNotebook && createdNotebook.notes && createdNotebook.notes.length > 0) {
                        window.location.href = `edit-note.html?note=${createdNotebook.notes[0].note_id}`;
                    } else {
                        // ➕ 沒有筆記 → 建立新筆記並導向
                        isCreatingNote = true;
                        await createNoteInNotebookWithRedirect(data.nb_id);
                        isCreatingNote = false;
                    }

                    // 更新 notebookList UI
                    await loadNotebookList(data.nb_id);
                } else {
                    alert("無法讀取筆記本列表");
                }

            } else {
                alert("新增筆記本失敗：" + (data.message || "未知錯誤"));
            }
        } catch (err) {
            console.error("發生錯誤", err);
            alert("發生錯誤，請稍後再試");
        }
    });

    //切換筆記本
    function updateNotebookForNote(newBookId, notebookName) {
        const noteId = new URLSearchParams(window.location.search).get("note");
        const bookIdToSend = newBookId === null ? 0 : newBookId;

        fetch("api/update-note-book.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ note_id: noteId, new_book_id: bookIdToSend })
        })
            .then(res => res.json())
            .then(data => {
                if (data.status === "success") {
                    document.getElementById("notebook_").innerHTML = `<i class="fas fa-book"></i> ${notebookName}`;
                    loadNotebookList(newBookId);
                    loadNotesInThisNotebook(newBookId, noteId); // 只載入，不要自動新增
                    panel.style.display = 'none';
                } else {
                    alert(data.message);
                }
            });
    }



    // 列出當前筆記本的所有筆記
    function loadNotesInThisNotebook(bookId, currentNoteId = null) {
        const container = document.getElementById("notesInCurrentBook");
        if (!container) return;
        container.innerHTML = "";

        let notesToShow = [];

        if (bookId) {
            // 如果有選擇筆記本，從 notebooks 中找出符合的 notes
            const targetNotebook = notebooks.find(nb => nb.nb_id === bookId);
            if (targetNotebook && targetNotebook.notes) {
                notesToShow = targetNotebook.notes;
            }
        } else {
            // 如果是未歸類筆記本
            const currentUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
            notesToShow = unclassifiedNotes;

        }
        // ✅ 記錄最後一次所在的筆記本 ID
        localStorage.setItem("lastNotebookId", bookId);


        notesToShow.forEach(note => {
            const noteDiv = document.createElement('div');
            noteDiv.className = 'note-item';
            noteDiv.textContent = note.note_name || "未命名筆記";
            noteDiv.dataset.noteId = note.note_id;

            // 設定按鈕
            const settingBtn = document.createElement('button');
            // 用 icon
            settingBtn.innerHTML = '<i class="fas fa-ellipsis-h"></i>';
            settingBtn.className = 'note-setting-btn';

            // 選單
            const menu = document.createElement('div');
            menu.className = 'note-setting-menu';
            menu.style.display = 'none';
            menu.innerHTML = `
                <div id="copy" class="menu-item" data-action="copy">建立副本</div>
                <div id="move-to-book" class="menu-item" data-action="move-note">移至其他筆記本</div>
                <div id="delete" class="menu-item" data-action="delete">移至垃圾桶</div>
                <div id="show-import" class="menu-item" data-action="ContentBar">重點長條圖</div>
            `;

            // 按鈕點擊顯示/隱藏選單
            settingBtn.onclick = (e) => {
                e.stopPropagation();
                document.querySelectorAll('.note-setting-menu').forEach(m => m.style.display = 'none');

                // 計算按鈕位置
                const rect = settingBtn.getBoundingClientRect();
                const scrollTop = window.scrollY;
                const scrollLeft = window.scrollX;

                document.body.appendChild(menu);
                menu.style.top = `${rect.top + scrollTop}px`;
                menu.style.left = `${(rect.right + scrollLeft) * 1.1}px`;
                menu.style.display = 'block';
            };

            // 點擊其他地方關閉選單
            document.addEventListener('click', () => {
                menu.style.display = 'none';
            });

            noteDiv.appendChild(settingBtn);
            noteDiv.appendChild(menu);

            if (note.note_id === currentNoteId) {
                noteDiv.style.fontWeight = "bold";
                noteDiv.style.color = "#8ec8f8";
            }

            noteDiv.style.cursor = "pointer";
            noteDiv.style.padding = "0px 15px";
            noteDiv.addEventListener("click", () => {
                window.location.href = `edit-note.html?note=${note.note_id}`;
            });

            container.appendChild(noteDiv);

            const moreMenu = noteDiv.querySelector('.note-setting-menu');
            const menuItems = noteDiv.querySelectorAll('.menu-item');

            menuItems.forEach(item => {
                item.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const action = item.dataset.action;
                    const currentUser = JSON.parse(localStorage.getItem("currentUser"));
                    switch (action) {
                        case 'copy':

                            const res = await fetch("api/copy-note.php", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                    note_id: note.note_id,
                                    u_mail: currentUser.u_mail
                                })
                            });
                            const data = await res.json();
                            if (data.status === "success") {
                                window.location.href = `edit-note.html?note=${data.note_id}`;
                            } else {
                                alert("複製失敗：" + data.message);
                            }
                            break;

                        case 'move-note':
                            // 顯示筆記本選擇清單
                            const userMail = currentUser?.u_mail || "";

                            // 獲取所有筆記本
                            const notebookRes = await fetch("api/get-all-notebooks.php", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ u_mail: userMail })
                            });

                            const notebookData = await notebookRes.json();
                            if (notebookData.status === "success" && Array.isArray(notebookData.notebooks)) {
                                const notebooks = notebookData.notebooks;

                                // 顯示 notebook-selector-w
                                showNotebookSelector(moreMenu); // 傳入 note-setting-menu 作為參考位置
                            } else {
                                alert("獲取筆記本失敗：" + notebookData.message);
                            }
                            break;

                        case 'delete':
                            Swal.fire({
                                title: '確定要移至垃圾桶？',
                                text: "此操作可在垃圾桶中復原。",
                                icon: 'warning',
                                showCancelButton: true,
                                confirmButtonColor: '#d33',
                                cancelButtonColor: '#3085d6',
                                confirmButtonText: '確定',
                                cancelButtonText: '取消'
                            }).then(async (result) => {
                                if (result.isConfirmed) {
                                    const currentUser = JSON.parse(localStorage.getItem("currentUser"));
                                    const res = await fetch("api/is-delete.php", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/x-www-form-urlencoded" },
                                        body: new URLSearchParams({
                                            item_id: note.note_id,
                                            item_type: 'note',
                                            u_mail: currentUser.u_mail
                                        })
                                    });

                                    const data = await res.json();
                                    if (data.success) {
                                        Swal.fire('已刪除！', '您的筆記已移至垃圾桶。', 'success').then(async () => {
                                            const nbRes = await fetch("api/get-all-notebooks.php", {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({ u_mail: currentUser.u_mail })
                                            });

                                            const nbData = await nbRes.json();
                                            const notebooksArr = nbData.notebooks || [];
                                            const lastNotebookId = localStorage.getItem("lastNotebookId"); // 讀取最後一次所在的筆記本 ID
                                            let targetNotebook = notebooksArr.find(nb => String(nb.nb_id) === lastNotebookId);

                                            if (!targetNotebook || !Array.isArray(targetNotebook.notes) || targetNotebook.notes.length === 0) {
                                                // 如果當前筆記本沒有筆記，新增一筆新筆記
                                                await createNoteInNotebookWithRedirect(lastNotebookId);
                                            } else {
                                                // 導向當前筆記本的第一筆筆記
                                                const nextNoteId = targetNotebook.notes[0].note_id;
                                                window.location.href = `edit-note.html?note=${nextNoteId}`;
                                            }
                                        });
                                    } else {
                                        Swal.fire('錯誤', '刪除失敗，請稍後再試。', 'error');
                                    }
                                }
                            });
                            break;

                        case 'ContentBar':
                            Contentbar(note.name); // 傳遞 pageName 給 Contentbar
                            break;
                    }
                    moreMenu.classList.remove('show');
                });
            });
        });

    }

    let unclassifiedNotes = [];

    const moreSetBtn = document.getElementById('more-set');
    const nbmenu = document.createElement('div');
    document.body.appendChild(nbmenu);
    nbmenu.className = 'nb-menu';
    nbmenu.innerHTML = `

        <div class="menu-item" data-action="nb-delete">移至垃圾桶</div>
        <div class="menu-item" data-action="nb-rename">重新命名筆記本</div>

    `;

    moreSetBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // 防止事件冒泡
        nbmenu.classList.toggle('show');

        // 動態設置選單位置
        const rect = moreSetBtn.getBoundingClientRect();
        const scrollTop = window.scrollY;
        const scrollLeft = window.scrollX;
        nbmenu.style.top = `${rect.top + scrollTop}px`;
        nbmenu.style.left = `${(rect.right + scrollLeft) * 2.3}px`;
    });

    nbmenu.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation(); // 防止事件冒泡
            const action = item.dataset.action;

            switch (action) {
                case 'nb-delete':
                    Swal.fire({
                        title: '確定要刪除該筆記本及所有筆記？',
                        text: "此操作可在垃圾桶中復原。",
                        icon: 'warning',
                        showCancelButton: true,
                        confirmButtonColor: '#d33',
                        cancelButtonColor: '#3085d6',
                        confirmButtonText: '確定',
                        cancelButtonText: '取消'
                    }).then(async (result) => {
                        if (result.isConfirmed) {
                            const currentUser = JSON.parse(localStorage.getItem("currentUser"));
                            // 取得目前筆記本 ID
                            const notebookSpan = document.getElementById("notebook_");
                            const notebookName = notebookSpan?.textContent.replace(/^\s*[\u{f02d}]*\s*/u, '').trim();
                            const notebookObj = notebooks.find(nb => nb.nb_name === notebookName);
                            if (!notebookObj) {
                                Swal.fire('錯誤', '找不到該筆記本', 'error');
                                return;
                            }
                            const nb_id = notebookObj.nb_id;

                            // 呼叫後端 API 刪除筆記本及所有筆記
                            const res = await fetch("api/is-delete.php", {
                                method: "POST",
                                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                                body: new URLSearchParams({
                                    item_id: nb_id,
                                    item_type: 'notebook',
                                    u_mail: currentUser.u_mail
                                })
                            });
                            const data = await res.json();
                            if (data.success) {
                                // 儲存被刪除的筆記本名稱到 localStorage
                                localStorage.setItem('deletedNotebookName', notebookName);
                                Swal.fire('已刪除！', '該筆記本及所有筆記已移至垃圾桶。', 'success').then(() => {
                                    window.location.href = "notes.html";
                                });
                            } else {
                                Swal.fire('錯誤', '刪除失敗，請稍後再試。', 'error');
                            }
                        }
                    });
                    break;
                case 'nb-rename':
                    break;

            }

            // 隱藏選單
            nbmenu.classList.remove('show');
        });
    });

    // 點擊外部關閉選單
    document.addEventListener('click', () => {
        nbmenu.classList.remove('show');
    });

    function showNotebookSelector(menuElement) {
        const selector = document.createElement('div');
        selector.className = 'notebook-selector-w';
        selector.innerHTML = `
            <div class="selector-header">選擇目標筆記本</div>
            <div class="selector-c">
                ${notebooks.map(nb => `<div class="selector-item" data-nb-id="${nb.nb_id}">${nb.nb_name}</div>`).join('')}
            </div>
        `;

        document.body.appendChild(selector);

        // 動態設置位置
        const menuRect = menuElement.getBoundingClientRect();
        const scrollTop = window.scrollY;
        const scrollLeft = window.scrollX;

        selector.style.top = `${menuRect.top + scrollTop}px`;
        selector.style.left = `${menuRect.right + scrollLeft + 10}px`;

        // 點擊選擇筆記本
        selector.querySelectorAll('.selector-item').forEach(item => {
            item.addEventListener('click', async () => {
                const targetNotebookId = item.dataset.nbId;
                const targetNotebookName = item.textContent;

                if (targetNotebookId) {
                    const noteId = new URLSearchParams(window.location.search).get("note");
                    const currentUser = JSON.parse(localStorage.getItem("currentUser"));

                    try {
                        const res = await fetch("api/move-notes.php", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                note_ids: [noteId],
                                nb_id: targetNotebookId,
                                u_mail: currentUser.u_mail
                            })
                        });

                        const data = await res.json();
                        if (data.status === "success") {
                            showToast(`筆記已移動到筆記本：${targetNotebookName}`);
                            selector.remove();
                            // 更新筆記本名稱顯示
                            document.getElementById("notebook_").innerHTML = `<i class="fas fa-book"></i> ${targetNotebookName}`;
                            // 導向到移動的筆記本
                            window.location.href = `edit-note.html?note=${noteId}`;
                        } else {
                            showToast(`移動失敗：${data.message}`);
                        }
                    } catch (err) {
                        console.error("移動筆記失敗：", err);
                        showToast("移動筆記時發生錯誤，請稍後再試！");
                    }
                }
            });
        });

        // 點擊外部關閉選擇器
        document.addEventListener('click', function closeSelector(e) {
            if (!selector.contains(e.target) && !menuElement.contains(e.target)) {
                selector.remove();
                document.removeEventListener('click', closeSelector);
            }
        });
    }

    // 綁定到 note-setting-menu 的移動邏輯
    document.querySelectorAll('.note-setting-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = btn.nextElementSibling; // note-setting-menu
            menu.style.display = 'block';

            // 顯示 notebook-selector-w
            showNotebookSelector(menu);
        });
    });

    async function loadNotebooksAndNotes() {
        try {
            const currentUser = JSON.parse(localStorage.getItem('currentUser'));
            if (!currentUser || !currentUser.u_mail) {
                console.warn("⚠️ 無法取得使用者資料");
                return;
            }

            const result = window.noteDataPromise
                ? await window.noteDataPromise
                : await fetch('api/get-note.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        note_id: noteId,
                        u_mail: currentUser.u_mail
                    })
                }).then(response => response.json());

            if (result.status === "success") {
                let note = result.note;
                notebooks = result.notebooks || [];
                unclassifiedNotes = result.unclassified_notes || [];

                renderNotebookDropdown();

                const currentNoteId = new URLSearchParams(window.location.search).get('note');
                if (currentNoteId) {
                    let foundNotebook = null;
                    for (const notebook of notebooks) {
                        if (notebook.notes.some(n => n.note_id === currentNoteId)) {
                            foundNotebook = notebook;
                            break;
                        }
                    }
                    if (foundNotebook) {
                        loadNotesInThisNotebook(foundNotebook.nb_id, currentNoteId);
                        updateNotebookName(foundNotebook.nb_name);
                    } else {
                        loadNotesInThisNotebook(null, currentNoteId);
                        updateNotebookName("未歸類筆記本");
                    }
                } else {
                    loadNotesInThisNotebook(null);
                    updateNotebookName("未歸類筆記本");
                }


                note = result.note;
                const favoriteBtn = document.getElementById('favoriteBtn');
                const currentUser = JSON.parse(localStorage.getItem('currentUser'));

                if (note && favoriteBtn && currentUser?.u_mail) {
                    try {
                        const res = await fetch('api/check-favorite.php', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                u_mail: currentUser.u_mail,
                                item_type: 'note',
                                item_id: note.note_id
                            })
                        });
                        const result = await res.json();
                        const isFavorite = result.is_favorite === true;

                        favoriteBtn.innerHTML = '';
                        const icon = document.createElement('i');

                        if (isFavorite) {
                            icon.classList.add('fas', 'fa-heart', 'active');
                            favoriteBtn.setAttribute('title', '點擊可移除最愛');
                        } else {
                            icon.classList.add('far', 'fa-heart');
                            favoriteBtn.setAttribute('title', '點擊可加入最愛');
                        }

                        favoriteBtn.appendChild(icon);

                        // 先移除舊事件再加新事件
                        favoriteBtn.onclick = null;
                        favoriteBtn.onclick = async () => {

                            function showFavoriteNotification(message) {
                                let notif = document.getElementById('favorite-notification');
                                if (!notif) {
                                    notif = document.createElement('div');
                                    notif.id = 'favorite-notification';
                                    notif.style.position = 'fixed';
                                    notif.style.bottom = '20px';
                                    notif.style.right = '20px';
                                    notif.style.background = 'rgba(0,0,0,0.7)';
                                    notif.style.color = 'white';
                                    notif.style.padding = '10px 20px';
                                    notif.style.borderRadius = '5px';
                                    notif.style.zIndex = '1000';
                                    notif.style.fontSize = '16px';
                                    notif.style.opacity = '0';
                                    notif.style.transition = 'opacity 0.3s';
                                    document.body.appendChild(notif);
                                }
                                notif.textContent = message;
                                notif.style.opacity = '1';
                                setTimeout(() => {
                                    notif.style.opacity = '0';
                                }, 1800);
                            }

                            try {
                                // 執行切換最愛
                                await fetch('api/toggle-favorite.php', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        u_mail: currentUser.u_mail,
                                        item_type: 'note',
                                        item_id: note.note_id
                                    })
                                });

                                // 切換後重新查詢最愛狀態
                                const checkRes = await fetch('api/check-favorite.php', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        u_mail: currentUser.u_mail,
                                        item_type: 'note',
                                        item_id: note.note_id
                                    })
                                });
                                const checkResult = await checkRes.json();
                                const isFavorite = checkResult.is_favorite === true;

                                favoriteBtn.innerHTML = '';
                                const newIcon = document.createElement('i');
                                if (isFavorite) {
                                    newIcon.classList.add('fas', 'fa-heart', 'active');
                                    favoriteBtn.setAttribute('title', '點擊可移除最愛');
                                    showFavoriteNotification('已加入最愛');
                                } else {
                                    newIcon.classList.add('far', 'fa-heart');
                                    favoriteBtn.setAttribute('title', '點擊可加入最愛');
                                    showFavoriteNotification('已從最愛中移除');
                                }
                                favoriteBtn.appendChild(newIcon);

                                favoriteBtn.title = favoriteBtn.getAttribute('title');
                            } catch (e) {
                                console.error('切換我的最愛失敗', e);
                            }
                        };
                    } catch (err) {
                        console.error('讀取我的最愛失敗', err);
                    }
                }



            } else {
                console.error("載入失敗:", result.message);
            }

            if (result.status === "success") {
                notebooks = result.notebooks || [];
                unclassifiedNotes = result.unclassified_notes || [];

                renderNotebookDropdown();

                // 取得 URL 裡面的 note_id
                const urlParams = new URLSearchParams(window.location.search);
                const currentNoteId = urlParams.get('note');

                if (currentNoteId) {
                    let foundNotebook = null;

                    // 🔥 注意！遍歷 notebooks，每個 notebook 的 notes 來找
                    for (const notebook of notebooks) {
                        if (notebook.notes.some(n => n.note_id === currentNoteId)) {
                            foundNotebook = notebook;
                            break;
                        }
                    }

                    if (foundNotebook) {
                        loadNotesInThisNotebook(foundNotebook.nb_id, currentNoteId);
                        updateNotebookName(foundNotebook.nb_name);
                    } else {
                        // 真正找不到，才當未分類
                        loadNotesInThisNotebook(null, currentNoteId);
                        updateNotebookName("未歸類筆記本");
                    }
                } else {
                    // 沒有指定 note_id 預設顯示未分類
                    loadNotesInThisNotebook(null);
                    updateNotebookName("未歸類筆記本");
                }
            } else {
                console.error("載入失敗:", result.message);
            }
        } catch (err) {
            console.error("連線失敗:", err);
        }

    }


    function updateNotebookName(name) {
        const notebookSpan = document.getElementById('notebook_');
        if (!notebookSpan) return;
        const icon = notebookSpan.querySelector('i');
        notebookSpan.innerHTML = '';
        if (icon) notebookSpan.appendChild(icon);
        notebookSpan.append(' ' + name);
    }


    function createNoteInNotebook(newBookId) {
        const currentUser = JSON.parse(localStorage.getItem("currentUser"));
        const userMail = currentUser?.u_mail || "";
        fetch("api/create-note.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                note_name: "未命名筆記",
                nb_id: newBookId,
                u_mail: userMail
            })
        })
            .then(res => res.json())
            .then(data => {
                if (data.status === "success") {
                    loadNotesInThisNotebook(newBookId, data.note_id);
                } else {
                    alert("新增筆記失敗：" + data.message);
                }
            });
    }

    // 頁面載入時執行
    loadNotebooksAndNotes();

    function renderNotebookDropdown() {
        const panel = document.getElementById("notebookList");
        panel.innerHTML = '';
        const notebookSpan = document.getElementById('notebook_');
        const icon = notebookSpan.querySelector('i');

        // 插入未分類筆記本
        const unclassifiedBtn = document.createElement("div");
        unclassifiedBtn.textContent = "未歸類筆記本";
        unclassifiedBtn.className = "pick_allnb_list";
        unclassifiedBtn.style.cursor = "pointer";
        unclassifiedBtn.addEventListener('click', () => {
            if (!unclassifiedNotes || unclassifiedNotes.length === 0) {
                createNoteInNotebook(null);
            } else {
                loadNotesInThisNotebook(null);
            }
            panel.style.display = 'none';
            notebookSpan.innerHTML = '';
            notebookSpan.appendChild(icon);
            notebookSpan.append(' 未歸類筆記本');
        });
        panel.appendChild(unclassifiedBtn);

        // 插入一般筆記本
        notebooks.forEach(notebook => {
            const btn = document.createElement("div");
            btn.className = "pick_allnb_list";
            btn.textContent = notebook.nb_name;
            btn.dataset.bookId = notebook.nb_id;
            btn.style.cursor = "pointer";
            btn.addEventListener('click', () => {
                // 切換到新筆記本時，若該筆記本沒有筆記，則自動新增一個新筆記
                if (!notebook.notes || notebook.notes.length === 0) {
                    createNoteInNotebook(notebook.nb_id);
                    // 新增後自動 reload 筆記本內容
                    setTimeout(() => {
                        loadNotesInThisNotebook(notebook.nb_id);
                    }, 300);
                } else {
                    loadNotesInThisNotebook(notebook.nb_id);
                }
                panel.style.display = 'none';
                notebookSpan.innerHTML = '';
                notebookSpan.appendChild(icon);
                notebookSpan.append(' ' + notebook.nb_name);
            });
            panel.appendChild(btn);
        });

    }


    const noteNameInput = document.getElementById("note_name");
    if (noteNameInput) {
        noteNameInput.addEventListener("input", () => {
            const noteId = new URLSearchParams(window.location.search).get("note");
            const newName = noteNameInput.value.trim();
            const notesList = document.getElementById("notesInCurrentBook");

            if (!notesList) return;

            const noteItems = notesList.querySelectorAll(".note-item");

            noteItems.forEach(item => {
                if (item.dataset.noteId === noteId) {
                    item.textContent = newName || "未命名筆記";
                    item.style.fontWeight = "bold";
                    item.style.color = "#8ec8f8";
                }
            });
        });
    }



    const panel = document.getElementById('notebookSelectorPanel');
    const toggleBtn = document.getElementById('select_nb');
    // 點擊其他地方時關閉筆記本選單
    document.addEventListener('click', function (event) {
        if (!panel.contains(event.target) && !toggleBtn.contains(event.target)) {
            panel.style.display = 'none';
        }
    });


    document.querySelector('.nb_add-btn')?.addEventListener('click', async () => {
        const currentUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        const userMail = currentUser?.u_mail;
        const currentNoteId = new URLSearchParams(window.location.search).get("note");

        if (!userMail) {
            alert("使用者未登入");
            return;
        }

        // 嘗試取得目前筆記所屬的 book_id
        let currentBookId = null;
        const currentNotebook = notebooks.find(nb =>
            Array.isArray(nb.notes) && nb.notes.some(n => n.note_id === currentNoteId)
        );
        if (currentNotebook) {
            currentBookId = currentNotebook.nb_id;
        }

        const res = await fetch('api/edit-addnote.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ u_mail: userMail, nb_id: currentBookId })
        });

        const result = await res.json();
        if (result.status === "success") {
            window.location.href = `edit-note.html?note=${result.note_id}`;
        } else {
            alert("新增筆記失敗：" + result.message);
        }
    });


    const saveBtn = document.getElementById("save_note");
    if (saveBtn) {
        saveBtn.addEventListener("click", () => {
            const editor = document.getElementById("editor");
            const noteId = new URLSearchParams(window.location.search).get("note");
            const noteName = document.getElementById("note_name").value;
            const currentUser = JSON.parse(localStorage.getItem("currentUser"));
            if (!editor) return;

            refreshChartSaveList();

            const json = JSON.stringify(window.chartSaveList.map(c => ({
                id: c.canvasId,
                type: c.chartInstance.config.type,
                data: c.chartInstance.config.data,
                options: c.chartInstance.config.options
            })));
            const escaped = json.replace(/</g, "\\u003c");
            document.querySelector('#chartsData')?.remove();

            const fullContent = editor.innerHTML + `<div id="chartsData" style="display:none">${escaped}</div>`;

            fetch("api/save-note.php", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    note_id: noteId,
                    note_name: noteName,
                    content: fullContent,
                    u_mail: currentUser?.u_mail || ""
                })
            })
                .then(res => res.json())
                .then(data => {
                    if (data.status === "success") alert("儲存成功！");
                    else alert("儲存失敗：" + data.message);
                });
        });
    }

    window.createNewChart = createNewChart;


    // 如果有登入的使用者，更新使用者名稱
    if (currentUser) {
        const usernameElement = document.getElementById('username');
        if (usernameElement && currentUser.u_mail) {
            usernameElement.textContent = currentUser.u_mail;
        }
    } else {
        // 如果沒有登入的使用者，重定向到登入頁面
        window.location.href = 'login.html';
    }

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

    const logoutBtn = document.getElementById('logoutBtn');
    logoutBtn.addEventListener('click', () => {
        if (confirm('確定要登出嗎？')) {
            localStorage.removeItem('currentUser');
            window.location.href = 'index.html';
        }
    });

    const toolBtns = document.querySelectorAll('.tool-btn');

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition;
    let isRecording = false;

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = 'zh-TW';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.addEventListener('end', () => {
            if (isRecording) {
                recognition.start();
            }
        });

        recognition.addEventListener('error', (event) => {
            console.error("Speech recognition error:", event.error);
        });
    } else {
        alert('抱歉，您的瀏覽器不支援語音辨識功能。');
    }


    function handleSpeechResult(transcript) {
        return transcript
            .replace(/逗號/g, '，')
            .replace(/句號/g, '。')
            .replace(/問號/g, '？')
            .replace(/驚嘆號/g, '！')
            .replace(/頓號/g, '、')
            .replace(/分號/g, '；')
            .replace(/冒號/g, '：')
            .replace(/上引號/g, '「')
            .replace(/下引號/g, '」')
            .replace(/破折號/g, '──')
            .replace(/省略號/g, '……')
            .replace(/左括弧/g, '（')
            .replace(/右括弧/g, '）');
    }

    let lastRange = null;
    const editor = document.getElementById('editor');

    editor.addEventListener('mouseup', saveRange);
    editor.addEventListener('keyup', saveRange);
    editor.addEventListener('focus', saveRange);

    function saveRange() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            lastRange = selection.getRangeAt(0).cloneRange();
        }
    }

    recognition.onresult = (event) => {
        let transcript = '';
        // 只取本次 event 的最後一個結果
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
                transcript += handleSpeechResult(event.results[i][0].transcript);
            }
        }
        if (!transcript) return;

        if (lastRange) {
            lastRange.deleteContents();
            lastRange.insertNode(document.createTextNode(transcript));
            lastRange.collapse(false);
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(lastRange);
        } else {
            editor.appendChild(document.createTextNode(transcript));
        }
    };


    recognition.onend = () => {
        if (isListening) {
            recognition.start();
        }
    };

    recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);

        if (isRecording && (event.error === 'no-speech' || event.error === 'audio-capture' || event.error === 'network')) {
            recognition.stop();
            setTimeout(() => {
                recognition.start();
            }, 100); // 延遲一點點再重新啟動
        }
    };

    toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tool = btn.getAttribute('data-tool');
            let message = '';

            switch (tool) {
                case 'speech-to-text':
                    if (!SpeechRecognition) {
                        alert('抱歉，您的瀏覽器不支援語音辨識功能。');
                        return;
                    }

                    const speechBtn = btn;

                    if (isRecording) {
                        recognition.stop();
                        isRecording = false;
                        speechBtn.style.backgroundColor = '';
                        speechBtn.style.color = '';
                        speechBtn.innerHTML = '<i class="fas fa-microphone"></i> 語音轉文字';

                        // 顯示停止錄音訊息
                        const stopMessage = document.createElement('div');
                        stopMessage.className = 'chat-message ai';
                        stopMessage.textContent = '錄音已停止';

                    } else {
                        recognition.start();
                        isRecording = true;
                        speechBtn.style.backgroundColor = '#779799';
                        speechBtn.style.color = 'black';
                        speechBtn.innerHTML = '<i class="fas fa-stop"></i> ( 辨識中，再按一次取消。 )';

                        // 顯示開始錄音訊息
                        const startMessage = document.createElement('div');
                        startMessage.className = 'chat-message ai';
                        startMessage.textContent = '開始錄音，請說話...';
                    }
                    break;

                case 'create-summary':
                    message = '正在搜尋相關資訊，請稍候...';
                    break;
                    showAIOutput(output);


            }

            // 創建並顯示對話消息
            if (message) {
                const chatMessages = document.getElementById('chatMessages');
                const messageDiv = document.createElement('div');
                messageDiv.className = 'chat-message ai';
                messageDiv.textContent = message;
                chatMessages.appendChild(messageDiv);

                // 自動滾動到最新消息
                chatMessages.scrollTop = chatMessages.scrollHeight;

                // 添加打字指示器
                const typingIndicator = document.createElement('div');
                typingIndicator.className = 'typing-indicator';
                typingIndicator.innerHTML = '<span></span><span></span><span></span>';
                chatMessages.appendChild(typingIndicator);

                // 模擬回應延遲
                setTimeout(() => {
                    // 移除打字指示器
                    typingIndicator.remove();

                    // 添加回應消息
                    const responseDiv = document.createElement('div');
                    responseDiv.className = 'chat-message ai';
                    responseDiv.textContent = `已完成${btn.textContent}的處理`;
                    chatMessages.appendChild(responseDiv);

                    // 再次滾動到最新消息
                    chatMessages.scrollTop = chatMessages.scrollHeight;
                }, 2000);
            }



        });
    });

    function showAIOutput(message) {
        const aiOutput = document.getElementById('ai-output');
        aiOutput.textContent = message;
        aiOutput.classList.remove('hide');
        aiOutput.classList.add('show');
        setTimeout(() => {
            aiOutput.classList.remove('show');
            aiOutput.classList.add('hide');
        }, 3000);
    }

    // 文字對齊功能
    const alignBtns = document.querySelectorAll('.text-align button');

    alignBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const align = btn.dataset.align; // left, center, right, justify
            const selection = window.getSelection();
            if (!selection.rangeCount) return;
            const range = selection.getRangeAt(0);

            const blocks = getSelectedBlocks(editor);

            // 只針對現有 block 設定對齊，不包新 div
            if (blocks.length) {
                blocks.forEach(block => {
                    block.style.textAlign = align;
                    if (align === 'justify') {
                        block.style.textJustify = 'inter-ideograph';
                    } else {
                        block.style.textJustify = '';
                    }
                });
            } else {
                // 沒選取內容，對當前行處理
                let node = selection.anchorNode;
                while (node && node !== editor && !/^(DIV|P)$/i.test(node.nodeName)) {
                    node = node.parentNode;
                }
                if (node && node.style) node.style.textAlign = align;
            }
            updateAlignActive();
        });
    });

    function changeIndent(delta) {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        const range = selection.getRangeAt(0);

        // 找到所有被選到的 block（div/p），如果沒有則用當前行
        let blocks = getSelectedBlocks(editor);
        if (!blocks.length) {
            let node = selection.anchorNode;
            while (node && node !== editor && !/^(DIV|P)$/i.test(node.nodeName)) {
                node = node.parentNode;
            }
            if (node && node.style) blocks = [node];
        }

        blocks.forEach(block => {
            let ml = parseInt(block.style.marginLeft || 0, 10);
            ml = isNaN(ml) ? 0 : ml;
            ml = Math.max(0, ml + delta);
            block.style.marginLeft = ml ? ml + 'px' : '';
        });
    }

    document.getElementById('increaseIndentBtn').onclick = () => changeIndent(32);
    document.getElementById('decreaseIndentBtn').onclick = () => changeIndent(-32);

    function updateAlignActive() {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;

        let node = selection.anchorNode;
        while (node && node !== editor && !/^(DIV|P)$/i.test(node.nodeName)) {
            node = node.parentNode;
        }
        let align = 'left';
        if (node && node.style && node.style.textAlign) {
            align = node.style.textAlign;
        }

        alignBtns.forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.align === align) {
                btn.classList.add('active');
            }
        });
    }

    alignBtns.forEach(btn => {
        if (btn.dataset.align === 'left') btn.classList.add('active');
    });

    editor.addEventListener('keyup', updateAlignActive);
    editor.addEventListener('mouseup', updateAlignActive);
    editor.addEventListener('click', updateAlignActive);

    // 文本编輯功能
    const textStyleBtns = document.querySelectorAll('.text-style button');
    const fontFamily = document.getElementById('font-family');
    const fontColor = document.getElementById('font-color');
    const fontSize = document.getElementById('font-size');
    const customFontSize = document.getElementById('custom-font-size');


    textStyleBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const style = btn.getAttribute('data-style');
            document.execCommand(style, false, null);
        });
    });

    fontFamily.addEventListener('change', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) {
            alert('請先選取要更改的文字');
            return;
        }

        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            alert('請先選取要更改的文字');
            return;
        }

        const span = document.createElement('span');
        span.style.fontFamily = fontFamily.value;
        span.appendChild(range.extractContents());
        range.insertNode(span);
    });

    fontColor.addEventListener('input', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) {
            alert('請先選取要更改的文字');
            return;
        }

        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            alert('請先選取要更改的文字');
            return;
        }
        const selectedContent = range.extractContents();
        const tempDiv = document.createElement("div");
        tempDiv.appendChild(selectedContent);
        const span = document.createElement('span');
        const plainText = tempDiv.innerText || tempDiv.textContent;


        span.style.color = fontColor.value;
        span.textContent = plainText;
        range.insertNode(span);
    });


    let lastSelection = null;

    editor.addEventListener('mouseup', () => {
        const selection = window.getSelection();
        if (selection.rangeCount > 0 && !selection.getRangeAt(0).collapsed) {
            lastSelection = selection.getRangeAt(0).cloneRange();
        }
    });
    fontSize.addEventListener('change', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) {
            alert('請先選取要更改的文字');
            return;
        }

        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            alert('請先選取要更改的文字');
            return;
        }

        const size = fontSize.value === 'custom' ? customFontSize.value : fontSize.value;
        if (!size) {
            alert('請輸入有效的字體大小');
            return;
        }

        applyFontSize(size, range);
    });

    customFontSize.addEventListener('change', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) {
            alert('請先選取要更改的文字');
            return;
        }

        const range = selection.getRangeAt(0);
        if (range.collapsed) {
            alert('請先選取要更改的文字');
            return;
        }

        const size = customFontSize.value;
        if (!size) {
            alert('請輸入有效的字體大小');
            return;
        }

        applyFontSize(size, range);
    });

    function applyFontSize(size, range) {
        document.execCommand('fontSize', false, '7');
        const fontElements = document.querySelectorAll('font[size="7"]');
        fontElements.forEach((el) => {
            el.style.fontSize = `${size}px`;
            el.removeAttribute('size');
        });

        console.log('字體大小已更改');
    }


    // 初始化收藏狀態
    function initFavoriteStatus() {
        const favoriteBtn = document.getElementById('favoriteBtn');
        if (!favoriteBtn) return; // 如果找不到按鈕，直接返回

        const urlParams = new URLSearchParams(window.location.search);
        const noteTitle = urlParams.get('title');

        if (noteTitle) {
            const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
            const isFavorite = favorites.includes(noteTitle);

            if (isFavorite) {
                favoriteBtn.classList.add('active');
                favoriteBtn.innerHTML = '<i class="fas fa-heart"></i>';
            } else {
                favoriteBtn.classList.remove('active');
                favoriteBtn.innerHTML = '<i class="far fa-heart"></i>';
            }
        }
    }

    const fontSizeInput = document.getElementById('font-size');
    const noteContent = document.querySelector('.note-content');

    fontSizeInput.addEventListener('input', function () {
        const fontSize = this.value;
        noteContent.style.fontSize = `${fontSize}px`;
    });


    // 調整行距
    const lineHeightBtn = document.getElementById('lineHeightBtn');
    const lineHeightDropdown = document.getElementById('lineHeightDropdown');

    // 點擊按鈕顯示/隱藏 dropdown-content
    lineHeightBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        lineHeightDropdown.style.display =
            lineHeightDropdown.style.display === 'block' ? 'none' : 'block';
    });

    // 點擊外部自動關閉
    document.addEventListener('click', function (e) {
        if (!lineHeightDropdown.contains(e.target) && e.target !== lineHeightBtn) {
            lineHeightDropdown.style.display = 'none';
            lineHeightBtn.classList.remove('active');
        }
    });

    // 圖片
    document.getElementById('insertImageBtn').addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = e => {
            const file = e.target.files[0];
            if (file) {
                insertImage(file);

            }
        };
        input.click();
    });

    function insertImage(file) {
        const reader = new FileReader();
        reader.onload = function (e) {
            const img = document.createElement('img');
            img.src = e.target.result;
            img.style.maxWidth = '100%';
            img.style.height = 'auto';
            img.style.display = 'block';

            const imageContainer = document.createElement('div');
            imageContainer.className = 'image-container';
            imageContainer.style.position = 'relative';
            imageContainer.style.display = 'inline-block';
            imageContainer.style.margin = '10px';
            imageContainer.style.cursor = 'move';
            imageContainer.dataset.layout = 'inline';

            const hr = document.createElement('hr');
            hr.style.marginTop = '10px';
            imageContainer.appendChild(hr);

            // 調整大小的控制器
            const resizeHandle = document.createElement('div');
            resizeHandle.className = 'resize-handle';
            resizeHandle.innerHTML = '<i class="fas fa-expand-arrows-alt"></i>';
            resizeHandle.style.position = 'absolute';
            resizeHandle.style.bottom = '5px';
            resizeHandle.style.right = '5px';
            resizeHandle.style.width = '24px';
            resizeHandle.style.height = '24px';
            resizeHandle.style.backgroundColor = 'rgba(236, 231, 231, 0.95)';
            resizeHandle.style.borderRadius = '50%';
            resizeHandle.style.cursor = 'se-resize';
            resizeHandle.style.display = 'flex';
            resizeHandle.style.alignItems = 'center';
            resizeHandle.style.justifyContent = 'center';
            resizeHandle.style.zIndex = '1000';
            resizeHandle.style.transition = 'background-color 0.3s';

            resizeHandle.addEventListener('mouseover', () => {
                resizeHandle.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
            });

            resizeHandle.addEventListener('mouseout', () => {
                resizeHandle.style.backgroundColor = 'rgba(236, 231, 231, 0.95)';
            });

            imageContainer.appendChild(img);
            imageContainer.appendChild(resizeHandle);

            // 插入到編輯器
            const selection = window.getSelection();
            if (selection.rangeCount > 0) {
                const range = selection.getRangeAt(0);
                range.insertNode(imageContainer);
                range.collapse(false);

                // 在圖片下方插入空段落，空出一行，方便繼續打字
                const emptyParagraph = document.createElement('p');
                emptyParagraph.innerHTML = '<br>';
                range.insertNode(emptyParagraph);

                // 將游標移到空段落內
                const newRange = document.createRange();
                newRange.setStart(emptyParagraph, 0);
                newRange.collapse(true);
                selection.removeAllRanges();
                selection.addRange(newRange);
            }

            setupResizeFunction(img, resizeHandle);
            setupDragFunction(imageContainer, resizeHandle);
        };
        reader.readAsDataURL(file);
    }

    // 調整大小
    function setupResizeFunction(img, resizeHandle) {
        let isResizing = false;
        let startX, startY, startWidth, startHeight;

        resizeHandle.addEventListener('mousedown', function (e) {
            isResizing = true;
            startX = e.clientX;
            startY = e.clientY;
            startWidth = img.offsetWidth;
            startHeight = img.offsetHeight;
            e.preventDefault();
            e.stopPropagation();

            // 滑鼠控制圖片位置
            const overlay = document.createElement('div');
            overlay.id = 'resize-overlay';
            overlay.style.position = 'fixed';
            overlay.style.top = '0';
            overlay.style.left = '0';
            overlay.style.width = '100%';
            overlay.style.height = '100%';
            overlay.style.zIndex = '9999';
            overlay.style.cursor = 'se-resize';
            document.body.appendChild(overlay);

            // 滑鼠取消控制圖片位置
            function onMouseMove(e) {
                if (!isResizing) return;

                const deltaX = e.clientX - startX;
                const deltaY = e.clientY - startY;

                // 保持圖片比例
                const ratio = startHeight / startWidth;
                const newWidth = Math.max(50, startWidth + deltaX);
                const newHeight = newWidth * ratio;

                img.style.width = `${newWidth}px`;
                img.style.height = `${newHeight}px`;
            }

            function onMouseUp() {
                isResizing = false;
                document.body.removeChild(overlay);
            }

            overlay.addEventListener('mousemove', onMouseMove);
            overlay.addEventListener('mouseup', onMouseUp);
        });
    }

    // 拖動
    function setupDragFunction(imageContainer, resizeHandle) {
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        imageContainer.addEventListener('mousedown', function (e) {

            if (e.target === resizeHandle) return;

            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            initialLeft = parseInt(imageContainer.style.left) || 0;
            initialTop = parseInt(imageContainer.style.top) || 0;

            function onMouseMove(e) {
                if (!isDragging) return;
                const deltaX = e.clientX - startX;
                const deltaY = e.clientY - startY;
                imageContainer.style.left = initialLeft + deltaX + 'px';
                imageContainer.style.top = initialTop + deltaY + 'px';
            }

            function onMouseUp() {
                isDragging = false;
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseUp);
            }

            document.addEventListener('mousemove', onMouseMove);
            document.addEventListener('mouseup', onMouseUp);
        });
    }

    // 表格
    document.getElementById('insertTableBtn').addEventListener('click', () => {
        const rows = parseInt(prompt('請輸入表格的列數:', '2'), 10);
        const cols = parseInt(prompt('請輸入表格的欄數:', '2'), 10);

        if (isNaN(rows) || isNaN(cols) || rows <= 0 || cols <= 0) {
            alert('請輸入有效的數字！');
            return;
        }

        insertTable(rows, cols);
    });
    function insertTable(rows, cols) {
        const table = document.createElement('table');
        table.style.borderCollapse = 'collapse';
        table.style.margin = '10px 0';
        table.style.width = '100%';

        for (let i = 0; i < rows; i++) {
            const tr = document.createElement('tr');
            for (let j = 0; j < cols; j++) {
                const td = document.createElement('td');
                td.style.border = '1px solid #ccc';
                td.style.padding = '8px';
                td.style.minWidth = '50px';
                td.contentEditable = 'true';
                td.innerHTML = '&nbsp;';
                tr.appendChild(td);
            }
            table.appendChild(tr);
        }

        // 插入表格到游標處
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            range.collapse(false);
            range.insertNode(table);

            const spacer = document.createElement('p');
            spacer.innerHTML = '<br>';
            table.after(spacer);

            const newRange = document.createRange();
            newRange.setStart(spacer, 0);
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
        }
    }

    // 插入分隔線
    document.getElementById('insertLineBtn').addEventListener('click', function () {
        const hr = document.createElement('hr');
        const editor = document.getElementById('editor');

        editor.appendChild(hr);

        // 新增一個空的段落或文字區塊
        const newParagraph = document.createElement('p');
        newParagraph.innerHTML = '<br>';
        editor.appendChild(newParagraph);

        // 將游標聚焦到新段落
        const range = document.createRange();
        const selection = window.getSelection();
        range.setStart(newParagraph, 0);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        newParagraph.focus();
    });




    //插入圖形

    const insertShapeBtn = document.getElementById('insertShapeBtn');
    const shapeOptions = document.getElementById('shapeOptions');
    const confirmShape = document.getElementById('confirmShape');

    insertShapeBtn.addEventListener('click', (e) => {
        e.stopPropagation();


        const buttonRect = insertShapeBtn.getBoundingClientRect();

        // 設置選項面板的位置，讓它緊貼按鈕下方
        shapeOptions.style.position = 'fixed';
        shapeOptions.style.left = `${buttonRect.left}px`;
        shapeOptions.style.top = `${buttonRect.bottom + 2}px`;

        // 切換顯示/隱藏
        if (shapeOptions.style.display === 'none') {
            shapeOptions.style.display = 'block';
        } else {
            shapeOptions.style.display = 'none';
        }
    });

    confirmShape.addEventListener('click', () => {
        createShape();
        shapeOptions.style.display = 'none';
    });

    // 點擊其他地方時關閉選項面板
    document.addEventListener('click', (e) => {
        if (!shapeOptions.contains(e.target) && e.target !== insertShapeBtn) {
            shapeOptions.style.display = 'none';
        }
    });

    function createShape() {
        // 檢查游標是否在編輯區域內
        const currentSelection = window.getSelection();
        const range = currentSelection.getRangeAt(0);
        const noteContent = document.querySelector('.note-content');

        if (!noteContent.contains(range.commonAncestorContainer)) {
            alert('請在編輯區域內插入圖形');
            return;
        }

        const shape = document.createElement('div');
        shape.className = 'editable-shape';
        shape.style.position = 'relative';  // 改為 relative
        shape.style.display = 'inline-block';  // 改為 inline-block
        shape.style.verticalAlign = 'middle';
        shape.style.cursor = 'move';
        shape.style.zIndex = '1';
        shape.tabIndex = 0;

        const shapeType = document.getElementById('shapeType').value;
        const shapeSize = document.getElementById('shapeSize').value;
        const shapeColor = document.getElementById('shapeColor').value;

        // 創建一個容器來包裝所有形狀和文字區域
        shape.style.width = `${shapeSize}px`;
        shape.style.height = `${shapeSize}px`;

        // 在游標位置插入圖形
        range.insertNode(shape);

        // 在圖形後插入一個空格，並將游標移到空格後
        const space = document.createTextNode(' ');
        shape.parentNode.insertBefore(space, shape.nextSibling);

        // 將游標移到空格後
        const newRange = document.createRange();
        newRange.setStartAfter(space);
        newRange.collapse(true);
        currentSelection.removeAllRanges();
        currentSelection.addRange(newRange);

        // 創建文字輸入區域
        const textArea = document.createElement('div');
        textArea.className = 'shape-text';
        textArea.contentEditable = true;
        textArea.style.pointerEvents = 'auto'; // 確保可以點擊文字區域
        textArea.style.userSelect = 'text'; // 允許文字選擇
        textArea.style.cursor = 'text'; // 顯示文字游標

        if (shapeType === 'triangle') {
            const triangle = document.createElement('div');
            triangle.style.width = '0';
            triangle.style.height = '0';
            triangle.style.borderLeft = `${shapeSize / 2}px solid transparent`;
            triangle.style.borderRight = `${shapeSize / 2}px solid transparent`;
            triangle.style.borderBottom = `${shapeSize}px solid ${shapeColor}`;
            triangle.style.position = 'absolute';
            triangle.style.top = '0';
            triangle.style.left = '0';
            triangle.style.zIndex = '1';

            shape.appendChild(triangle);

            // 修改三角形的文字區域樣式
            textArea.style.width = `${shapeSize * 0.6}px`;  // 從 0.5 改為 0.7
            textArea.style.height = `${shapeSize * 0.6}px`;  // 從 0.5 改為 0.7
            textArea.style.position = 'absolute';
            textArea.style.zIndex = '2';
            textArea.style.display = 'flex';
            textArea.style.flexDirection = 'column';
            textArea.style.justifyContent = 'flex-start';
            textArea.style.alignItems = 'center';
            textArea.style.textAlign = 'center';
            textArea.style.color = getContrastColor(shapeColor);
            textArea.style.cursor = 'text';
            textArea.style.outline = 'none';
            textArea.style.wordBreak = 'break-word';
            textArea.style.whiteSpace = 'pre-wrap';
            textArea.style.padding = '5px';
            textArea.style.boxSizing = 'border-box';
            textArea.style.pointerEvents = 'auto';
            textArea.style.overflow = 'hidden';
            textArea.style.overflowWrap = 'break-word';
            textArea.style.minHeight = '20px';
            textArea.style.lineHeight = '1';
            textArea.style.left = '50%';
            textArea.style.top = '75%';
            textArea.style.transform = 'translate(-50%, -50%)';

            // 設置初始字體大小
            const initialFontSize = calculateFontSize(shapeSize);
            textArea.style.fontSize = `${initialFontSize}px`;

            // 創建初始段落
            const initialP = document.createElement('p');
            initialP.style.margin = '0';
            initialP.style.padding = '0';
            initialP.style.lineHeight = '1';
            initialP.style.minHeight = '1em';
            initialP.style.width = '100%';
            initialP.style.textAlign = 'center';
            initialP.style.fontSize = `${initialFontSize}px`;
            textArea.appendChild(initialP);
        } else {
            const shapeContainer = document.createElement('div');
            shapeContainer.style.width = '100%';
            shapeContainer.style.height = '100%';
            shapeContainer.style.backgroundColor = shapeColor;
            if (shapeType === 'circle') {
                shapeContainer.style.borderRadius = '50%';
            }
            shapeContainer.style.position = 'absolute';
            shapeContainer.style.top = '0';
            shapeContainer.style.left = '0';
            shapeContainer.style.zIndex = '1';
            shape.appendChild(shapeContainer);

            // 設置其他形狀的文字區域樣式
            textArea.style.width = '90%';  // 從 80% 改為 90%
            textArea.style.height = '90%';  // 從 80% 改為 90%
            textArea.style.fontSize = '0.9em';
            textArea.style.position = 'absolute';
            textArea.style.zIndex = '2';
            textArea.style.display = 'flex';
            textArea.style.flexDirection = 'column';
            textArea.style.justifyContent = 'center';
            textArea.style.alignItems = 'center';
            textArea.style.textAlign = 'center';
            textArea.style.color = getContrastColor(shapeColor);
            textArea.style.cursor = 'text';
            textArea.style.outline = 'none';
            textArea.style.wordBreak = 'break-word';
            textArea.style.whiteSpace = 'pre-wrap';
            textArea.style.padding = '5px';
            textArea.style.boxSizing = 'border-box';
            textArea.style.pointerEvents = 'auto';
            textArea.style.overflow = 'hidden';
            textArea.style.overflowWrap = 'break-word';
            textArea.style.minHeight = '20px';
            textArea.style.overflowY = 'auto';
            textArea.style.lineHeight = '1';
            textArea.style.left = '50%';
            textArea.style.top = '50%';
            textArea.style.transform = 'translate(-50%, -50%)';
            textArea.style.scrollbarWidth = 'none';
            textArea.style.msOverflowStyle = 'none';
            textArea.style.webkitOverflowScrolling = 'touch';
        }
        // const container = document.getElementById("chatOutputContainer");
        // container.appendChild(shape);

        // 文字區域的點擊事件
        textArea.addEventListener('click', (e) => {
            e.stopPropagation();
            textArea.focus();

            // 如果文字區域是空的，創建一個新的段落
            if (textArea.children.length === 0) {
                const p = document.createElement('p');
                p.style.margin = '0';
                p.style.padding = '0';
                p.style.lineHeight = '1';
                p.style.minHeight = '1em';
                p.style.width = '100%';
                p.style.textAlign = 'center';
                p.style.fontSize = textArea.style.fontSize;
                textArea.appendChild(p);

                // 將游標移到新段落
                const range = document.createRange();
                range.selectNodeContents(p);
                range.collapse(true);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            } else {
                // 如果點擊的是文字區域本身，將游標移到點擊位置
                const selection = window.getSelection();
                const range = document.caretRangeFromPoint(e.clientX, e.clientY);
                if (range) {
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            }
        });

        // 文字區域的焦點事件
        textArea.addEventListener('focus', (e) => {
            e.stopPropagation();
            shape.classList.add('selected');
            textArea.style.backgroundColor = 'rgba(255, 255, 255, 0.1)';
        });

        // 文字區域的失焦事件
        textArea.addEventListener('blur', (e) => {
            e.stopPropagation();
            textArea.style.backgroundColor = 'transparent';
        });

        // 修改換行處理
        textArea.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();

                const selection = window.getSelection();
                const range = selection.getRangeAt(0);

                let currentP = range.startContainer;
                while (currentP && currentP.nodeName !== 'P') {
                    currentP = currentP.parentNode;
                }

                if (!currentP) {
                    currentP = document.createElement('p');
                    currentP.style.margin = '0';
                    currentP.style.padding = '0';
                    currentP.style.lineHeight = '1';
                    currentP.style.minHeight = '1em';
                    currentP.style.width = '100%';
                    currentP.style.textAlign = 'center';
                    currentP.style.fontSize = textArea.style.fontSize;
                    textArea.appendChild(currentP);
                }

                const newP = document.createElement('p');
                newP.style.margin = '0';
                newP.style.padding = '0';
                newP.style.lineHeight = '1';
                newP.style.minHeight = '1em';
                newP.style.width = '100%';
                newP.style.textAlign = 'center';
                newP.style.fontSize = textArea.style.fontSize;

                if (range.startOffset < currentP.textContent.length) {
                    const textAfterCursor = currentP.textContent.substring(range.startOffset);
                    newP.textContent = textAfterCursor;
                    currentP.textContent = currentP.textContent.substring(0, range.startOffset);
                }

                if (currentP.nextSibling) {
                    currentP.parentNode.insertBefore(newP, currentP.nextSibling);
                } else {
                    currentP.parentNode.appendChild(newP);
                }

                range.selectNodeContents(newP);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        });

        // 添加文字區域的樣式
        textArea.style.userSelect = 'text';
        textArea.style.cursor = 'text';
        textArea.style.outline = 'none';
        textArea.style.transition = 'background-color 0.2s ease';

        // 修改形狀的點擊事件
        shape.addEventListener('click', (e) => {
            if (e.target === textArea || e.target.closest('.shape-text')) {
                return; // 如果是點擊文字區域，不處理
            }
            e.stopPropagation();

            document.querySelectorAll('.editable-shape').forEach(s => {
                s.classList.remove('selected');
            });

            shape.classList.add('selected');
            textArea.focus();
        });

        // 拖動處理
        shape.addEventListener('mousedown', function (e) {
            if (e.target === textArea || e.target.closest('.shape-text')) {
                return;
            }
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            initialLeft = shape.offsetLeft;
            initialTop = shape.offsetTop;
            e.preventDefault();
        });

        // 添加 MutationObserver 來監控內容變化並調整高度
        const observer = new MutationObserver(() => {
            const newHeight = Math.max(textArea.scrollHeight, parseInt(shape.style.height));
            shape.style.height = `${newHeight}px`;
        });

        observer.observe(textArea, {
            childList: true,
            subtree: true,
            characterData: true
        });


        const style = document.createElement('style');
        style.textContent = `
            .shape-text p {
                margin: 0;
                padding: 0;
                line-height: 1;
                min-height: 1em;
            }
            .shape-text {
                line-height: 1;
            }
            .shape-text p:empty {
                min-height: 1em;
            }
            .editable-shape:focus {
                outline: none;
            }
            .editable-shape.selected {
                outline: none;
            }
            .editable-shape.selected::before {
                content: '';
                position: absolute;
                top: -2px;
                left: -2px;
                right: -2px;
                bottom: -2px;
                border: 2px solid #4a90e2;
                pointer-events: none;
                z-index: 2;
            }
            .editable-shape.selected[data-shape="circle"]::before {
                border-radius: 50%;
            }
            .editable-shape.selected[data-shape="triangle"]::before {
                clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
            }
        `;
        document.head.appendChild(style);

        shape.appendChild(textArea);

        // 添加點擊事件來選中形狀
        shape.addEventListener('click', (e) => {
            e.stopPropagation();

            document.querySelectorAll('.editable-shape').forEach(s => {
                s.classList.remove('selected');
            });

            shape.classList.add('selected');
            shape.focus();
        });

        // 修改文字區域的點擊事件
        textArea.addEventListener('click', (e) => {
            e.stopPropagation();
            textArea.focus();

            // 如果文字區域是空的，創建一個新的段落
            if (textArea.children.length === 0) {
                const p = document.createElement('p');
                p.style.margin = '0';
                p.style.padding = '0';
                p.style.lineHeight = '1';
                p.style.minHeight = '1em';
                p.style.width = '100%';
                p.style.textAlign = 'center';
                p.style.fontSize = textArea.style.fontSize;
                textArea.appendChild(p);

                // 將游標移到新段落
                const range = document.createRange();
                range.selectNodeContents(p);
                range.collapse(true);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            } else {
                // 如果點擊的是文字區域本身，將游標移到點擊位置
                const selection = window.getSelection();
                const range = document.caretRangeFromPoint(e.clientX, e.clientY);
                if (range) {
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            }
        });

        // 修改文字區域的焦點事件
        textArea.addEventListener('focus', (e) => {
            e.stopPropagation();
            shape.classList.add('selected');
            textArea.style.backgroundColor = 'rgba(255, 255, 255, 0.1)';
        });

        // 修改文字區域的失焦事件
        textArea.addEventListener('blur', (e) => {
            e.stopPropagation();
            textArea.style.backgroundColor = 'transparent';
        });


        shape.addEventListener('keydown', (e) => {
            if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                shape.remove();
            }
        });

        textArea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                document.execCommand('insertLineBreak'); // 插入標準的 <br>
            }
        });



        // 點擊其他地方時取消選中狀態
        document.addEventListener('click', (e) => {
            if (!shape.contains(e.target)) {
                shape.classList.remove('selected');
            }
        });

        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);

            range.insertNode(shape);
            range.collapse(false);


            const space = document.createTextNode('\u00A0');
            range.insertNode(space);
            range.setStartAfter(space);
            range.setEndAfter(space);
            selection.removeAllRanges();
            selection.addRange(range);
        }

        makeShapeDraggable(shape);
        makeShapeResizable(shape, shapeType);

        // 設置形狀類型
        shape.setAttribute('data-shape', shapeType);
        // const container = document.getElementById("chatOutputContainer");
        // container.appendChild(shape);
    }

    // 修改 makeShapeDraggable 函數
    function makeShapeDraggable(shape) {
        let isDragging = false;
        let startX, startY;
        let initialLeft, initialTop;

        shape.addEventListener('mousedown', function (e) {
            if (e.target.className === 'shape-text' || e.target.className === 'resize-handle') {
                return;
            }

            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            initialLeft = shape.offsetLeft;
            initialTop = shape.offsetTop;
            e.preventDefault();
        });

        document.addEventListener('mousemove', function (e) {
            if (!isDragging) return;

            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;

            shape.style.position = 'absolute';
            shape.style.left = `${initialLeft + deltaX}px`;
            shape.style.top = `${initialTop + deltaY}px`;
        });

        document.addEventListener('mouseup', function () {
            isDragging = false;
        });
    }


    function makeShapeResizable(shape, shapeType) {
        const resizeHandle = document.createElement('div');
        resizeHandle.className = 'resize-handle';
        resizeHandle.style.position = 'absolute';
        resizeHandle.style.right = '3px';
        resizeHandle.style.bottom = '3px';
        resizeHandle.style.width = '10px';
        resizeHandle.style.height = '10px';
        resizeHandle.style.backgroundColor = '#fff';
        resizeHandle.style.border = '2px solid #666';
        resizeHandle.style.borderRadius = '50%';
        resizeHandle.style.cursor = 'se-resize';
        resizeHandle.style.zIndex = '3';
        resizeHandle.style.display = 'none';  // 初始時隱藏

        shape.appendChild(resizeHandle);

        let isResizing = false;
        let startX, startY, startSize;
        let resizeTimeout;

        // 修改滑鼠進入事件
        shape.addEventListener('mouseenter', function (e) {
            e.stopPropagation();
            clearTimeout(resizeTimeout);
            resizeHandle.style.display = 'block';
        });

        // 修改滑鼠離開事件
        shape.addEventListener('mouseleave', function (e) {
            e.stopPropagation();
            if (!isResizing && !shape.classList.contains('selected')) {
                resizeTimeout = setTimeout(() => {
                    if (!shape.matches(':hover') && !isResizing && !shape.classList.contains('selected')) {
                        resizeHandle.style.display = 'none';
                    }
                }, 150); // 增加延遲時間
            }
        });

        resizeHandle.addEventListener('mousedown', function (e) {
            isResizing = true;
            startX = e.clientX;
            startY = e.clientY;
            startSize = parseInt(shape.style.width || '0');
            e.stopPropagation();
        });

        document.addEventListener('mousemove', function (e) {
            if (!isResizing) return;

            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            const newSize = Math.max(50, startSize + Math.max(deltaX, deltaY));

            if (shapeType === 'triangle') {
                shape.style.width = `${newSize}px`;
                shape.style.height = `${newSize}px`;

                const triangle = shape.querySelector('div:not(.shape-text):not(.resize-handle)');
                if (triangle) {
                    triangle.style.borderLeft = `${newSize / 2}px solid transparent`;
                    triangle.style.borderRight = `${newSize / 2}px solid transparent`;
                    triangle.style.borderBottom = `${newSize}px solid ${triangle.style.borderBottomColor}`;
                }
            } else {
                shape.style.width = `${newSize}px`;
                shape.style.height = `${newSize}px`;
            }

            const textArea = shape.querySelector('.shape-text');
            if (textArea) {
                updateTextAreaSize(shape, textArea, newSize);
            }
        });

        document.addEventListener('mouseup', function () {
            isResizing = false;
        });

        // 當形狀被選中時顯示 resize handle
        shape.addEventListener('click', function (e) {
            e.stopPropagation();
            clearTimeout(resizeTimeout);
            resizeHandle.style.display = 'block';
        });

        // 當文檔點擊時，如果不是點擊形狀，則隱藏 resize handle
        document.addEventListener('click', function (e) {
            if (!shape.contains(e.target) && !shape.classList.contains('selected')) {
                clearTimeout(resizeTimeout);
                resizeHandle.style.display = 'none';
            }
        });

        // 確保 resize handle 在形狀被選中時始終顯示
        shape.addEventListener('focus', function () {
            clearTimeout(resizeTimeout);
            resizeHandle.style.display = 'block';
        });

        // 防止 resize handle 被其他元素遮擋
        resizeHandle.style.pointerEvents = 'auto';

    }

    function getContrastColor(hexColor) {

        const r = parseInt(hexColor.slice(1, 3), 16);
        const g = parseInt(hexColor.slice(3, 5), 16);
        const b = parseInt(hexColor.slice(5, 7), 16);


        const brightness = (r * 299 + g * 587 + b * 114) / 1000;


        return brightness > 128 ? '#000000' : '#ffffff';
    }

    // 將搜尋相關函數定義為全局函數
    window.searchInEditor = function () {
        const searchInput = document.querySelector('.search-input');
        const editor = document.getElementById('editor');
        const searchTerm = searchInput.value.trim();

        // 移除所有現有的高亮
        clearSearch();

        if (!searchTerm) return;

        const content = editor.innerHTML;
        // 使用 XRegExp 或原生 RegExp 來支援中文搜尋
        const regex = new RegExp(searchTerm.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'), 'gi');

        // 使用特殊的 span 標籤包裹搜尋結果
        const highlightedContent = content.replace(regex, match =>
            `<span class="search-highlight" contenteditable="false">${match}</span>`
        );

        editor.innerHTML = highlightedContent;

        // 更新搜尋結果計數
        const highlights = editor.getElementsByClassName('search-highlight');
        updateSearchCount(highlights.length);
    }

    // 清除搜尋高亮
    window.clearSearch = function () {
        const editor = document.getElementById('editor');
        const highlights = editor.getElementsByClassName('search-highlight');

        // 因為 getElementsByClassName 返回的是動態集合，所以需要轉換為陣列
        Array.from(highlights).forEach(highlight => {
            const text = highlight.textContent;
            highlight.replaceWith(text);
        });

        updateSearchCount(0);
    }

    // 更新搜尋結果計數
    window.updateSearchCount = function (count) {
        const searchCount = document.querySelector('.search-count');
        if (searchCount) {
            searchCount.textContent = count > 0 ? `找到 ${count} 個結果` : '';
        }
    }

    // 在 DOMContentLoaded 中添加事件監聽器
    document.addEventListener('DOMContentLoaded', () => {
        const searchInput = document.querySelector('.search-input');
        const searchBtn = document.querySelector('.search-btn');
        const clearBtn = document.querySelector('.clear-search-btn');

        if (searchInput) {
            // 輸入時即時搜尋
            searchInput.addEventListener('input', () => {
                if (searchInput.value.length >= 1) {
                    searchInEditor();
                } else {
                    clearSearch();
                }
            });

            // Enter 鍵觸發搜尋
            searchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    searchInEditor();
                }
            });
        }

        if (searchBtn) {
            searchBtn.addEventListener('click', searchInEditor);
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                searchInput.value = '';
                clearSearch();
            });
        }
    });



    // 新增的文書工具功能
    const tools = [
        { id: 'caseToggleBtn', func: toggleCase },
        { id: 'strikethroughBtn', func: () => document.execCommand('strikeThrough', false, null) },
        { id: 'superscriptBtn', func: () => document.execCommand('superscript', false, null) },
        { id: 'subscriptBtn', func: () => document.execCommand('subscript', false, null) }
    ];



    tools.forEach(tool => {
        const element = document.getElementById(tool.id);
        if (element) {
            element.addEventListener('click', tool.func);
        } else {
            console.warn(`Element with id "${tool.id}" not found`);
        }
    });

    // 使整個編輯區域可編輯
    editor.contentEditable = true;

    // 防止點擊文字方塊時觸發編輯區域的點擊事件
    editor.addEventListener('click', (e) => {
        if (e.target.classList.contains('movable-text-box')) {
            e.stopPropagation();
        } else {
            editor.focus();
        }
    });

    // 確保整個編輯區域始終可編輯
    document.getElementById('editor').addEventListener('click', (e) => {
        if (e.target.id === 'editor') {
            e.target.focus();
        }
    });

    // 確保在頁加載時禁用字體大小選擇器
    document.addEventListener('DOMContentLoaded', () => {
        fontSize.disabled = true;
    });

    // 為文書工具區域的按鈕添加點擊事件
    const textToolsContainer = document.querySelector('.text-tools');
    if (textToolsContainer) {
        textToolsContainer.addEventListener('click', (e) => {
            const button = e.target.closest('button');
            if (button) {
                // 移除同一區域內其他按的選中狀態
                textToolsContainer.querySelectorAll('button').forEach(btn => {
                    if (btn !== button) {
                        btn.classList.remove('selected');
                    }
                });
                // 切換當前按鈕的選中狀態
                button.classList.toggle('selected');
            }
        });
    }

    // 為 Tools 區域的按鈕添加點擊事件
    const toolSection = document.querySelector('.tool-section');
    if (toolSection) {
        toolSection.addEventListener('click', (e) => {
            const button = e.target.closest('button');
            if (button) {

                toolSection.querySelectorAll('button').forEach(btn => {
                    if (btn !== button) {
                        btn.classList.remove('selected');
                    }
                });

                button.classList.toggle('selected');
            }
        });
    }

    // 為所有按鈕添加點擊事件
    const buttons = document.querySelectorAll('.text-tools button, .tool-section button');

    buttons.forEach(button => {
        button.addEventListener('click', () => {
            const container = button.closest('.text-tools, .tool-section');
            if (container) {
                container.querySelectorAll('button').forEach(btn => {
                    if (btn !== button) {
                        btn.classList.remove('active');
                    }
                });
            }
            button.classList.toggle('active');
        });
    });

    const sidebarLinks = document.querySelectorAll('.sidebar a');

    // 從 localStorage 獲取前活動的連結
    const currentActive = localStorage.getItem('activeLink');
    if (currentActive) {
        document.querySelector(`[href="${currentActive}"]`)?.classList.add('active');
    } else {
        // 如果沒有活動連結，則默認選擇第一個連結
        if (sidebarLinks.length > 0) {
            sidebarLinks[0].classList.add('active');
            localStorage.setItem('activeLink', sidebarLinks[0].getAttribute('href'));
        }
    }

    sidebarLinks.forEach(link => {
        link.addEventListener('click', () => {
            link.classList.add('active');
            localStorage.setItem('activeLink', link.getAttribute('href'));
        });
    });
    document.querySelectorAll('.text-style-option').forEach(option => {
        option.addEventListener('click', (e) => {
            e.preventDefault();
            const style = option.getAttribute('data-style');
            applyTextStyle(style);
        });
    });

    // 樣式
    function applyTextStyle(style) {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;

        const range = selection.getRangeAt(0);
        const container = document.createElement('span');

        switch (style) {
            case 'heading1':
                container.style.cssText = 'font-size: 32px; font-weight: bold; display: block; margin: 25px 0;';
                break;
            case 'heading2':
                container.style.cssText = 'font-size: 28px; font-weight: bold; display: block; margin: 20px 0;';
                break;
            case 'heading3':
                container.style.cssText = 'font-size: 20px; font-weight: normal; display: block; margin: 10px 0;';
                break;
            case 'subheading':
                container.style.cssText = 'font-size: 16px; font-weight: bold; color: #b4835b;';
                break;
            case 'paragraph':
                container.style.cssText = 'font-size: 16px; color: #333;';
                break;
            case 'highlight':
                container.style.cssText = 'font-weight: bold; font-style: italic; color: #ff4500;';
                break;
            case 'bright-reference':
                container.style.cssText = 'color: #0044cc; font-weight: bold;';
                break;
        }

        container.appendChild(range.extractContents());
        range.insertNode(container);
    }

    // 插入連結
    document.getElementById('insertLinkBtn').addEventListener('click', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;

        const url = prompt('請輸入連結網址:', 'http://');
        if (url) {
            const linkText = selection.toString() || url;
            const link = document.createElement('a');
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = linkText;

            const range = selection.getRangeAt(0);
            range.deleteContents();
            range.insertNode(link);

            range.setStartAfter(link);
            range.setEndAfter(link);
            selection.removeAllRanges();
            selection.addRange(range);
        }
    });
    document.getElementById('editor').addEventListener('click', (e) => {
        const target = e.target;
        if (target.tagName.toLowerCase() === 'a') {
            e.preventDefault();
            const url = target.href;

            const editor = document.getElementById('editor');
            editor.setAttribute('contenteditable', 'false');

            window.open(url, '_blank', 'noopener,noreferrer');

            setTimeout(() => {
                editor.setAttribute('contenteditable', 'true');
            }, 100);
        }
    });


    // 初始化行距選項
    const lineHeightOptions = document.querySelectorAll('.line-height-options a');
    lineHeightOptions.forEach(option => {
        option.addEventListener('click', (e) => {
            e.preventDefault();
            const lineHeight = option.getAttribute('data-line-height');
            applyLineHeight(lineHeight);
        });
    });

    // 初始化字體相關功能
    initFontControls();

    // 初始化文字樣式按鈕
    const textStyleBtn = document.getElementById('textStyleBtn');
    const textStyleOptions = document.getElementById('textStyleOptions');

    if (textStyleBtn && textStyleOptions) {
        // 點擊樣式按鈕時顯示/隱藏選項
        textStyleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            textStyleOptions.style.display = textStyleOptions.style.display === 'none' ? 'block' : 'none';
        });

        // 點擊樣式選項時應用樣式
        const styleOptions = textStyleOptions.querySelectorAll('.text-style-option');
        styleOptions.forEach(option => {
            option.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const style = option.getAttribute('data-style');
                applyTextStyle(style);
                textStyleOptions.style.display = 'none';
            });
        });
    }

    // 點擊其他地方時關閉樣式選單
    document.addEventListener('click', (e) => {
        const textStyleOptions = document.getElementById('textStyleOptions');
        const textStyleBtn = document.getElementById('textStyleBtn');

        if (textStyleOptions && textStyleBtn &&
            !textStyleBtn.contains(e.target) &&
            !textStyleOptions.contains(e.target)) {
            textStyleOptions.style.display = 'none';
        }
    });
});

function extractChartsFromEditor() {
    const editor = document.getElementById('editor');
    const charts = [];

    editor.querySelectorAll('.chart-container canvas').forEach(canvas => {
        const chartSaveItem = window.chartSaveList.find(c => c.canvasId === canvas.id);
        if (chartSaveItem) {
            charts.push({
                id: chartSaveItem.canvasId,
                type: chartSaveItem.chartInstance.config.type,
                data: chartSaveItem.chartInstance.config.data,
                options: chartSaveItem.chartInstance.config.options
            });
        }
    });

    return JSON.stringify(charts);
}




function prepareChartDataBeforeSave() {
    const editor = document.getElementById('editor');

    editor.querySelectorAll('input[type="hidden"]').forEach(input => input.remove());

    window.chartSaveList.forEach(chartInfo => {
        const hiddenInput = document.createElement('input');
        hiddenInput.type = 'hidden';
        hiddenInput.id = `chartData-${chartInfo.canvasId}`;
        hiddenInput.value = JSON.stringify({
            type: chartInfo.chartInstance.config.type,
            data: chartInfo.chartInstance.config.data,
            options: chartInfo.chartInstance.config.options
        });
        editor.appendChild(hiddenInput);
    });
}



function bindChartDropdownEvents() {
    const dropdownBtn = document.getElementById('chartDropdownBtn');
    const dropdownMenu = document.getElementById('chartDropdownMenu');

    dropdownBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdownMenu.classList.toggle('hidden');
    });

    document.querySelectorAll('#chartDropdownMenu .dropdown-item').forEach(item => {
        item.addEventListener('click', (e) => {
            const type = e.currentTarget.getAttribute('data-type');
            createNewChart({ type });
            dropdownMenu.classList.add('hidden');
        });
    });

    document.addEventListener('click', () => {
        dropdownMenu.classList.add('hidden');
    });
}


function cleanEditorContent() {
    const editor = document.getElementById('editor');
    const childNodes = Array.from(editor.childNodes);

    childNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'DIV') {
            const rawHtml = node.innerHTML.trim();
            const text = node.innerText.replace(/\s|\u00A0/g, '');

            // 判斷：完全是空白，且也沒有 <br> 這種，就刪除
            if (text === '' && !rawHtml.includes('<br')) {
                node.remove();
            }
        }
    });
}


// 確保這些數全局範圍內定義
function toggleCase() {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const text = range.toString();
        const newText = text === text.toUpperCase() ? text.toLowerCase() : text.toUpperCase();
        range.deleteContents();
        range.insertNode(document.createTextNode(newText));
    }
}

// 螢光筆
const highlightBtn = document.getElementById('highlightBtn');
if (highlightBtn) {
    highlightBtn.addEventListener('click', function () {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;

        const range = selection.getRangeAt(0);
        if (range.collapsed) return; // 避免未選擇文字時執行

        const parent = selection.anchorNode.parentElement;
        if (parent && parent.classList.contains('highlight')) {
            // 解除螢光筆
            const span = parent;
            const textNode = document.createTextNode(span.textContent);
            span.parentNode.replaceChild(textNode, span);
            selection.removeAllRanges();
        } else {
            // 加上螢光筆
            const span = document.createElement('span');
            span.className = 'highlight';
            span.style.backgroundColor = "yellow"; // 直接設定顏色
            span.textContent = range.toString();
            range.deleteContents();
            range.insertNode(span);
            selection.removeAllRanges();
        }
    });
}



// 長條圖設定版面
// 綁定每個圖表的右鍵開啟設定面板
function bindChartEvents(container, canvasId) {
    container.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openChartEditPanel(canvasId);
    });
}


// 把目前 chartSaveList 打包成 JSON 字串（儲存用）
function getChartDataToSave() {
    return window.chartSaveList.map(chart => ({
        id: chart.canvasId,
        type: chart.chartInstance.config.type,
        data: chart.chartInstance.config.data,
        options: chart.chartInstance.config.options
    }));
}

// 載入時重建圖表
function loadChartsFromData(chartsJson) {
    const charts = JSON.parse(chartsJson || "[]");
    const editor = document.getElementById('editor');

    charts.forEach(chart => {
        let canvas = document.getElementById(chart.id);
        let container;

        if (!canvas) {
            // 先建立 container
            container = document.createElement('div');
            container.className = 'chart-container';
            container.style.width = '600px';
            container.style.height = '400px';
            container.style.margin = '10px 0';
            container.style.position = 'relative';

            const wrapMode = chart.options?.wrapMode || 'block';
            container.style.display = (wrapMode === 'inline') ? 'inline-block' : 'block';
            container.style.float = '';
            container.style.clear = '';

            if (wrapMode === 'float-left') {
                container.style.float = 'left';
                container.style.marginRight = '16px';
                container.style.marginLeft = '0';
                container.style.clear = 'none';
            } else if (wrapMode === 'float-right') {
                container.style.float = 'right';
                container.style.marginLeft = '16px';
                container.style.marginRight = '0';
                container.style.clear = 'none';
            }

            // 建立 canvas
            canvas = document.createElement('canvas');
            canvas.id = chart.id;
            canvas.width = 600;
            canvas.height = 400;
            container.appendChild(canvas);
            editor.appendChild(container);
        } else {
            // 若 canvas 存在但沒包在 chart-container
            if (!canvas.parentElement.classList.contains('chart-container')) {
                container = document.createElement('div');
                container.className = 'chart-container';
                container.style.width = canvas.width + 'px';
                container.style.height = canvas.height + 'px';
                container.style.margin = '10px 0';
                container.style.display = 'inline-block';
                container.style.position = 'relative';
                canvas.parentNode.insertBefore(container, canvas);
                container.appendChild(canvas);
            } else {
                container = canvas.parentElement;
            }
        }

        // 綁定右鍵設定面板
        bindChartEvents(container, chart.id);

        // 綁定拖曳與縮放
        interact(container)
            .resizable({
                edges: { left: false, right: true, bottom: true, top: false },
                listeners: {
                    move(event) {
                        let { width, height } = event.rect;
                        container.style.width = width + 'px';
                        container.style.height = height + 'px';

                        const canvas = container.querySelector('canvas');
                        if (canvas) {
                            canvas.width = width;
                            canvas.height = height;

                            const ctx = canvas.getContext('2d');
                            const chartInstance = Chart.getChart(canvas.id);
                            if (chartInstance) {
                                chartInstance.resize();
                            }
                        }
                    }
                },
                modifiers: [
                    interact.modifiers.restrictSize({
                        min: { width: 250, height: 150 }
                    })
                ],
                inertia: true
            })
            .draggable({
                listeners: {
                    move(event) {
                        const target = event.target;
                        const x = (parseFloat(target.getAttribute('data-x')) || 0) + event.dx;
                        const y = (parseFloat(target.getAttribute('data-y')) || 0) + event.dy;

                        target.style.transform = `translate(${x}px, ${y}px)`;

                        target.setAttribute('data-x', x);
                        target.setAttribute('data-y', y);
                    }
                },
                inertia: true
            });

        // 建立 Chart 實例
        const oldChart = Chart.getChart(chart.id);
        if (oldChart) oldChart.destroy();

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const chartInstance = new Chart(ctx, {
            type: chart.type,
            data: chart.data,
            options: chart.options
        });

        window.chartSaveList.push({
            canvasId: chart.id,
            chartInstance,
            chartData: {
                type: chart.type,
                data: chart.data,
                options: chart.options
            }
        });
    });
}

// 自動載入 chartsData：進入頁面後呼叫
const chartsDataDiv = document.getElementById('chartsData');
if (chartsDataDiv) {
    try {
        const chartsData = JSON.parse(chartsDataDiv.textContent);
        requestAnimationFrame(() => {
            loadChartsFromData(JSON.stringify(chartsData));
        });
    } catch (err) {
        console.error('chartsData 載入失敗：', err);
    }
}



// 生成筆記
function showInputAtCursor() {
    let selection = window.getSelection();
    const editor = document.getElementById("editor");
    let range;
    if (selection.rangeCount && editor.contains(selection.anchorNode)) {
        range = selection.getRangeAt(0);
    } else {
        range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    lastRange = range.cloneRange(); // <--- 記錄游標位置
    let rect = range.getBoundingClientRect();


    // 如果範圍過小（可能是游標在空行），則嘗試使用 offsetTop 方式計算
    if (rect.top === 0 && rect.left === 0) {
        let node = selection.anchorNode;
        if (node && node.nodeType === Node.TEXT_NODE) {
            node = node.parentElement;
        }
        if (node) {
            rect = node.getBoundingClientRect();
        }
    }

    let inputSection = document.getElementById("floatingInputSection");

    // 如果輸入框已存在，則重新定位到當前游標位置
    if (!inputSection) {
        inputSection = document.createElement("div");
        inputSection.id = "floatingInputSection";
        inputSection.style.position = "absolute";
        inputSection.style.background = "white";
        inputSection.style.width = "min(420px, calc(100vw - 20px))";
        inputSection.style.boxSizing = "border-box";
        inputSection.style.padding = "10px";
        inputSection.style.zIndex = "1000";
        inputSection.style.display = "flex";
        inputSection.style.alignItems = "center";
        inputSection.style.gap = "5px";

        let input = document.createElement("input");
        input.id = "userInput";
        input.type = "text";
        input.placeholder = "請輸入您的訊息";
        input.style.flex = "1";
        input.style.padding = "5px";

        let button = document.createElement("button");
        button.textContent = "送出";
        button.onclick = callChatAPI;

        let cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.textContent = "取消";
        cancelButton.className = "generate-note-cancel";
        cancelButton.onclick = () => inputSection.remove();

        inputSection.appendChild(input);
        inputSection.appendChild(button);
        inputSection.appendChild(cancelButton);

        document.body.appendChild(inputSection);
    }

    // 取得輸入框高度（還沒顯示時可能為0，先設個預設值）
    let inputHeight = inputSection.offsetHeight || 50;
    let viewportHeight = window.innerHeight;
    let scrollY = window.scrollY;

    // 預設顯示在游標下方
    let newTop = scrollY + rect.bottom + 10;
    let newLeft = window.scrollX + rect.left;

    // 如果游標下方空間不足，顯示在游標上方
    if (rect.bottom + inputHeight + 20 > viewportHeight) {
        newTop = scrollY + rect.top - inputHeight - 10;
        if (newTop < 0) newTop = 10; // 避免超出頂部
    }

    if (window.matchMedia("(max-width: 768px)").matches) {
        inputSection.style.position = "fixed";
        inputSection.style.top = "50%";
        inputSection.style.left = "50%";
        inputSection.style.transform = "translate(-50%, -50%)";
    } else {
        inputSection.style.top = `${newTop}px`;
        inputSection.style.left = `${Math.max(newLeft, 10)}px`;
    }

    inputSection.querySelector('input').focus();
}

function callChatAPI() {
    const userMessage = document.getElementById('userInput').value.trim();
    if (!userMessage) {
        alert("請輸入訊息");
        return;
    }

    const inputSection = document.getElementById("floatingInputSection");
    const showinputbtn = document.getElementById("showinputbtn");
    // 隱藏並刪除輸入框
    if (inputSection) {
        inputSection.remove();
        showinputbtn.className = "tool-btn";
    }

    const url = "/analysis-api/chat";

    const data = {
        model: "RichardErkhov/MediaTek-Research_-_Breeze-7B-32k-Instruct-v1_0-gguf/Breeze-7B-32k-Instruct-v1_0.Q4_0.gguf",
        messages: [
            { "role": "system", "content": "請使用繁體中文回答。" },
            { "role": "user", "content": userMessage }
        ],
        temperature: 0.9,
        max_tokens: 1024,
        stream: false
    };

    let loadingMessage = document.createElement("div");
    loadingMessage.textContent = "生成筆記中，請稍後...";
    loadingMessage.style.color = "#888";
    loadingMessage.style.fontStyle = "italic";

    let range = lastRange;
    if (range) {
        // 使用 clone 避免多次插入時影響
        range = range.cloneRange();
        range.insertNode(loadingMessage);

        // 將游標移到 loadingMessage 後
        range.setStartAfter(loadingMessage);
        range.collapse(true);
        let selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
    } else {

        document.getElementById("editor").appendChild(loadingMessage);
    }

    fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    })
        .then(async response => {
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.message || "生成服務目前無法使用");
            }
            return result;
        })
        .then(data => {
            const responseText = data?.choices?.[0]?.message?.content || "未收到有效回應";
            // 將回應內容依照換行分段
            const lines = responseText.split(/\r?\n/).filter(line => line.trim() !== "");
            // 產生多個 div
            const fragment = document.createDocumentFragment();
            lines.forEach(line => {
                const div = document.createElement("div");
                div.contentEditable = "true";
                div.textContent = line;
                fragment.appendChild(div);
            });
            // 用 fragment 取代 loadingMessage
            loadingMessage.replaceWith(fragment);

            // 將游標移到最後一個新 div 之後
            let selection = window.getSelection();
            let range = document.createRange();
            const lastDiv = fragment.lastChild;
            if (lastDiv) {
                range.setStartAfter(lastDiv);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);
            }
        })
        .catch(error => {
            console.error("API 錯誤", error);
            loadingMessage.textContent = error.message || "產生失敗，請重試";
        });
}



// 調整行距
function applyLineHeight(height) {
    const selection = window.getSelection();
    if (!selection.rangeCount) return;

    const editor = document.getElementById('editor');
    const blocks = getSelectedBlocks(editor);

    if (blocks.length) {
        blocks.forEach(block => {
            block.style.lineHeight = height;
        });
    } else {
        let node = selection.anchorNode;
        while (node && node !== editor && !/^(DIV|P)$/i.test(node.nodeName)) {
            node = node.parentNode;
        }
        if (node && node.style) node.style.lineHeight = height;
    }
}


// 初始化字體相關功能
function initFontControls() {
    // 字體選擇
    const fontFamily = document.getElementById('font-family');
    if (fontFamily) {
        fontFamily.addEventListener('change', () => {
            const selection = window.getSelection();
            if (!selection.rangeCount) {
                alert('請先選取要更改的文字');
                return;
            }

            const range = selection.getRangeAt(0);
            if (range.collapsed) {
                alert('請先選取要更改的文字');
                return;
            }

            // 獲取選中的內容
            const content = range.extractContents();
            const span = document.createElement('span');

            // 處理已有樣式的情況
            function processNode(node) {
                if (node.nodeType === 3) {
                    return node.cloneNode();
                } else if (node.nodeType === 1) {
                    const newNode = document.createElement(node.tagName);
                    // 複製所有樣式
                    const styles = window.getComputedStyle(node);
                    for (let style of styles) {
                        newNode.style[style] = styles[style];
                    }
                    // 設置新的字體
                    newNode.style.fontFamily = fontFamily.value;
                    Array.from(node.childNodes).forEach(child => {
                        newNode.appendChild(processNode(child));
                    });
                    return newNode;
                }
                return node.cloneNode();
            }

            // 處理所有節點
            Array.from(content.childNodes).forEach(node => {
                span.appendChild(processNode(node));
            });

            range.insertNode(span);

            // 更新選區
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.addRange(newRange);
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // 獲取所有需要的元素
    const new_html = document.querySelector('.note-content').innerHTML;
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.querySelector('.sidebar');
    const container = document.querySelector('.edit-note-container');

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

});


function openModal(element) {
    const notebookName = element.querySelector('span')?.textContent.trim();
    if (!notebookName) return;

    now_notebookName = notebookName;
    const contentEl = document.querySelector('.note-content');
    updateNoteContent(note_object[notebookName] || '', contentEl);
}

function openModal2(element) {
    const notebookName = element.querySelector('span')?.textContent.trim();
    if (!notebookName) return;

    now_notebookName = notebookName;
    const contentEl = document.querySelector('.note-content');
    updateNoteContent(sub_note_object[notebookName] || '', contentEl);
}

function saveNote() {
    const content = document.querySelector('.note-content')?.innerHTML;
    if (!now_notebookName || content === undefined) return;

    if (now_notebookName in note_object) {
        note_object[now_notebookName] = content;
    } else if (now_notebookName in sub_note_object) {
        sub_note_object[now_notebookName] = content;
    }
}

// 用 DOM 操作來更新內容而不是使用 innerHTML
function updateNoteContent(html, contentEl) {
    // 先清空原來的內容
    while (contentEl.firstChild) {
        contentEl.removeChild(contentEl.firstChild);
    }

    // 建立一個臨時的 div 元素，將新的 HTML 內容插入
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;

    // 把臨時 div 裡的內容搬過來
    [...tempDiv.childNodes].forEach(node => {
        contentEl.appendChild(node);
    });
}


// 顯示長條圖模態視窗，接受 pageName 參數
async function Contentbar(note_name) {
    if (document.querySelector('.barchart-modal')) return;

    const noteName = note_name
        || document.getElementById('note_name')?.value
        || (window.note && window.note.note_name)
        || new URLSearchParams(window.location.search).get('title')
        || '未命名筆記';

    const editorbar = document.getElementById('editor')?.innerText || "無內容";
    console.log('編輯器內容:', editorbar);

    try {
        const response = await fetch('/analysis-api/api', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content: editorbar }),
        });

        if (!response.ok) {
            throw new Error('後端請求失敗');
        }

        const data = await response.json();
        console.log('後端返回數據:', data);

        const backdrop = document.createElement('div');
        backdrop.classList.add('modal-backdrop');

        const modal = document.createElement('div');
        modal.classList.add('barchart-modal');
        modal.innerHTML = `
            <div class="modal-content">
                <button class="close-btn">✖</button>
                <span class="notename">${noteName}</span>
                <img src="${data.chart_url}" alt="關鍵詞長條圖" style="max-width: 100%; height: auto;">
            </div>
        `;

        backdrop.addEventListener('click', (e) => {
            e.stopPropagation();
            closeModal();
        });
        modal.querySelector('.close-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            closeModal();
        });

        document.body.appendChild(backdrop);
        document.body.appendChild(modal);
        document.body.classList.add('modal-open');
    } catch (error) {
        console.error('錯誤:', error);
        alert('無法生成長條圖，請檢查後端服務是否正常運行');
    }
}

// 關閉模態視窗
function closeModal() {
    const modal = document.querySelector('.barchart-modal');
    const backdrop = document.querySelector('.modal-backdrop');
    if (modal) modal.remove();
    if (backdrop) backdrop.remove();
    document.body.classList.remove('modal-open');
}


// 創建筆記本   要刪但還有...要做先放著
function createNotebook(name) {
    const new_html = document.querySelector('.note-content').innerHTML;
    const notebook = document.createElement('li');
    notebook.className = 'notebook';
    notebook.innerHTML = `
    
        <div class="notebook-header">
            <span><i class="fas fa-book"></i>${name}</span>
            <div class="${name} notebook-actions" >
                <button class="more-btn" title="更多選項"><i class="fas fa-ellipsis-h"></i></button>
                <div class="nbmore-menu">
                    <div class="menu-item" data-action="delete">移至垃圾桶</div>
                    <div class="menu-item" data-action="Wacontentbar">新增長條圖</div>
                </div>
            </div>
        </div>
        <ul class="notebook-pages"></ul>
    `;

    // 添加展開/收合功能
    const header = notebook.querySelector('.notebook-header');
    header.addEventListener('click', (e) => {
        // 確保點擊不是來自按鈕
        if (!e.target.closest('.notebook-actions')) {
            notebook.classList.toggle('expanded');
        }
    });

    header.addEventListener("dblclick", (e) => {
        if (!e.target.closest('.notebook-actions')) {
            const oldName = name;
            const newNotebookName = prompt('請輸入新的名稱：', oldName);

            if (newNotebookName && newNotebookName !== oldName) {
                name = newNotebookName;
                const notebookTitle = notebook.querySelector('span');
                notebookTitle.innerHTML = `<i class="fas fa-book"></i> ${newNotebookName}`;

                notebookTitle.setAttribute("title", newNotebookName);

                note_object[newNotebookName] = note_object[oldName];
                delete note_object[oldName];
            }
        }
    });


    // 添加內頁按鈕功能
    const addBtn = notebook.querySelector('.add-btn');
    addBtn.addEventListener('click', (e) => {
        e.stopPropagation();  // 防止觸發展開/收合
        const pageName = "新內頁_" + Object.keys(sub_note_object).length
        sub_note_object[pageName] = new_html;
        now_notebookName = pageName;
        document.querySelector('.note-content').innerHTML = sub_note_object[pageName];
        if (pageName) {
            const page = createPage(pageName);
            notebook.querySelector('.notebook-pages').appendChild(page);
            notebook.classList.add('expanded');  // 自動展開筆記本
        }
    });

    // 添加更多選項按鈕功能
    const moreBtn = notebook.querySelector('.more-btn');
    const moreMenu = notebook.querySelector('.more-menu');
    const menuItems = notebook.querySelectorAll('.menu-item');

    moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();  // 防止觸發展開/收合
        // 先關閉所有已打開的選單
        document.querySelectorAll('.more-menu.show').forEach(menu => {
            if (menu !== moreMenu) {
                menu.classList.remove('show');
            }
        });
        moreMenu.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
        if (!moreMenu.contains(e.target) && e.target !== moreBtn) {
            moreMenu.classList.remove('show');
        }
    });

    menuItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = item.dataset.action;
            switch (action) {
                case 'duplicate':
                    const newName = `${name}副本`;
                    const newNotebook = createNotebook(newName);
                    notebook.parentNode.appendChild(newNotebook);
                    note_object[newName] = note_object[name];
                    break;

                case 'move':
                    showNotebookSelector(notebook);
                    break;
                case 'delete':
                    Swal.fire({
                        title: '確定要移至垃圾桶？',
                        text: "此操作可在垃圾桶中復原。",
                        icon: 'warning',
                        showCancelButton: true,
                        confirmButtonColor: '#d33',
                        cancelButtonColor: '#3085d6',
                        confirmButtonText: '確定',
                        cancelButtonText: '取消'
                    }).then((result) => {
                        if (result.isConfirmed) {

                            // 取得當前筆記的名稱（只取 notebook-header 內的文字）
                            const noteName = notebook.querySelector('.notebook-header span').textContent.trim();


                            // 取得已刪除的筆記列表
                            let deletedNotes = JSON.parse(localStorage.getItem('deletedNotes') || '[]');
                            deletedNotes.push(noteName);
                            localStorage.setItem('deletedNotes', JSON.stringify(deletedNotes));

                            // 從現有筆記列表中刪除
                            let notes = JSON.parse(localStorage.getItem('notes') || '[]');
                            notes = notes.filter(note => note !== noteName);
                            localStorage.setItem('notes', JSON.stringify(notes));

                            // 刪除筆記 DOM
                            notebook.remove();

                            Swal.fire('已刪除！', '您的筆記已移至垃圾桶。', 'success');

                            if (window.location.pathname.includes('trash.html')) {
                                loadTrashNotes();
                            }
                        }
                    });
                case 'Wacontentbar':
                    Wacontentbar(name)
                    break;
            }
            moreMenu.classList.remove('show');
        });
    });

    return notebook;
}

async function Wacontentbar(name) {
    if (document.querySelector('.barchart-modal')) return;

    const editorbar = document.getElementById('editor')?.innerText || "無內容";
    console.log('編輯器內容:', editorbar);

    try {
        const response = await fetch('/analysis-api/api', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content: editorbar }),
        });

        if (!response.ok) {
            throw new Error('後端請求失敗');
        }

        const data = await response.json();
        console.log('後端返回數據:', data);

        const backdrop = document.createElement('div');
        backdrop.classList.add('modal-backdrop');

        const modal = document.createElement('div');
        modal.classList.add('barchart-modal');
        modal.innerHTML = `
            <div class="modal-content">
                <span class="notename">${name}</span>
                <button class="close-btn">✖</button>
                <img src="${data.chart_url}" alt="關鍵詞長條圖" style="max-width: 100%; height: auto;">
            </div>
        `;

        backdrop.addEventListener('click', (e) => {
            e.stopPropagation();
            closeModal();
        });
        modal.querySelector('.close-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            closeModal();
        });

        document.body.appendChild(backdrop);
        document.body.appendChild(modal);
        document.body.classList.add('modal-open');
    } catch (error) {
        console.error('錯誤:', error);
        alert('無法生成長條圖，請檢查後端服務是否正常運行');
    }
}

// 關閉模態視窗
function closeModal() {
    const modal = document.querySelector('.barchart-modal');
    const backdrop = document.querySelector('.modal-backdrop');
    if (modal) modal.remove();
    if (backdrop) backdrop.remove();
    document.body.classList.remove('modal-open');
}

// 僅定義一次樣式
if (!document.querySelector('style#appStyles')) {
    const style = document.createElement('style');
    style.id = 'appStyles';
    style.innerHTML = `
        .modal-backdrop {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.5);
            backdrop-filter: blur(5px);
            z-index: 1000;
        }
        .barchart-modal {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            padding: 30px;
            border-radius: 10px;
            box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
            z-index: 1001;
        }
        .modal-content {
            text-align: center;
            weight: 100%;
            height: auto;
        }
        .close-btn {
            position: absolute;
            top: 10px;
            right: 10px;
            padding: 5px 10px;
            background: #ff4d4d;
            color: white;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-size: 14px;
        }
        .notename{
            z-index: 1002;
            position: absolute;
            top: 15px;
            left: 40px;
            padding: 5px 10px;
            font-size: 18px;
            font-weight: bolder;
        }
        .close-btn:hover {
            background: #cc0000;
        }
        .modal-open {
            overflow: hidden;
        }
        .menu-item {
            cursor: pointer;
            padding: 10px;
            background-color: #FFF;
            border-radius: 5px;
        }
        .menu-item:hover {
            background-color: #e0e0e0;
        }
        .more-menu {
            display: none;
            position: absolute;
            background: white;
            box-shadow: 0 2px 5px rgba(0,0,0,0.2);
            border-radius: 5px;
        }
        .more-menu.show {
            display: block;
        }
    `;
    document.head.appendChild(style);
}

// 顯示筆記本選擇器
function showNotebookSelector(element) {
    const selector = document.createElement('div');
    selector.className = 'notebook-selector';
    selector.innerHTML = `
        <div class="selector-header">選擇目標筆記本</div>
        <div class="selector-content">
            ${Array.from(document.querySelectorAll('.notebook')).map(nb =>
        `<div class="selector-item">${nb.querySelector('span').textContent}</div>`
    ).join('')}
        </div>
    `;

    document.body.appendChild(selector);

    selector.querySelectorAll('.selector-item').forEach(item => {
        item.addEventListener('click', () => {
            // 處理移動邏輯
            const targetNotebook = Array.from(document.querySelectorAll('.notebook'))
                .find(nb => nb.querySelector('span').textContent === item.textContent);

            if (targetNotebook) {
                if (element.classList.contains('page-item')) {
                    targetNotebook.querySelector('.notebook-pages').appendChild(element);
                } else {
                    // 處理筆記本的移動邏輯
                }
            }
            selector.remove();
        });
    });

    // 點擊外部關閉選擇器
    document.addEventListener('click', function closeSelector(e) {
        if (!selector.contains(e.target)) {
            selector.remove();
            document.removeEventListener('click', closeSelector);
        }
    });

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

function calculateFontSize(shapeSize) {
    // 根據形狀大小計算合適的字體大小
    // 最小字體大小為 8px，最大為 25px
    const minFontSize = 8;
    const maxFontSize = 25;
    const baseSize = shapeSize * 0.2; // 基礎大小為形狀大小的 20%

    // 確保字體大小在合理範圍內
    let fontSize = Math.min(Math.max(baseSize, minFontSize), maxFontSize);

    // 如果是三角形，稍微調整一下比例
    if (shapeType === 'triangle') {
        fontSize = fontSize * 0.9; // 三角形稍微小一點
    }

    return Math.round(fontSize);
}

function updateTextAreaSize(shape, textArea, newSize) {
    // 計算新的文字區域大小
    const textWidth = newSize * 0.5;
    const textHeight = newSize * 0.5;

    // 更新文字區域大小
    textArea.style.width = `${textWidth}px`;
    textArea.style.height = `${textHeight}px`;

    // 計算並設置新的字體大小
    const fontSize = calculateFontSize(newSize);
    textArea.style.fontSize = `${fontSize}px`;

    // 更新所有段落的字體大小
    const paragraphs = textArea.querySelectorAll('p');
    paragraphs.forEach(p => {
        p.style.fontSize = `${fontSize}px`;
    });
}
