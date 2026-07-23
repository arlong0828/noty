document.addEventListener('DOMContentLoaded', () => {
    const toolsPanel = document.querySelector('.tools-panel');
    const toolsToggle = document.querySelector('.tools-toggle');
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');
    const searchInput = document.querySelector('.search-input');
    const searchBtn = document.querySelector('.search-btn');

    // 工具面板收合功能
    if (toolsToggle && toolsPanel) {
        // 從 localStorage 獲取面板狀態
        const savedPanelState = localStorage.getItem('toolsPanelCollapsed');
        const isPanelCollapsed = savedPanelState === 'true'
            || (savedPanelState === null && window.matchMedia('(max-width: 768px)').matches);
        
        // 如果之前是收起狀態，則套用收起樣式
        if (isPanelCollapsed) {
            toolsPanel.classList.add('collapsed');
            toolsToggle.querySelector('i').classList.replace('fa-chevron-up', 'fa-chevron-down');
        }

        // 添加點擊事件
        toolsToggle.addEventListener('click', () => {
            toolsPanel.classList.toggle('collapsed');
            
            const icon = toolsToggle.querySelector('i');
            if (toolsPanel.classList.contains('collapsed')) {
                icon.classList.replace('fa-chevron-up', 'fa-chevron-down');
            } else {
                icon.classList.replace('fa-chevron-down', 'fa-chevron-up');
            }
            
            localStorage.setItem('toolsPanelCollapsed', toolsPanel.classList.contains('collapsed'));
        });
    }

    // 分頁切換功能
    if (tabBtns && tabBtns.length > 0) {
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                // 移除所有按鈕的 active 類
                tabBtns.forEach(b => b.classList.remove('active'));
                // 移除所有內容區的 active 類
                tabPanes.forEach(p => p.classList.remove('active'));

                // 添加當前按鈕的 active 類
                btn.classList.add('active');
                // 顯示對應的內容區
                const tabId = btn.getAttribute('data-tab') + 'Tab';
                const targetPane = document.getElementById(tabId);
                if (targetPane) {
                    targetPane.classList.add('active');
                }
            });
        });
    }

    // 搜尋功能
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            const searchTerm = searchInput.value;
            if (searchTerm.length >= 1) {
                // 使用新的搜尋函數
                searchInEditor();
            } else {
                clearSearch();
            }
        });
    }

    if (searchBtn) {
        searchBtn.addEventListener('click', () => {
            const searchTerm = searchInput.value;
            if (searchTerm) {
                // 使用新的搜尋函數
                searchInEditor();
            }
        });
    }
}); 
