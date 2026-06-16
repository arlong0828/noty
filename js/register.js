document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('registerForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const checkpasswordInput = document.getElementById('checkpassword');
    const reuserNamehint = document.getElementById('reusernamehint');
    const reuserPaswhint = document.getElementById('reuserpaswhint');
    const reuserCheckPaswhint = document.getElementById('reusercheckpaswhint');

    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const username = usernameInput.value;
        const password = passwordInput.value;
        const confirmPassword = checkpasswordInput.value;

        // 清空提示
        reuserNamehint.innerText = '';
        reuserCheckPaswhint.innerText = '';

        if (password !== confirmPassword) {
            reuserCheckPaswhint.innerText = '與密碼不一致';
            checkpasswordInput.value = '';
            return;
        }

        try {
            const response = await fetch('api/register.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const result = await response.json();

            if (response.ok && result.success) {
                document.querySelector("#infoModal").showModal();

                document.querySelector("#close").onclick = () => {
                    document.querySelector("#infoModal").close();
                };
                document.querySelector("#gointo").onclick = () => {
                    window.location.href = 'login.html';
                };
            } else {
                reuserNamehint.innerText = result.message || '註冊失敗';
            }
        } catch (err) {
            alert('連線錯誤，請稍後再試');
        }
    });
});
