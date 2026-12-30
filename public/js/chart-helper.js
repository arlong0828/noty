// 儲存全部的圖表資訊
window.chartSaveList = [];

function getDefaultChartOptions(type) {
    if (type === 'bar' || type === 'line') {
        return {
            responsive: true,
            plugins: {
                legend: { display: true },
                title: {
                    display: true,
                    text: type === 'line' ? '折線圖' : '數量圖'
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: '項目'
                    }
                },
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: '數值'
                    }
                }
            }
        };
    } else if (type === 'pie') {
        return {
            responsive: true,
            radius: '60%', // 預設 100%，改小一點
            plugins: {
                legend: { display: true },
                title: {
                    display: true,
                    text: '圓餅圖'
                }
            }
        };
    }
    return {};
}

function createNewChart(chartData = {}) {
    const editor = document.getElementById('editor');
    if (!editor) return;

    const container = document.createElement('div');
    container.className = 'chart-container';
    container.style.width = '600px';
    container.style.height = '400px';
    container.style.margin = '10px 0';
    container.style.display = 'inline-block';
    container.style.position = 'relative';

    const canvas = document.createElement('canvas');
    const canvasId = 'myChart-' + Date.now();
    canvas.id = canvasId;
    canvas.width = 600;
    canvas.height = 400;
    container.appendChild(canvas);
    editor.appendChild(container);

    const type = chartData.type || 'bar';
    const labels = chartData.labels || ['項目1', '項目2', '項目3'];
    const values = chartData.values || [10, 20, 30];

    const config = {
        type,
        data: {
            labels,
            datasets: [
                {
                    label: chartData.datasetLabel || '數據集',
                    data: values,
                    backgroundColor: type === 'pie'
                        ? ['#36A2EB', '#FFCE56', '#FF6384']
                        : 'rgba(54, 162, 235, 0.5)',
                    borderColor: type === 'pie'
                        ? '#fff'
                        : 'rgba(54, 162, 235, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: chartData.options || getDefaultChartOptions(type)
    };

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const chartInstance = new Chart(ctx, config);

    // ✅ 確保 chart 實例成功，才 push 到 saveList
    if (chartInstance) {
    window.chartSaveList.push({
        canvasId,
        chartInstance,
        chartData:  {
            type: config.type,
            data: config.data,
            options: config.options
        }
    });
    }

    bindChartEvents(container, canvasId);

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
}

function bindChartEvents(container, canvasId) {
    container.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openChartEditPanel(canvasId);
    });
}

// 開啟右側設定面板
function openChartEditPanel(canvasId) {
    const chartInfo = window.chartSaveList.find(c => c.canvasId === canvasId);
    if (!chartInfo) return;

    const chartData = chartInfo.chartInstance.config;

    let editPanel = document.getElementById('chartEditPanel');
    if (!editPanel) {
        editPanel = document.createElement('div');
        editPanel.id = 'chartEditPanel';
        editPanel.style.position = 'fixed';
        editPanel.style.right = '5px';
        editPanel.style.top = '61px';
        editPanel.style.width = '210px';
        editPanel.style.height = '90vh';
        editPanel.style.background = '#fff';
        editPanel.style.border = '1px solid #ccc';
        editPanel.style.borderRadius = '8px';
        editPanel.style.padding = '5px 20px 20px 20px';
        editPanel.style.zIndex = '10000';
        editPanel.style.boxShadow = '0 2px 5px rgba(0,0,0,0.2)';
        editPanel.style.overflowY = 'auto';
        document.body.appendChild(editPanel);
    }

    editPanel.style.display = 'block';
    let colorInputs = '';
    if (chartData.type === 'pie') {
        // 多色
        colorInputs = chartData.data.datasets[0].backgroundColor.map((color, idx) => `
            <div style="padding: 10px 0 10px 0;"><label>項目${idx + 1}顏色：<input type="color" id="pieColor${idx}" value="${color}" style="width:40px;position: absolute;right: 30px;"></label></div>
        `).join('');
    } else {
        // 單色
        colorInputs = `
            <div style="padding: 5px 0 5px 0;">
            <label>線條/長條顏色：<input type="color" id="mainColor" value="${chartData.data.datasets[0].backgroundColor}" style="width:40px;position: absolute;right: 30px;"></label></div>
            <div style="padding: 5px 0 5px 0;">
            <label>邊框顏色：<input type="color" id="borderColor" value="${chartData.data.datasets[0].borderColor}" style="width:40px;position: absolute;right: 30px;"></label></div>
        `;
    }

    editPanel.innerHTML = `
        <div style="font-weight: 600; font-size: 18px; margin: 10px 0;">編輯圖表</div>
        <label>圖表標題：<input id="chartTitle" value="${chartData.options.plugins.title.text || ''}" style="width: 90%; height: 20px; padding: 2px 5px; margin: 4px;"></label>
        <label>X軸標題：<input id="xAxisTitle" value="${chartData.options.scales?.x?.title?.text || ''}" style="width: 90%; height: 20px; padding: 2px 5px; margin: 4px;"></label>
        <label>Y軸標題：<input id="yAxisTitle" value="${chartData.options.scales?.y?.title?.text || ''}" style="width: 90%; height: 20px; padding: 2px 5px; margin: 4px;"></label>
        <label>資料標籤：<input id="labels" value="${chartData.data.labels.join(',')}" style="width: 90%; height: 20px; padding: 2px 5px; margin: 4px;"></label>
        <label>數值資料：<input id="values" value="${chartData.data.datasets[0].data.join(',')}" style="width: 90%; height: 20px; padding: 2px 5px; margin: 4px; margin-bottom: 10px;"></label>
        ${colorInputs}
        
        <div style="margin-top: 5px;">
           <label>圖文混排模式：
            <select id="chartWrapMode">
                <option value="block">區塊（獨立一行）</option>
                <option value="inline">行內（跟文字一起）</option>
                <option value="float-left">文繞圖（靠左）</option>
                <option value="float-right">文繞圖（靠右）</option>
            </select>
            </label>
        </div>
        
        <div style="margin-top: 10px; display: flex; justify-content: space-around;">
            <button id="saveChartBtn" class="btnshadow" style="height: 38px; padding: 0; width: 70px; background-color: mediumseagreen;">保 存</button>
            <button id="closeChartBtn" class="btnshadow" style="height: 38px; padding: 0; width: 70px; background-color: dimgray;">關 閉</button>
        </div>
        <div>
            <button class="btnshadow" id="deleteChartBtn" style="background-color: #dc3545; color: white;position: absolute; bottom: 20px; right: 20px;" title="刪除此圖表"><i class="fas fa-trash"></i></button>
        </div>
    `;

    // 綁定按鈕
    document.getElementById('saveChartBtn').onclick = () => {       
        const canvas = document.getElementById(chartInfo.canvasId);
        const container = canvas ? canvas.parentElement : null;
        if (!container) return;

        chartData.options.plugins.title.text = document.getElementById('chartTitle').value;
        if (!chartData.options.scales) chartData.options.scales = {};
        if (!chartData.options.scales.x) chartData.options.scales.x = { title: {} };
        if (!chartData.options.scales.y) chartData.options.scales.y = { title: {} };
        chartData.options.scales.x.title.text = document.getElementById('xAxisTitle').value;
        chartData.options.scales.y.title.text = document.getElementById('yAxisTitle').value;
        chartData.data.labels = document.getElementById('labels').value.split(',').map(x => x.trim());
        chartData.data.datasets[0].data = document.getElementById('values').value.split(',').map(x => parseFloat(x.trim()) || 0);
        
        const wrapMode = document.getElementById('chartWrapMode').value;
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
        } else {
            container.style.float = '';
            container.style.marginLeft = '';
            container.style.marginRight = '';
            container.style.clear = '';
        }
        chartData.options.wrapMode = wrapMode;

       if (chartData.type === 'pie') {
            // 多色
            chartData.data.datasets[0].backgroundColor = chartData.data.datasets[0].backgroundColor.map((c, idx) => {
                const colorInput = document.getElementById(`pieColor${idx}`);
                return colorInput ? colorInput.value : c;
            });
        } else {
            // 單色
            chartData.data.datasets[0].backgroundColor = document.getElementById('mainColor').value;
            chartData.data.datasets[0].borderColor = document.getElementById('borderColor').value;
        }
        chartInfo.chartInstance.update();
        editPanel.style.display = 'none';
    };

    document.getElementById('deleteChartBtn').onclick = () => {
    if (confirm('確定要刪除這張圖表嗎？')) {
        chartInfo.chartInstance.destroy();

        const canvas = document.getElementById(chartInfo.canvasId);
        if (canvas && canvas.parentElement && canvas.parentElement.classList.contains('chart-container')) {
            canvas.parentElement.remove();
        }

        const idx = window.chartSaveList.findIndex(c => c.canvasId === chartInfo.canvasId);
        if (idx !== -1) window.chartSaveList.splice(idx, 1);

        editPanel.style.display = 'none';
    }
};

    document.getElementById('closeChartBtn').onclick = () => {
        editPanel.style.display = 'none';
    };
}

// 匯出到全域
window.createNewChart = createNewChart;
window.openChartEditPanel = openChartEditPanel;
