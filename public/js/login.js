document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');
    const lgusernamehint = document.getElementById('lgusernamehint');
    const lgpasswordhint = document.getElementById('lgpasswordhint');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const username = usernameInput.value;
        const password = passwordInput.value;

        lgusernamehint.innerHTML = '';
        lgpasswordhint.innerHTML = '';



        try {
            const response = await fetch('api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const result = await response.json();

            if (response.ok) {
                localStorage.setItem('currentUser', JSON.stringify(result.user));
                window.location.href = 'notes.html';
            } else {
                lgpasswordhint.innerText = result.message || '登入失敗';
                passwordInput.value = '';
            }
        } catch (err) {
            alert('無法連線到伺服器');
        }
    });
});