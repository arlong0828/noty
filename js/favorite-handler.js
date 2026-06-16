document.addEventListener('DOMContentLoaded', function() {
    initFavoriteFeature();
});

function initFavoriteFeature() {
    const favoriteBtn = document.getElementById('favoriteBtn');
    if (!favoriteBtn) return;

    // 檢查目前的頁面是否已被收藏
    const currentPageUrl = window.location.pathname;
    const currentPageTitle = document.title || '未命名筆記';
    const isFavorited = checkIfFavorited(currentPageUrl);

    // 根據收藏狀態更新按鈕外觀
    updateFavoriteButtonAppearance(favoriteBtn, isFavorited);

    favoriteBtn.addEventListener('click', function() {
        toggleFavorite(favoriteBtn, currentPageUrl, currentPageTitle);
    });

    // 加入的首頁收藏列表
    loadFavoritesOnHomePage();
}

function checkIfFavorited(url) {
    const favorites = getFavorites();
    return favorites.some(item => item.url === url);
}


function updateFavoriteButtonAppearance(button, isFavorited) {
    const icon = button.querySelector('i');
    if (isFavorited) {
        icon.classList.remove('far');
        icon.classList.add('fas');
        icon.style.color = '#ff5555'; // 填滿紅色
    } else {
        icon.classList.remove('fas');
        icon.classList.add('far');
        icon.style.color = ''; // 恢復默認顏色
    }
}

// 切換收藏狀態
function toggleFavorite(button, url, title) {
    const favorites = getFavorites();
    const isFavorited = checkIfFavorited(url);

    if (isFavorited) {
        // 移除收藏
        const updatedFavorites = favorites.filter(item => item.url !== url);
        saveFavorites(updatedFavorites);
        updateFavoriteButtonAppearance(button, false);
        showNotification('已從最愛中移除');
    } else {
        // 添加收藏
        const timestamp = new Date().toISOString();
        const fileInfo = getFileInfo(); 
        favorites.push({
            url: url,
            title: title,
            timestamp: timestamp,
            fileType: fileInfo.type || 'text',
            fileSize: fileInfo.size || '0 KB',
            thumbnail: fileInfo.thumbnail || null
        });
        saveFavorites(favorites);
        updateFavoriteButtonAppearance(button, true);
        showNotification('已加入最愛');
    }
}


function getFileInfo() {
    return {
        type: 'note', 
        size: '10 KB',
        thumbnail: null 
    };
}

// 在首頁加載收藏列表
function loadFavoritesOnHomePage() {
    const favoriteSection = document.querySelector('.favorite-grid');
    if (!favoriteSection) return; 

    const favorites = getFavorites();
    if (favorites.length === 0) {
        favoriteSection.innerHTML = '<div class="empty-favorites">您尚未收藏任何筆記</div>';
        return;
    }

    // 最新收藏的排在前面
    favorites.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    let favoritesHTML = '';
    favorites.forEach(item => {
        let fileIcon = 'fa-file-alt'; 
        if (item.fileType === 'pdf') fileIcon = 'fa-file-pdf';
        else if (item.fileType === 'docx') fileIcon = 'fa-file-word';
        else if (item.fileType === 'xlsx') fileIcon = 'fa-file-excel';

        favoritesHTML += `
        <div class="favorite-item" data-url="${item.url}">
            <div class="favorite-icon">
                <i class="fas ${fileIcon}"></i>
            </div>
            <div class="favorite-info">
                <h3 class="favorite-title">${item.title}</h3>
                <div class="favorite-meta">
                    <span class="favorite-date">${formatDate(item.timestamp)}</span>
                    <span class="favorite-size">${item.fileSize}</span>
                </div>
            </div>
            <div class="favorite-actions">
                <button class="open-favorite" title="開啟">
                    <i class="fas fa-folder-open"></i>
                </button>
                <button class="remove-favorite" title="移除收藏">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </div>
        </div>
        `;
    });

    favoriteSection.innerHTML = favoritesHTML;

    bindFavoriteItemEvents();
}


function bindFavoriteItemEvents() {

    document.querySelectorAll('.open-favorite').forEach(button => {
        button.addEventListener('click', function() {
            const item = this.closest('.favorite-item');
            const url = item.dataset.url;
            window.location.href = url;
        });
    });

    // 移除收藏
    document.querySelectorAll('.remove-favorite').forEach(button => {
        button.addEventListener('click', function() {
            const item = this.closest('.favorite-item');
            const url = item.dataset.url;
            removeFavorite(url);
            item.remove();
            
            // 檢查是否所有收藏都被移除
            const remainingItems = document.querySelectorAll('.favorite-item');
            if (remainingItems.length === 0) {
                document.querySelector('.favorite-grid').innerHTML = 
                    '<div class="empty-favorites">您尚未收藏任何筆記</div>';
            }
        });
    });
}

// 移除指定URL的收藏
function removeFavorite(url) {
    const favorites = getFavorites();
    const updatedFavorites = favorites.filter(item => item.url !== url);
    saveFavorites(updatedFavorites);
    showNotification('已從最愛中移除');
}

// 從localStorage獲取收藏列表
function getFavorites() {
    const favoritesJSON = localStorage.getItem('favorites');
    return favoritesJSON ? JSON.parse(favoritesJSON) : [];
}

// 保存收藏列表到 localStorage
function saveFavorites(favorites) {
    localStorage.setItem('favorites', JSON.stringify(favorites));
}

// 格式化日期
function formatDate(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${padZero(date.getMonth() + 1)}-${padZero(date.getDate())}`;
}

// 數字補零
function padZero(num) {
    return num < 10 ? `0${num}` : num;
}

// 顯示通知
function showNotification(message) {
    // 檢查是否已有通知元素
    let notification = document.getElementById('favorite-notification');
    
    if (!notification) {
        // 創建通知元素
        notification = document.createElement('div');
        notification.id = 'favorite-notification';
        notification.style.position = 'fixed';
        notification.style.bottom = '20px';
        notification.style.right = '20px';
        notification.style.background = 'rgba(0, 0, 0, 0.7)';
        notification.style.color = 'white';
        notification.style.padding = '10px 20px';
        notification.style.borderRadius = '5px';
        notification.style.zIndex = '1000';
        notification.style.transition = 'opacity 0.3s';
        document.body.appendChild(notification);
    }

    // 顯示消息
    notification.textContent = message;
    notification.style.opacity = '1';

    // 設定定時器，3秒後隱藏通知
    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}