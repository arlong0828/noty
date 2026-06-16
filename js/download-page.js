document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('downloadButton').addEventListener('click', () => {
        const filename = document.getElementById('filenameInput').value.trim();
        const format = document.querySelector('.filter-option.active').getAttribute('data-format');

        if (!filename) {
            alert("請輸入檔名");
            return;
        }

        const fileContent = `File name: ${filename}\nFormat: ${format}`;

        const blob = new Blob([fileContent], { type: 'text/plain' });

        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}.${format === 'pdf' ? 'pdf' : 'txt'}`;

        link.click();
    });
});
